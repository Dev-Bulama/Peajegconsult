'use strict';
const config = require('../config');
const models = require('../models');
const payments = require('./payments');
const mail = require('./mailService');
const { plain } = require('../utils/sanitize');
const { randomToken, sha256, formatMoney, formatDate } = require('../utils/helpers');
const { AppError, NotFoundError } = require('../utils/errors');

const { Customer, Subscription, SubscriptionPlan, Payment, PaymentWebhook, sequelize, Op } = models;

const INTERVAL_LABEL = { one_time: 'one-time', weekly: 'per week', monthly: 'per month', quarterly: 'per quarter', biannually: 'every 6 months', annually: 'per year', custom: 'per period' };

function addInterval(from, plan) {
  const d = new Date(from);
  switch (plan.billing_interval) {
    case 'weekly': d.setDate(d.getDate() + 7); return d;
    case 'monthly': d.setMonth(d.getMonth() + 1); return d;
    case 'quarterly': d.setMonth(d.getMonth() + 3); return d;
    case 'biannually': d.setMonth(d.getMonth() + 6); return d;
    case 'annually': d.setFullYear(d.getFullYear() + 1); return d;
    case 'custom': d.setDate(d.getDate() + (plan.interval_days || 30)); return d;
    case 'one_time': if (plan.interval_days) { d.setDate(d.getDate() + plan.interval_days); return d; } return null; // lifetime access
    default: return null;
  }
}

const ref = (prefix) => `${prefix}_${Date.now().toString(36)}_${randomToken(5)}`;

async function upsertCustomer({ name, email, phone }, t) {
  const e = String(email || '').trim().toLowerCase();
  let c = await Customer.findOne({ where: { email: e }, transaction: t });
  if (c) await c.update({ name: name || c.name, phone: phone || c.phone }, { transaction: t });
  else c = await Customer.create({ email: e, name: name || null, phone: phone || null }, { transaction: t });
  return c;
}

/**
 * Start a checkout for a plan. Returns { redirectUrl } for paid plans, or { subscription } for free/trial plans.
 * A subscription is NEVER activated here for paid plans: only after server-side verification.
 */
async function startCheckout(planId, input) {
  const plan = await SubscriptionPlan.findOne({ where: { id: planId, is_active: true } });
  if (!plan) throw new NotFoundError('This plan is not available.');
  const name = plain(input.name); const email = plain(input.email).toLowerCase(); const phone = plain(input.phone);
  const errors = {};
  if (!name) errors.name = 'Please enter your name.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) errors.email = 'Please enter a valid email address.';
  if (Object.keys(errors).length) { const e = new AppError('Please correct the highlighted fields.', 422, errors); throw e; }

  const price = Number(plan.price);
  const free = price <= 0;
  const trial = !free && plan.trial_days > 0;
  if (!free && !trial) {
    const gw = payments.get('paystack');
    if (!gw.isConfigured()) throw new AppError('Online payment is not configured yet. Please contact us to subscribe.', 503);
  }

  const { subscription, payment, customer } = await sequelize.transaction(async (t) => {
    const customer = await upsertCustomer({ name, email, phone }, t);
    const now = new Date();
    const subscription = await Subscription.create({
      reference: ref('SUB'), customer_id: customer.id, plan_id: plan.id,
      status: free ? 'active' : (trial ? 'trialing' : 'pending'),
      starts_at: free || trial ? now : null,
      trial_ends_at: trial ? new Date(now.getTime() + plan.trial_days * 86400000) : null,
      current_period_end: free ? addInterval(now, plan) : (trial ? new Date(now.getTime() + plan.trial_days * 86400000) : null),
      provider: 'paystack',
    }, { transaction: t });
    let payment = null;
    if (!free && !trial) {
      payment = await Payment.create({ reference: ref('PAY'), customer_id: customer.id, subscription_id: subscription.id, plan_id: plan.id, amount: price, currency: plan.currency, status: 'pending', purpose: 'subscription' }, { transaction: t });
    }
    return { subscription, payment, customer };
  });

  if (free || trial) {
    await mail.sendTemplate('subscription.created', customer.email, vars(customer, plan, subscription));
    await mail.notifyStaff('subscription', `New ${trial ? 'trial' : 'free'} subscription: ${plan.name} – ${customer.email}`, `/admin/subscriptions/${subscription.id}`);
    return { subscription };
  }
  const gw = payments.get('paystack');
  const init = await gw.initialize({
    email: customer.email, amount: price, currency: plan.currency, reference: payment.reference,
    callbackUrl: `${config.appUrl}/payments/callback`,
    metadata: { payment_id: payment.id, subscription_id: subscription.id, plan_id: plan.id, cancel_action: `${config.appUrl}/plans` },
    planCode: plan.paystack_plan_code || null,
  });
  await payment.update({ metadata: { access_code: init.accessCode } });
  return { redirectUrl: init.authorizationUrl, payment };
}

