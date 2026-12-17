'use strict';
/** Admin → Payments: Paystack transactions, payment links and refunds. Fees use the generic resource screens. */
const models = require('../../models');
const audit = require('../../services/auditService');
const payments = require('../../services/paymentService');
const paystack = require('../../services/payments/paystack');
const settings = require('../../services/settingsService');
const { plain } = require('../../utils/sanitize');
const { paginate, csv, formatMoney } = require('../../utils/helpers');
const { NotFoundError, AppError } = require('../../utils/errors');

const { Payment, PaymentRequest, PaymentItem, Enquiry, Customer, User, Op } = models;
const STATUSES = ['success', 'pending', 'failed', 'abandoned', 'refunded'];

function filters(req) {
  const where = {};
  const q = plain(req.query.q || '').slice(0, 100);
  if (q) where[Op.or] = [{ reference: { [Op.like]: `%${q}%` } }, { payer_email: { [Op.like]: `%${q}%` } }, { payer_name: { [Op.like]: `%${q}%` } }, { description: { [Op.like]: `%${q}%` } }];
  if (STATUSES.includes(req.query.status)) where.status = req.query.status;
  const from = req.query.from ? new Date(req.query.from) : null;
  const to = req.query.to ? new Date(`${req.query.to}T23:59:59`) : null;
  if (from && !Number.isNaN(from.getTime())) where.created_at = { ...(where.created_at || {}), [Op.gte]: from };
  if (to && !Number.isNaN(to.getTime())) where.created_at = { ...(where.created_at || {}), [Op.lte]: to };
  return { where, q };
}

async function envStatus() {
  return { configured: paystack.isConfigured(), mode: paystack.mode(), enabled: !!(await settings.get('payments.enabled', false)) };
}

async function index(req, res) {
  const { where, q } = filters(req);
  if (req.query.format === 'csv') {
    const all = await Payment.findAll({ where, order: [['created_at', 'DESC']], include: [{ model: Enquiry, as: 'enquiry', attributes: ['reference'] }] });
    await audit.log(req, 'export', 'Payment', null, `Exported ${all.length} payments`);
    res.set('Content-Type', 'text/csv; charset=utf-8').set('Content-Disposition', `attachment; filename="payments-${new Date().toISOString().slice(0, 10)}.csv"`);
    return res.send(csv(all, [
      { label: 'Reference', key: 'reference' }, { label: 'Status', key: 'status' }, { label: 'Payment for', key: 'description' },
      { label: 'Amount', value: (r) => Number(r.amount).toFixed(2) }, { label: 'Currency', key: 'currency' },
      { label: 'Name', key: 'payer_name' }, { label: 'Email', key: 'payer_email' }, { label: 'Phone', key: 'payer_phone' },
      { label: 'Enquiry', value: (r) => (r.enquiry ? r.enquiry.reference : '') }, { label: 'Channel', key: 'channel' },
      { label: 'Created', value: (r) => r.created_at }, { label: 'Paid', value: (r) => r.paid_at || '' }, { label: 'Refunded', value: (r) => r.refunded_at || '' },
    ]));
  }
  const total = await Payment.count({ where });
  const pg = paginate(req.query.page, 50, total);
  const rows = await Payment.findAll({ where, order: [['created_at', 'DESC']], limit: pg.perPage, offset: pg.offset, include: [{ model: Enquiry, as: 'enquiry', attributes: ['id', 'reference'] }] });
  const sumWhere = { ...where, status: 'success' };
  const totalPaid = Number((await Payment.sum('amount', { where: sumWhere })) || 0);
  res.render('admin/payments', { title: 'Payments', rows, pg, q, query: req.query, totalPaid, stats: await payments.stats(), env: await envStatus() });
}

async function show(req, res) {
  const p = await Payment.findByPk(req.params.id, { include: [
    { model: Enquiry, as: 'enquiry', attributes: ['id', 'reference', 'status', 'subject'] }, { model: Customer, as: 'customer' },
    { model: PaymentItem, as: 'item', attributes: ['id', 'name', 'slug'] }, { model: PaymentRequest, as: 'request' }, { model: models.Service, as: 'service', attributes: ['title', 'slug'] },
  ] });
  if (!p) throw new NotFoundError();
  const hooks = await models.PaymentWebhook.findAll({ where: { reference: p.reference }, order: [['created_at', 'DESC']], limit: 10 });
  res.render('admin/payment-show', { title: `Payment ${p.reference}`, p, hooks, env: await envStatus() });
}

/** Ask Paystack again (e.g. the customer closed the page before returning). */
async function verify(req, res) {
  const p = await Payment.findByPk(req.params.id);
  if (!p) throw new NotFoundError();
  if (!paystack.isConfigured()) { req.flash('error', 'Paystack keys are not configured on the server.'); return res.redirect(`/admin/payments/${p.id}`); }
  const before = p.status;
  const after = await payments.confirm(p.reference);
  await audit.log(req, 'verify', 'Payment', p.id, `Checked ${p.reference} with Paystack: ${before} → ${after.status}`);
  req.flash('success', after.status === before ? `Paystack still reports this payment as ${after.status}.` : `Payment updated: ${after.status}.`);
  return res.redirect(`/admin/payments/${p.id}`);
}

