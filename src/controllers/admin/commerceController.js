'use strict';
const models = require('../../models');
const subscriptions = require('../../services/subscriptionService');
const payments = require('../../services/payments');
const audit = require('../../services/auditService');
const { plain } = require('../../utils/sanitize');
const { paginate, csv } = require('../../utils/helpers');
const { NotFoundError } = require('../../utils/errors');

const { Subscription, SubscriptionPlan, Payment, PaymentWebhook, Customer, Op } = models;
const SUB_STATUSES = ['pending', 'trialing', 'active', 'past_due', 'cancelled', 'expired', 'failed'];
const PAY_STATUSES = ['pending', 'success', 'failed', 'abandoned', 'refund_pending', 'refunded', 'partially_refunded'];

async function subscriptionsIndex(req, res) {
  const where = {};
  if (SUB_STATUSES.includes(req.query.status)) where.status = req.query.status;
  if (parseInt(req.query.plan, 10)) where.plan_id = parseInt(req.query.plan, 10);
  const q = plain(req.query.q || '');
  if (q) where[Op.or] = [{ reference: { [Op.like]: `%${q}%` } }, { '$customer.email$': { [Op.like]: `%${q}%` } }, { '$customer.name$': { [Op.like]: `%${q}%` } }];
  const include = [{ model: Customer, as: 'customer' }, { model: SubscriptionPlan, as: 'plan', paranoid: false }];
  const total = await Subscription.count({ where, include, distinct: true });
  const pg = paginate(req.query.page, 25, total);
  const rows = await Subscription.findAll({ where, include, order: [['created_at', 'DESC']], limit: pg.perPage, offset: pg.offset, subQuery: false });
  const plans = await SubscriptionPlan.findAll({ attributes: ['id', 'name'], paranoid: false });
  res.render('admin/subscriptions', { title: 'Subscriptions', rows, pg, plans, query: req.query, SUB_STATUSES, INTERVAL_LABEL: subscriptions.INTERVAL_LABEL });
}

async function subscriptionShow(req, res) {
  const s = await Subscription.findByPk(req.params.id, { include: [{ model: Customer, as: 'customer' }, { model: SubscriptionPlan, as: 'plan', paranoid: false }, { model: Payment, as: 'payments' }], order: [[{ model: Payment, as: 'payments' }, 'created_at', 'DESC']] });
  if (!s) throw new NotFoundError();
  res.render('admin/subscription-show', { title: `Subscription ${s.reference}`, s, INTERVAL_LABEL: subscriptions.INTERVAL_LABEL });
}

async function subscriptionCancel(req, res) {
  const s = await Subscription.findByPk(req.params.id);
  if (!s) throw new NotFoundError();
  try {
    await subscriptions.cancel(s);
    await audit.log(req, 'cancel', 'Subscription', s.id, `Cancelled subscription ${s.reference}`);
    req.flash('success', 'Subscription cancelled. The customer has been emailed.');
  } catch (e) {
    req.flash('error', `Could not cancel at the payment provider: ${e.message}`);
  }
  res.redirect(`/admin/subscriptions/${s.id}`);
}

async function paymentsIndex(req, res) {
  const where = {};
  if (PAY_STATUSES.includes(req.query.status)) where.status = req.query.status;
  const q = plain(req.query.q || '');
  if (q) where[Op.or] = [{ reference: { [Op.like]: `%${q}%` } }, { '$customer.email$': { [Op.like]: `%${q}%` } }];
  const include = [{ model: Customer, as: 'customer' }, { model: SubscriptionPlan, as: 'plan', paranoid: false }];
  if (req.query.format === 'csv') {
    const all = await Payment.findAll({ where, include, order: [['created_at', 'DESC']], subQuery: false });
    await audit.log(req, 'export', 'Payment', null, `Exported ${all.length} payments`);
    res.set('Content-Type', 'text/csv; charset=utf-8').set('Content-Disposition', 'attachment; filename="payments.csv"');
    return res.send(csv(all, [{ label: 'Reference', key: 'reference' }, { label: 'Date', value: (r) => r.created_at }, { label: 'Customer', value: (r) => (r.customer ? r.customer.email : '') }, { label: 'Plan', value: (r) => (r.plan ? r.plan.name : '') }, { label: 'Amount', key: 'amount' }, { label: 'Currency', key: 'currency' }, { label: 'Status', key: 'status' }, { label: 'Channel', key: 'channel' }, { label: 'Paid at', value: (r) => r.paid_at }, { label: 'Verified at', value: (r) => r.verified_at }]));
  }
  const total = await Payment.count({ where, include, distinct: true });
  const pg = paginate(req.query.page, 25, total);
  const rows = await Payment.findAll({ where, include, order: [['created_at', 'DESC']], limit: pg.perPage, offset: pg.offset, subQuery: false });
  const gateway = payments.get('paystack');
  res.render('admin/payments', { title: 'Payments', rows, pg, query: req.query, PAY_STATUSES, gatewayReady: gateway.isConfigured() });
}