/** Create a payment for renewing/paying an existing subscription (used by trial conversion & manual renewals). */
async function startRenewal(subscriptionRef) {
  const sub = await Subscription.findOne({ where: { reference: subscriptionRef }, include: [{ model: SubscriptionPlan, as: 'plan', paranoid: false }, { model: Customer, as: 'customer' }] });
  if (!sub || !sub.plan) throw new NotFoundError('Subscription not found');
  if (['cancelled'].includes(sub.status)) throw new AppError('This subscription has been cancelled.', 422);
  const gw = payments.get('paystack');
  if (!gw.isConfigured()) throw new AppError('Online payment is not configured yet. Please contact us.', 503);
  const payment = await Payment.create({ reference: ref('PAY'), customer_id: sub.customer_id, subscription_id: sub.id, plan_id: sub.plan_id, amount: sub.plan.price, currency: sub.plan.currency, status: 'pending', purpose: 'renewal' });
  const init = await gw.initialize({ email: sub.customer.email, amount: Number(sub.plan.price), currency: sub.plan.currency, reference: payment.reference, callbackUrl: `${config.appUrl}/payments/callback`, metadata: { payment_id: payment.id, subscription_id: sub.id }, planCode: sub.plan.paystack_plan_code || null });
  return { redirectUrl: init.authorizationUrl, payment };
}

function vars(customer, plan, sub, payment) {
  return {
    name: customer && customer.name ? customer.name : 'there', email: customer ? customer.email : '', plan_name: plan ? plan.name : '',
    amount: payment ? formatMoney(payment.amount, payment.currency) : (plan ? formatMoney(plan.price, plan.currency) : ''),
    reference: payment ? payment.reference : (sub ? sub.reference : ''), status: sub ? sub.status : '',
    period_end: sub && sub.current_period_end ? formatDate(sub.current_period_end) : 'No expiry',
    pay_url: sub ? `${config.appUrl}/subscriptions/${sub.reference}/pay` : '',
  };
}

/**
 * Apply a VERIFIED successful charge. Idempotent; checks amount & currency; row-locked inside a transaction.
 */
async function applyVerifiedSuccess(payment, v) {
  let notify = null;
  await sequelize.transaction(async (t) => {
    const p = await Payment.findByPk(payment.id, { transaction: t, lock: t.LOCK.UPDATE });
    if (p.status === 'success') return; // already processed
    const expected = Number(p.amount);
    if (Math.round(v.amount * 100) !== Math.round(expected * 100) || String(v.currency).toUpperCase() !== String(p.currency).toUpperCase()) {
      await p.update({ status: 'failed', gateway_response: `Amount/currency mismatch: got ${v.amount} ${v.currency}, expected ${expected} ${p.currency}`, verified_at: new Date() }, { transaction: t });
      return;
    }
    await p.update({ status: 'success', paid_at: v.paidAt ? new Date(v.paidAt) : new Date(), verified_at: new Date(), channel: v.channel || null, gateway_response: v.gatewayResponse || null, provider_transaction_id: v.transactionId || null }, { transaction: t });
    if (p.subscription_id) {
      const sub = await Subscription.findByPk(p.subscription_id, { transaction: t, lock: t.LOCK.UPDATE, include: [{ model: SubscriptionPlan, as: 'plan', paranoid: false }] });
      const now = new Date();
      const wasActive = ['active', 'past_due'].includes(sub.status) || (sub.status === 'trialing');
      const base = sub.current_period_end && new Date(sub.current_period_end) > now && sub.status !== 'pending' ? new Date(sub.current_period_end) : now;
      const update = {
        status: 'active', starts_at: sub.starts_at || now, current_period_end: addInterval(base, sub.plan),
        provider_customer_code: v.customerCode || sub.provider_customer_code, expiry_notified_at: null,
      };
      if (wasActive && sub.status !== 'trialing') update.renewal_count = sub.renewal_count + 1;
      if (sub.plan.paystack_plan_code) update.auto_renew = true;
      if (sub.plan.duration_cycles && (update.renewal_count || sub.renewal_count) + 1 >= sub.plan.duration_cycles) update.auto_renew = false;
      await sub.update(update, { transaction: t });
      notify = { sub, renewal: wasActive && sub.status !== 'pending' };
    }
  });
  const fresh = await Payment.findByPk(payment.id, { include: [{ model: Customer, as: 'customer' }, { model: SubscriptionPlan, as: 'plan', paranoid: false }, { model: Subscription, as: 'subscription' }] });
  if (fresh.status === 'success' && notify) {
    const v2 = vars(fresh.customer, fresh.plan, fresh.subscription, fresh);
    await mail.sendTemplate(notify.renewal ? 'subscription.renewed' : 'payment.success', fresh.customer.email, v2);
    await mail.sendTemplate('payment.admin', await mail.adminRecipients(), v2);
    await mail.notifyStaff('payment', `Payment received: ${v2.amount} – ${fresh.customer.email}`, `/admin/payments/${fresh.id}`);
  }
  return fresh;
}

