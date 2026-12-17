'use strict';
/**
 * Online payments with Paystack for fees (consultation, visa assistance, …) and for
 * payment links staff send to a client.
 *
 * Safety rules:
 *  - the amount always comes from the server (the fee, or the payment link), except for
 *    fees an admin set to "customer enters the amount", which have a minimum;
 *  - a payment is only marked paid after the server verifies it with Paystack and the
 *    amount and currency match; the browser redirect alone never marks anything paid;
 *  - webhooks must carry a valid Paystack signature and are re-verified with the API;
 *  - marking paid is atomic, so receipts and CRM notes are sent once even if the
 *    callback, the webhook and the scheduler all confirm the same payment.
 */
const { Op } = require('sequelize');
const config = require('../config');
const m = require('../models');
const paystack = require('./payments/paystack');
const mail = require('./mailService');
const settings = require('./settingsService');
const { randomToken, sha256, formatMoney, formatDateTime } = require('../utils/helpers');
const { AppError, ValidationError } = require('../utils/errors');

const EMAIL_RE = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]{2,}$/;
const MAX_AMOUNT = 100000000; // ₦100m: guards against typos in custom amounts

const newReference = () => `PJP-${randomToken(10).toUpperCase()}`;
const money = (v) => Math.round(Number(v) * 100) / 100;

async function isEnabled() {
  const s = await settings.all();
  return !!s['payments.enabled'] && paystack.isConfigured();
}

async function activeItems() {
  return m.PaymentItem.findAll({ where: { is_active: true }, order: [['sort_order', 'ASC'], ['name', 'ASC']], include: [{ model: m.Service, as: 'service', attributes: ['id', 'title', 'slug', 'icon'] }] });
}

/** The amount to charge for a fee: fixed, or the customer's amount (at least the minimum). */
function amountFor(item, requested) {
  if (item.amount_type === 'fixed') {
    const a = money(item.amount);
    if (!(a > 0)) throw new AppError('This fee has no price set yet. Please contact us.', 422);
    return a;
  }
  const raw = String(requested == null ? '' : requested).replace(/[,\s₦]/g, '');
  const a = money(raw);
  const min = Number(item.min_amount) > 0 ? money(item.min_amount) : 100;
  if (!raw || !Number.isFinite(a) || a <= 0) throw new ValidationError(undefined, { amount: 'Enter the amount you were quoted.' });
  if (a < min) throw new ValidationError(undefined, { amount: `The minimum for this payment is ${formatMoney(min, item.currency)}.` });
  if (a > MAX_AMOUNT) throw new ValidationError(undefined, { amount: 'Please check the amount.' });
  return a;
}

function checkPayer({ name, email, phone }) {
  const errors = {};
  const n = String(name || '').trim().slice(0, 191);
  const e = String(email || '').trim().toLowerCase().slice(0, 191);
  const p = String(phone || '').trim().slice(0, 60);
  if (n.length < 2) errors.name = 'Enter your full name.';
  if (!EMAIL_RE.test(e)) errors.email = 'Enter a valid email address — your receipt is sent there.';
  if (p && !/^[+\d][\d\s()-]{5,}$/.test(p)) errors.phone = 'Enter a valid phone number.';
  if (Object.keys(errors).length) throw new ValidationError(undefined, errors);
  return { name: n, email: e, phone: p || null };
}

async function findOrCreateCustomer(payer) {
  let c = await m.Customer.findOne({ where: { email: payer.email } });
  if (!c) c = await m.Customer.create({ email: payer.email, name: payer.name, phone: payer.phone });
  else if ((!c.phone && payer.phone) || (!c.name && payer.name)) await c.update({ phone: c.phone || payer.phone, name: c.name || payer.name });
  return c;
}

/**
 * Creates a pending payment and returns Paystack's checkout URL.
 * Pass either `item` (a fee) or `request` (a payment link).
 */
