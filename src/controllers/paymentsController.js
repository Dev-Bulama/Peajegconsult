'use strict';
/** Public payment pages: list of fees, checkout, payment links, Paystack callback and receipts. */
const models = require('../models');
const siteService = require('../services/siteService');
const payments = require('../services/paymentService');
const { NotFoundError, AppError } = require('../utils/errors');

const noindex = { robots: 'noindex,nofollow' };

async function ctx() { return siteService.publicContext(); }

async function unavailable(res, c) {
  return res.status(503).render('public/message', { ...c, seo: { title: 'Online payments unavailable', ...noindex }, heading: 'Online payments are not available right now', message: 'Please contact us and our team will tell you how to pay.', ctaLabel: 'Contact us', ctaUrl: '/contact' });
}

/** GET /pay — every active fee. */
async function index(req, res) {
  const c = await ctx();
  if (!(await payments.isEnabled())) return unavailable(res, c);
  const items = await payments.activeItems();
  const crumbs = [{ label: 'Home', url: '/' }, { label: c.s['payments.page_title'], url: '/pay' }];
  res.render('public/pay-index', { ...c, items, crumbs, seo: { title: `${c.s['payments.page_title']}${c.s['seo.title_suffix'] || ''}`, description: c.s['payments.page_intro'], canonical: `${require('../config').appUrl}/pay`, robots: 'index,follow' } });
}

async function loadItem(slug) {
  const item = await models.PaymentItem.findOne({ where: { slug, is_active: true }, include: [{ model: models.Service, as: 'service', attributes: ['id', 'title', 'slug', 'icon'] }] });
  if (!item) throw new NotFoundError();
  return item;
}
async function loadRequest(token) {
  if (!/^[a-f0-9]{48}$/.test(String(token))) throw new NotFoundError();
  const request = await models.PaymentRequest.findOne({ where: { token } });
  if (!request) throw new NotFoundError();
  return request;
}

async function showCheckout(req, res, { item, request, errors = {}, values = {}, error = null, status = 200 }) {
  const c = await ctx();
  if (!(await payments.isEnabled())) return unavailable(res, c);
  const crumbs = [{ label: 'Home', url: '/' }, { label: c.s['payments.page_title'], url: '/pay' }, { label: item ? item.name : 'Payment request', url: req.originalUrl }];
  const closed = request && (request.status !== 'open' || (request.expires_at && new Date(request.expires_at) < new Date()));
  res.status(status).render('public/pay-checkout', {
    ...c, item, request, closed, errors, error, crumbs,
    values: { name: request ? request.name : '', email: request ? request.email : '', phone: request ? request.phone : '', ...values },
    action: request ? `/pay/r/${request.token}` : `/pay/${item.slug}`,
    seo: { title: `${item ? item.name : 'Payment request'}${c.s['seo.title_suffix'] || ''}`, ...(request ? noindex : { robots: 'index,follow' }) },
  });
}

async function itemCheckout(req, res) { return showCheckout(req, res, { item: await loadItem(req.params.slug) }); }
async function requestCheckout(req, res) { return showCheckout(req, res, { request: await loadRequest(req.params.token) }); }

async function start(req, res, { item, request }) {
  const b = req.body || {};
  if (b._hp) return res.redirect(303, '/pay'); // honeypot: silently ignore bots
  const values = { name: b.name, email: b.email, phone: b.phone, amount: b.amount, note: b.note, enquiry_ref: b.enquiry_ref };
  if (!request && !b.agree && (await ctx()).s['payments.terms']) {
    return showCheckout(req, res, { item, errors: { agree: 'Please confirm you have read the payment terms.' }, values, status: 422 });
  }
  try {
    const { url } = await payments.startCheckout({ item, request, payer: { name: b.name, email: b.email, phone: b.phone }, amount: b.amount, note: b.note, enquiryRef: b.enquiry_ref, ip: req.ip });
    return res.redirect(303, url);
  } catch (e) {
    if (!(e instanceof AppError)) throw e;
    return showCheckout(req, res, { item, request, values, errors: e.details || {}, error: e.status === 422 ? null : e.message, status: e.status || 400 });
  }
}

async function startItem(req, res) { return start(req, res, { item: await loadItem(req.params.slug) }); }
async function startRequest(req, res) { return start(req, res, { request: await loadRequest(req.params.token) }); }

/** GET /payments/callback?reference=… — Paystack sends the customer back here. Verify, then show the receipt. */
async function callback(req, res) {
  const ref = String(req.query.reference || req.query.trxref || '').slice(0, 64);
  if (!/^PJP-[A-F0-9]{20}$/.test(ref)) throw new NotFoundError();
  const p = await payments.confirm(ref);
  if (!p) throw new NotFoundError();
  return res.redirect(303, `/payments/receipt/${p.reference}`);
}

/** GET /payments/receipt/:reference — the long random reference is the credential. */
async function receipt(req, res) {
  const ref = String(req.params.reference || '');
  if (!/^PJP-[A-F0-9]{20}$/.test(ref)) throw new NotFoundError();
  let p = await models.Payment.findOne({ where: { reference: ref }, include: [{ model: models.Enquiry, as: 'enquiry', attributes: ['reference'] }, { model: models.PaymentItem, as: 'item', attributes: ['slug', 'is_active'] }, { model: models.PaymentRequest, as: 'request', attributes: ['token', 'status'] }] });
  if (!p) throw new NotFoundError();
  if (p.status === 'pending' && p.verified_at === null && Date.now() - new Date(p.created_at).getTime() > 10000) p = (await payments.confirm(ref)) || p;
  const c = await ctx();
  const retryUrl = p.request ? `/pay/r/${p.request.token}` : p.item && p.item.is_active ? `/pay/${p.item.slug}` : '/pay';
  res.render('public/pay-receipt', { ...c, p, retryUrl, crumbs: [{ label: 'Home', url: '/' }, { label: 'Payment receipt', url: req.originalUrl }], seo: { title: 'Payment receipt', ...noindex } });
}

module.exports = { index, itemCheckout, requestCheckout, startItem, startRequest, callback, receipt };