async function applyFailure(payment, v) {
  if (payment.status === 'success') return payment;
  const status = v.status === 'abandoned' ? 'abandoned' : 'failed';
  await payment.update({ status, gateway_response: v.gatewayResponse || v.message || status, verified_at: new Date() });
  const full = await Payment.findByPk(payment.id, { include: [{ model: Customer, as: 'customer' }, { model: SubscriptionPlan, as: 'plan', paranoid: false }, { model: Subscription, as: 'subscription' }] });
  if (full.subscription && full.subscription.status === 'pending') await full.subscription.update({ status: 'failed' });
  if (status === 'failed' && full.customer) await mail.sendTemplate('payment.failed', full.customer.email, vars(full.customer, full.plan, full.subscription, full));
  return full;
}

/** Verify a payment with Paystack (server-to-server) and update records. Used by the callback page and admin "re-verify". */
async function verifyReference(reference) {
  const payment = await Payment.findOne({ where: { reference: String(reference || '') } });
  if (!payment) throw new NotFoundError('Payment not found');
  if (payment.status === 'success') return payment;
  const v = await payments.get(payment.provider).verify(payment.reference);
  if (v.ok && v.status === 'success') return applyVerifiedSuccess(payment, v);
  if (v.ok && ['failed', 'abandoned', 'reversed'].includes(v.status)) return applyFailure(payment, v);
  return payment; // still pending (e.g. bank transfer processing)
}

/** Process a Paystack webhook. Signature is verified BEFORE anything is trusted. */
async function handleWebhook(rawBody, signature) {
  const gw = payments.get('paystack');
  const hash = sha256(rawBody);
  let payload = {};
  try { payload = JSON.parse(rawBody.toString('utf8')); } catch { payload = {}; }
  const valid = gw.verifySignature(rawBody, signature);
  const existing = await PaymentWebhook.findOne({ where: { payload_hash: hash } });
  if (existing) return { duplicate: true, status: existing.status };
  const record = await PaymentWebhook.create({
    provider: 'paystack', event: String(payload.event || 'unknown').slice(0, 100), reference: payload.data ? String(payload.data.reference || payload.data.subscription_code || payload.data.transaction_reference || '').slice(0, 100) : null,
    payload_hash: hash, signature_valid: valid, payload: valid ? payload : null, status: valid ? 'received' : 'rejected', error: valid ? null : 'Invalid signature',
  });
  if (!valid) return { rejected: true };
  try {
    const result = await processEvent(payload);
    await record.update({ status: result === 'ignored' ? 'ignored' : 'processed', processed_at: new Date() });
    return { processed: true, result };
  } catch (e) {
    await record.update({ status: 'failed', error: String(e.message).slice(0, 1000) });
    throw e;
  }
}