async function startCheckout({ item, request, payer: rawPayer, amount, note, enquiryRef, ip }) {
  if (!(await isEnabled())) throw new AppError('Online payments are not available right now. Please contact us to pay.', 503);
  const payer = checkPayer(rawPayer || {});
  const customer = await findOrCreateCustomer(payer);

  let enquiry = null;
  let description; let total; let currency;
  if (request) {
    if (request.status !== 'open') throw new AppError(request.status === 'paid' ? 'This payment link has already been paid.' : 'This payment link is no longer active.', 410);
    if (request.expires_at && new Date(request.expires_at) < new Date()) throw new AppError('This payment link has expired. Please ask us for a new one.', 410);
    description = request.description; total = money(request.amount); currency = request.currency;
    if (request.enquiry_id) enquiry = await m.Enquiry.findByPk(request.enquiry_id);
  } else {
    if (!item || !item.is_active) throw new AppError('This payment is not available.', 404);
    description = item.name; total = amountFor(item, amount); currency = item.currency;
    const ref = String(enquiryRef || '').trim().toUpperCase().slice(0, 32);
    if (ref) {
      // Link to the client's enquiry only when the reference and email both match.
      const e = await m.Enquiry.findOne({ where: { reference: ref }, include: [{ model: m.Customer, as: 'customer' }] });
      if (e && e.customer && e.customer.email === payer.email) enquiry = e;
    }
  }

  const payment = await m.Payment.create({
    reference: newReference(), provider: 'paystack',
    payment_item_id: item ? item.id : (request && request.payment_item_id) || null,
    payment_request_id: request ? request.id : null,
    enquiry_id: enquiry ? enquiry.id : null, customer_id: customer.id,
    service_id: (item && item.service_id) || (enquiry && enquiry.service_id) || null,
    description, payer_name: payer.name, payer_email: payer.email, payer_phone: payer.phone,
    note: note ? String(note).trim().slice(0, 1000) : null,
    amount: total, currency, status: 'pending',
    ip_hash: ip ? sha256(`${ip}|${config.sessionSecret}`) : null,
    metadata: enquiryRef && !enquiry ? { enquiry_ref_unmatched: String(enquiryRef).slice(0, 32) } : null,
  });

  try {
    const init = await paystack.initialize({
      email: payer.email, amount: total, currency, reference: payment.reference,
      callbackUrl: `${config.appUrl}/payments/callback`,
      metadata: {
        payment_id: payment.id, description,
        custom_fields: [
          { display_name: 'Payment for', variable_name: 'payment_for', value: description },
          { display_name: 'Customer name', variable_name: 'customer_name', value: payer.name },
          ...(enquiry ? [{ display_name: 'Enquiry', variable_name: 'enquiry', value: enquiry.reference }] : []),
        ],
      },
    });
    return { url: init.authorizationUrl, payment };
  } catch (e) {
    await payment.update({ status: 'failed', gateway_response: String(e.message || 'Could not start payment').slice(0, 255) });
    console.error('[payments] initialize failed', e.message);
    throw new AppError('We could not connect to Paystack. Please try again in a moment.', 502);
  }
}

/** Side effects of a newly confirmed payment: link, CRM note, receipt, staff alerts. */
async function afterPaid(payment) {
  const full = await m.Payment.findByPk(payment.id, { include: [{ model: m.Enquiry, as: 'enquiry' }, { model: m.PaymentRequest, as: 'request' }] });
  if (full.request && full.request.status === 'open') await full.request.update({ status: 'paid', paid_at: full.paid_at });
  if (full.request) await require('./bookingService').onRequestPaid(full.request.id).catch((e) => console.error('[payments] booking update', e.message));
  const amount = formatMoney(full.amount, full.currency);
  if (full.enquiry) {
    await m.EnquiryNote.create({ enquiry_id: full.enquiry.id, type: 'note', body: `Online payment received: ${amount} for "${full.description}" (Paystack reference ${full.reference}).` });
    if (full.enquiry.status === 'awaiting_payment') {
      await full.enquiry.update({ status: 'in_progress' });
      await m.EnquiryNote.create({ enquiry_id: full.enquiry.id, type: 'status', body: 'Status changed from Awaiting Payment to In Progress after online payment.' });
    }
  }
  const vars = {
    name: full.payer_name || 'there', amount, description: full.description, reference: full.reference,
    paid_at: formatDateTime(full.paid_at), channel: full.channel || 'Paystack',
    receipt_url: `${config.appUrl}/payments/receipt/${full.reference}`,
    enquiry_reference: full.enquiry ? full.enquiry.reference : '—',
    admin_url: `${config.appUrl}/admin/payments/${full.id}`, email: full.payer_email, phone: full.payer_phone || '—',
  };
  await mail.sendTemplate('payment.receipt', full.payer_email, vars).catch((e) => console.error('[payments] receipt email', e.message));
  const s = await settings.all();
  const to = s['payments.notify_email'] || (await mail.adminRecipients());
  if (to) await mail.sendTemplate('payment.staff', to, vars).catch((e) => console.error('[payments] staff email', e.message));
  await mail.notifyStaff('payment', `Payment received: ${amount} from ${full.payer_name || full.payer_email}`, `/admin/payments/${full.id}`);
  return full;
}