async function paymentShow(req, res) {
  const p = await Payment.findByPk(req.params.id, { include: [{ model: Customer, as: 'customer' }, { model: SubscriptionPlan, as: 'plan', paranoid: false }, { model: Subscription, as: 'subscription' }] });
  if (!p) throw new NotFoundError();
  const hooks = await PaymentWebhook.findAll({ where: { reference: p.reference }, order: [['created_at', 'DESC']] });
  res.render('admin/payment-show', { title: `Payment ${p.reference}`, p, hooks, canSettle: req.user.can('payments.settings') });
}

async function paymentVerify(req, res) {
  const p = await Payment.findByPk(req.params.id);
  if (!p) throw new NotFoundError();
  try {
    const r = await subscriptions.verifyReference(p.reference);
    await audit.log(req, 'verify', 'Payment', p.id, `Re-verified payment ${p.reference} with the gateway`);
    req.flash('success', `Gateway says: ${r && r.status ? r.status : 'no change'}.`);
  } catch (e) {
    req.flash('error', `Verification failed: ${e.message}`);
  }
  res.redirect(`/admin/payments/${p.id}`);
}

async function paymentRefund(req, res) {
  const p = await Payment.findByPk(req.params.id);
  if (!p) throw new NotFoundError();
  if (p.status !== 'success' || !p.provider_transaction_id) {
    req.flash('error', 'Only verified successful payments can be refunded.');
    return res.redirect(`/admin/payments/${p.id}`);
  }
  const amount = parseFloat(req.body.amount) || null;
  if (amount && (amount <= 0 || amount > Number(p.amount))) {
    req.flash('error', 'Refund amount must be between 0 and the amount paid.');
    return res.redirect(`/admin/payments/${p.id}`);
  }
  try {
    const r = await payments.get(p.provider).refund(p.provider_transaction_id, amount);
    if (!r || !r.status) throw new Error((r && r.message) || 'Refund request was not accepted');
    // The refund is only final when Paystack sends refund.processed to the webhook.
    await p.update({ status: 'refund_pending', metadata: { ...(p.metadata || {}), refund_requested: { amount: amount || Number(p.amount), by: req.user.id, at: new Date() } } });
    await audit.log(req, 'refund', 'Payment', p.id, `Requested refund of ${amount || p.amount} ${p.currency} for ${p.reference}`);
    req.flash('success', 'Refund requested. Its status will update when the gateway confirms it.');
  } catch (e) {
    req.flash('error', `Refund failed: ${e.message}`);
  }
  res.redirect(`/admin/payments/${p.id}`);
}

async function webhooks(req, res) {
  const total = await PaymentWebhook.count();
  const pg = paginate(req.query.page, 50, total);
  const rows = await PaymentWebhook.findAll({ order: [['created_at', 'DESC']], limit: pg.perPage, offset: pg.offset, attributes: { exclude: ['payload'] } });
  res.render('admin/webhooks', { title: 'Payment webhooks', rows, pg, query: req.query });
}

module.exports = { subscriptionsIndex, subscriptionShow, subscriptionCancel, paymentsIndex, paymentShow, paymentVerify, paymentRefund, webhooks };