async function processEvent(payload) {
  const { event, data = {} } = payload;
  if (event === 'charge.success') {
    let payment = data.reference ? await Payment.findOne({ where: { reference: data.reference } }) : null;
    if (!payment) {
      // Recurring renewal charge created by Paystack for a plan subscription
      const planCode = data.plan && typeof data.plan === 'object' ? data.plan.plan_code : null;
      const email = data.customer ? String(data.customer.email || '').toLowerCase() : null;
      if (!planCode || !email) return 'ignored';
      const plan = await SubscriptionPlan.findOne({ where: { paystack_plan_code: planCode }, paranoid: false });
      const customer = await Customer.findOne({ where: { email } });
      if (!plan || !customer) return 'ignored';
      const sub = await Subscription.findOne({ where: { plan_id: plan.id, customer_id: customer.id, status: { [Op.in]: ['active', 'past_due', 'trialing', 'expired'] } }, order: [['id', 'DESC']] });
      if (!sub) return 'ignored';
      payment = await Payment.create({ reference: data.reference, customer_id: customer.id, subscription_id: sub.id, plan_id: plan.id, amount: Number(data.amount) / 100, currency: data.currency || plan.currency, status: 'pending', purpose: 'renewal' });
    }
    // Defence in depth: confirm with the API rather than trusting the webhook body alone.
    const v = await payments.get('paystack').verify(payment.reference);
    if (v.ok && v.status === 'success') { await applyVerifiedSuccess(payment, v); return 'processed'; }
    return 'ignored';
  }
  if (event === 'subscription.create') {
    const planCode = data.plan ? data.plan.plan_code : null;
    const email = data.customer ? String(data.customer.email || '').toLowerCase() : null;
    const plan = planCode ? await SubscriptionPlan.findOne({ where: { paystack_plan_code: planCode }, paranoid: false }) : null;
    const customer = email ? await Customer.findOne({ where: { email } }) : null;
    if (!plan || !customer) return 'ignored';
    const sub = await Subscription.findOne({ where: { plan_id: plan.id, customer_id: customer.id }, order: [['id', 'DESC']] });
    if (!sub) return 'ignored';
    await sub.update({ provider_subscription_code: data.subscription_code, provider_email_token: data.email_token, auto_renew: true, current_period_end: data.next_payment_date ? new Date(data.next_payment_date) : sub.current_period_end });
    return 'processed';
  }
  if (['subscription.disable', 'subscription.not_renew'].includes(event)) {
    const sub = await Subscription.findOne({ where: { provider_subscription_code: data.subscription_code || '' } });
    if (!sub) return 'ignored';
    await sub.update({ auto_renew: false, ...(event === 'subscription.disable' ? { cancelled_at: sub.cancelled_at || new Date() } : {}) });
    return 'processed';
  }
  if (event === 'invoice.payment_failed') {
    const code = data.subscription ? data.subscription.subscription_code : null;
    const sub = code ? await Subscription.findOne({ where: { provider_subscription_code: code }, include: [{ model: Customer, as: 'customer' }, { model: SubscriptionPlan, as: 'plan', paranoid: false }] }) : null;
    if (!sub) return 'ignored';
    await sub.update({ status: 'past_due' });
    await mail.sendTemplate('payment.failed', sub.customer.email, vars(sub.customer, sub.plan, sub));
    return 'processed';
  }
  if (event && event.startsWith('refund.')) {
    const reference = data.transaction_reference || (data.transaction && data.transaction.reference);
    const payment = reference ? await Payment.findOne({ where: { reference } }) : null;
    if (!payment) return 'ignored';
    const amount = data.amount ? Number(data.amount) / 100 : null;
    const map = { 'refund.pending': 'refund_pending', 'refund.processing': 'refund_pending', 'refund.processed': amount && amount < Number(payment.amount) ? 'partially_refunded' : 'refunded', 'refund.failed': 'success' };
    if (map[event]) await payment.update({ status: map[event], refunded_amount: event === 'refund.processed' ? amount || payment.amount : payment.refunded_amount });
    return 'processed';
  }
  return 'ignored';
}

async function cancel(sub) {
  const gw = payments.get(sub.provider || 'paystack');
  if (sub.provider_subscription_code && sub.provider_email_token && gw.isConfigured()) {
    await gw.disableSubscription(sub.provider_subscription_code, sub.provider_email_token);
  }
  await sub.update({ status: 'cancelled', cancelled_at: new Date(), auto_renew: false });
  const full = await Subscription.findByPk(sub.id, { include: [{ model: Customer, as: 'customer' }, { model: SubscriptionPlan, as: 'plan', paranoid: false }] });
  if (full.customer) await mail.sendTemplate('subscription.cancelled', full.customer.email, vars(full.customer, full.plan, full));
  return full;
}

/** Scheduled maintenance: expire lapsed subscriptions and send renewal reminders. */
async function runMaintenance() {
  const now = new Date();
  const lapsed = await Subscription.findAll({ where: { status: { [Op.in]: ['active', 'trialing', 'past_due'] }, current_period_end: { [Op.lt]: now } }, include: [{ model: Customer, as: 'customer' }, { model: SubscriptionPlan, as: 'plan', paranoid: false }] });
  let expired = 0;
  for (const s of lapsed) {
    // Auto-renewing Paystack subscriptions get a 3-day grace period for the renewal charge to arrive.
    if (s.auto_renew && new Date(s.current_period_end).getTime() > now.getTime() - 3 * 86400000) continue;
    await s.update({ status: 'expired', expired_at: now });
    if (s.customer) await mail.sendTemplate('subscription.expired', s.customer.email, vars(s.customer, s.plan, s));
    expired += 1;
  }
  const soon = await Subscription.findAll({ where: { status: { [Op.in]: ['active', 'trialing'] }, auto_renew: false, expiry_notified_at: null, current_period_end: { [Op.between]: [now, new Date(now.getTime() + 3 * 86400000)] } }, include: [{ model: Customer, as: 'customer' }, { model: SubscriptionPlan, as: 'plan', paranoid: false }] });
  for (const s of soon) {
    if (s.customer) await mail.sendTemplate('subscription.renewal_reminder', s.customer.email, vars(s.customer, s.plan, s));
    await s.update({ expiry_notified_at: now });
  }
  return { expired, reminded: soon.length };
}

module.exports = { startCheckout, startRenewal, verifyReference, handleWebhook, cancel, runMaintenance, addInterval, INTERVAL_LABEL, applyVerifiedSuccess };