/** Record a refund made in the Paystack dashboard (refunds themselves are issued in Paystack). */
async function markRefunded(req, res) {
  const p = await Payment.findByPk(req.params.id);
  if (!p) throw new NotFoundError();
  if (p.status !== 'success') throw new AppError('Only successful payments can be marked as refunded.', 422);
  const note = plain(req.body.refund_note || '').slice(0, 255) || 'Refunded';
  await p.update({ status: 'refunded', refunded_at: new Date(), refund_note: note });
  if (p.enquiry_id) await models.EnquiryNote.create({ enquiry_id: p.enquiry_id, user_id: req.user.id, type: 'note', body: `Payment ${p.reference} (${formatMoney(p.amount, p.currency)}) marked as refunded: ${note}` });
  await audit.log(req, 'refund', 'Payment', p.id, `Marked ${p.reference} as refunded: ${note}`);
  req.flash('success', 'Payment marked as refunded.');
  return res.redirect(`/admin/payments/${p.id}`);
}

/* ---------- Payment links ---------- */

async function requests(req, res) {
  const where = {};
  if (['open', 'paid', 'cancelled'].includes(req.query.status)) where.status = req.query.status;
  const total = await PaymentRequest.count({ where });
  const pg = paginate(req.query.page, 50, total);
  const rows = await PaymentRequest.findAll({ where, order: [['created_at', 'DESC']], limit: pg.perPage, offset: pg.offset, include: [{ model: Enquiry, as: 'enquiry', attributes: ['id', 'reference'] }, { model: User, as: 'creator', attributes: ['name'] }] });
  const items = await PaymentItem.findAll({ where: { is_active: true }, order: [['sort_order', 'ASC']] });
  const enquiry = req.query.enquiry ? await Enquiry.findByPk(req.query.enquiry, { include: [{ model: Customer, as: 'customer' }] }) : null;
  res.render('admin/payment-requests', { title: 'Payment links', rows, pg, query: req.query, items, enquiry, env: await envStatus(), linkUrl: payments.requestUrl, expiryDays: await settings.get('payments.link_expiry_days', 14) });
}

async function createRequest(req, res) {
  const b = req.body;
  const back = b.enquiry_id ? `/admin/enquiries/${parseInt(b.enquiry_id, 10)}` : '/admin/payments/links';
  try {
    const r = await payments.createRequest({
      enquiryId: parseInt(b.enquiry_id, 10) || null, itemId: parseInt(b.payment_item_id, 10) || null, description: plain(b.description), amount: b.amount,
      name: plain(b.name), email: plain(b.email), phone: plain(b.phone), expiresDays: b.expires_days, sendEmail: b.send_email !== '0',
    }, req.user);
    await audit.log(req, 'create', 'PaymentRequest', r.id, `Payment link ${formatMoney(r.amount, r.currency)} for "${r.description}" sent to ${r.email}`);
    req.flash('success', `Payment link for ${formatMoney(r.amount, r.currency)} ${b.send_email !== '0' ? `emailed to ${r.email}` : 'created'}. Link: ${payments.requestUrl(r)}`);
  } catch (e) {
    if (!(e instanceof AppError)) throw e;
    req.flash('error', e.details && Object.keys(e.details).length ? Object.values(e.details).join(' ') : e.message);
  }
  return res.redirect(back);
}

async function resendRequest(req, res) {
  const r = await PaymentRequest.findByPk(req.params.id);
  if (!r) throw new NotFoundError();
  if (r.status !== 'open') throw new AppError('Only open payment links can be resent.', 422);
  if (r.expires_at && new Date(r.expires_at) < new Date()) {
    const days = parseInt(await settings.get('payments.link_expiry_days', 14), 10) || 14;
    await r.update({ expires_at: new Date(Date.now() + days * 86400000) });
  }
  await payments.sendRequestEmail(r);
  await audit.log(req, 'resend', 'PaymentRequest', r.id, `Resent payment link to ${r.email}`);
  req.flash('success', `Payment link resent to ${r.email}.`);
  return res.redirect(req.get('referer') || '/admin/payments/links');
}

async function cancelRequest(req, res) {
  const r = await PaymentRequest.findByPk(req.params.id);
  if (!r) throw new NotFoundError();
  if (r.status === 'open') {
    await r.update({ status: 'cancelled' });
    if (r.enquiry_id) await models.EnquiryNote.create({ enquiry_id: r.enquiry_id, user_id: req.user.id, type: 'note', body: `Payment link for ${formatMoney(r.amount, r.currency)} ("${r.description}") cancelled.` });
    await audit.log(req, 'cancel', 'PaymentRequest', r.id, `Cancelled payment link for ${r.email}`);
  }
  req.flash('success', 'Payment link cancelled. It can no longer be paid.');
  return res.redirect(req.get('referer') || '/admin/payments/links');
}

module.exports = { index, show, verify, markRefunded, requests, createRequest, resendRequest, cancelRequest };