/** Applies a Paystack verification result to a payment. Returns the up-to-date payment. */
async function apply(payment, v) {
  if (!v || !v.ok) return payment;
  const base = { channel: v.channel, gateway_response: v.gatewayResponse ? String(v.gatewayResponse).slice(0, 255) : null, provider_transaction_id: v.transactionId, verified_at: new Date() };
  if (v.status === 'success') {
    const matches = v.reference === payment.reference && Math.abs(Number(v.amount) - Number(payment.amount)) < 0.005 && String(v.currency).toUpperCase() === String(payment.currency).toUpperCase();
    if (!matches) {
      if (payment.status === 'pending') {
        await payment.update({ ...base, status: 'failed', gateway_response: `Amount mismatch: Paystack reported ${v.currency} ${v.amount}` });
        await mail.notifyStaff('payment', `Payment ${payment.reference} did not match the expected amount — check it in Paystack`, `/admin/payments/${payment.id}`);
      }
      return payment.reload();
    }
    const [changed] = await m.Payment.update({ ...base, status: 'success', paid_at: v.paidAt ? new Date(v.paidAt) : new Date() },
      { where: { id: payment.id, status: { [Op.in]: ['pending', 'failed', 'abandoned'] } } });
    await payment.reload();
    if (changed) await afterPaid(payment);
    return payment;
  }
  if (['failed', 'abandoned', 'reversed'].includes(v.status) && payment.status === 'pending') {
    await payment.update({ ...base, status: v.status === 'reversed' ? 'failed' : v.status });
  } else if (payment.status === 'pending') {
    await payment.update({ verified_at: new Date() });
  }
  return payment.reload();
}

/** Verifies a payment with Paystack (callback, admin "check again", scheduler). */
async function confirm(reference) {
  const payment = await m.Payment.findOne({ where: { reference: String(reference || '').slice(0, 64) } });
  if (!payment) return null;
  if (payment.status === 'success' || payment.status === 'refunded' || !paystack.isConfigured()) return payment;
  try { return await apply(payment, await paystack.verify(payment.reference)); } catch (e) {
    console.error('[payments] verify failed', payment.reference, e.message);
    return payment;
  }
}

/** Paystack webhook. Returns { status } for the HTTP response. */
async function handleWebhook(rawBody, signature) {
  const raw = Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(String(rawBody || ''));
  const valid = paystack.verifySignature(raw, signature);
  let body = {};
  try { body = JSON.parse(raw.toString('utf8')); } catch { /* logged below */ }
  const event = String(body.event || 'unknown').slice(0, 100);
  const reference = body.data && body.data.reference ? String(body.data.reference).slice(0, 100) : null;
  const hash = sha256(raw);
  if (!valid) {
    await m.PaymentWebhook.create({ event, reference, payload_hash: hash, signature_valid: false, result: 'rejected: bad signature' });
    return { status: 401 };
  }
  const dup = await m.PaymentWebhook.findOne({ where: { payload_hash: hash, signature_valid: true } });
  const log = await m.PaymentWebhook.create({ event, reference, payload_hash: hash, signature_valid: true, result: dup ? 'duplicate' : 'received' });
  if (dup) return { status: 200 };
  let result = 'ignored';
  if (event === 'charge.success' && reference) {
    const p = await confirm(reference); // never trust the payload: re-verify with the API
    result = p ? `payment ${p.status}` : 'unknown reference';
  } else if (event === 'refund.processed' && body.data) {
    const ref = body.data.transaction_reference || (body.data.transaction && body.data.transaction.reference);
    const p = ref ? await m.Payment.findOne({ where: { reference: String(ref).slice(0, 64), status: 'success' } }) : null;
    if (p) { await p.update({ status: 'refunded', refunded_at: new Date(), refund_note: 'Refund processed by Paystack' }); result = 'refunded'; }
  }
  await log.update({ result });
  return { status: 200 };
}

/** Pending payments that never came back (closed tab, no webhook): ask Paystack. */
async function reconcilePending(limit = 25) {
  if (!paystack.isConfigured()) return 0;
  const rows = await m.Payment.findAll({
    where: { status: 'pending', created_at: { [Op.lte]: new Date(Date.now() - 5 * 60000), [Op.gte]: new Date(Date.now() - 3 * 86400000) } },
    order: [['created_at', 'ASC']], limit,
  });
  for (const p of rows) {
    await confirm(p.reference);
    await p.reload();
    // Older than a day and still unpaid: the customer left the checkout.
    if (p.status === 'pending' && Date.now() - new Date(p.created_at).getTime() > 86400000) await p.update({ status: 'abandoned' });
  }
  return rows.length;
}

/** Staff create a payment link (usually from an enquiry) and email it to the client. */
async function createRequest({ enquiryId, itemId, description, amount, currency = 'NGN', name, email, phone, expiresDays, sendEmail = true }, user) {
  const errors = {};
  const enquiry = enquiryId ? await m.Enquiry.findByPk(enquiryId, { include: [{ model: m.Customer, as: 'customer' }] }) : null;
  const item = itemId ? await m.PaymentItem.findByPk(itemId) : null;
  const desc = String(description || (item && item.name) || '').trim().slice(0, 255);
  const a = money(String(amount == null || amount === '' ? (item && item.amount_type === 'fixed' ? item.amount : '') : amount).replace(/[,\s₦]/g, ''));
  const to = String(email || (enquiry && enquiry.customer && enquiry.customer.email) || '').trim().toLowerCase();
  if (desc.length < 3) errors.description = 'Describe what the payment is for.';
  if (!(a >= 100) || a > MAX_AMOUNT) errors.amount = 'Enter an amount of at least ₦100.';
  if (!EMAIL_RE.test(to)) errors.email = 'Enter the client’s email address.';
  if (Object.keys(errors).length) throw new ValidationError(undefined, errors);
  const s = await settings.all();
  const days = Math.min(Math.max(parseInt(expiresDays || s['payments.link_expiry_days'] || 14, 10) || 14, 1), 90);
  const customer = enquiry && enquiry.customer ? enquiry.customer : await findOrCreateCustomer({ email: to, name: name || null, phone: phone || null });
  const request = await m.PaymentRequest.create({
    token: randomToken(24), enquiry_id: enquiry ? enquiry.id : null, customer_id: customer.id, payment_item_id: item ? item.id : null,
    description: desc, amount: a, currency: (item && item.currency) || currency, name: String(name || customer.name || '').slice(0, 191) || null,
    email: to, phone: String(phone || customer.phone || '').slice(0, 60) || null, status: 'open',
    expires_at: new Date(Date.now() + days * 86400000), created_by: user ? user.id : null,
  });
  if (enquiry) {
    await m.EnquiryNote.create({ enquiry_id: enquiry.id, user_id: user ? user.id : null, type: 'email', body: `Payment link sent: ${formatMoney(a, request.currency)} for "${desc}". Link expires ${formatDateTime(request.expires_at)}.` });
    if (['new', 'contacted', 'in_progress', 'awaiting_documents'].includes(enquiry.status)) await enquiry.update({ status: 'awaiting_payment' });
  }
  if (sendEmail) await sendRequestEmail(request);
  return request;
}

const requestUrl = (r) => `${config.appUrl}/pay/r/${r.token}`;

async function sendRequestEmail(request) {
  return mail.sendTemplate('payment.request', request.email, {
    name: request.name || 'there', amount: formatMoney(request.amount, request.currency), description: request.description,
    pay_url: requestUrl(request), expires_at: formatDateTime(request.expires_at),
  });
}

async function stats(since = new Date(Date.now() - 30 * 86400000)) {
  const where = { status: 'success', paid_at: { [Op.gte]: since } };
  const [count, total, pending, openLinks] = await Promise.all([
    m.Payment.count({ where }), m.Payment.sum('amount', { where }),
    m.Payment.count({ where: { status: 'pending' } }), m.PaymentRequest.count({ where: { status: 'open' } }),
  ]);
  return { count, total: Number(total || 0), pending, openLinks };
}

module.exports = {
  isEnabled, activeItems, amountFor, startCheckout, confirm, apply, handleWebhook, reconcilePending,
  createRequest, sendRequestEmail, requestUrl, stats, newReference, gateway: paystack,
};
