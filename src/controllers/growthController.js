'use strict';
/** Public pages for consultation booking (/book) and free downloads (/resources). */
const config = require('../config');
const models = require('../models');
const siteService = require('../services/siteService');
const booking = require('../services/bookingService');
const resources = require('../services/resourceService');
const { AppError, NotFoundError } = require('../utils/errors');

const noindex = { robots: 'noindex,nofollow' };
const wantsJson = (req) => (req.get('accept') || '').includes('application/json') || req.xhr;

/* ---------------- Consultation booking ---------------- */

async function bookPage(req, res, { errors = {}, values = {}, error = null, status = 200 } = {}) {
  const c = await siteService.publicContext();
  const o = await booking.options();
  if (!o.enabled) {
    // Website booking is off: send visitors to the external booking link if there is one.
    if (o.externalUrl) return res.redirect(302, o.externalUrl);
    return res.status(503).render('public/message', { ...c, seo: { title: 'Booking unavailable', ...noindex }, heading: 'Online booking is not available right now', message: 'Please contact us and we will arrange a time with you.', ctaLabel: 'Contact us', ctaUrl: '/contact' });
  }
  const days = await booking.availability(o);
  const services = await models.Service.findAll({ where: { status: 'published' }, attributes: ['id', 'title'], order: [['sort_order', 'ASC'], ['title', 'ASC']] });
  const pre = { service_id: req.query.service || '', ...values };
  const crumbs = [{ label: 'Home', url: '/' }, { label: o.title || 'Book a consultation', url: '/book' }];
  res.status(status).render('public/book', {
    ...c, o, days, services, errors, error, values: pre, crumbs, waTopic: 'booking a consultation',
    seo: { title: `${o.title}${c.s['seo.title_suffix'] || ''}`, description: o.intro, canonical: `${config.appUrl}/book`, robots: 'index,follow' },
  });
}

async function bookShow(req, res) { return bookPage(req, res); }

async function bookSubmit(req, res) {
  const b = req.body || {};
  if (b._hp) return res.redirect(303, '/book');
  try {
    const { appointment, payUrl } = await booking.book({ ...b, ip: req.ip });
    return res.redirect(303, payUrl || `/book/manage/${appointment.manage_token}?booked=1`);
  } catch (e) {
    if (!(e instanceof AppError)) throw e;
    return bookPage(req, res, { errors: e.details || {}, values: b, error: e.message, status: e.status || 422 });
  }
}

async function manage(req, res) {
  const a = await booking.byToken(req.params.token);
  const c = await siteService.publicContext();
  const o = await booking.options();
  const payUrl = a.status === 'pending_payment' && a.paymentRequest && a.paymentRequest.status === 'open' ? `/pay/r/${a.paymentRequest.token}` : null;
  res.render('public/book-manage', {
    ...c, a, o, payUrl, when: booking.whenLabel(a, o.tz), booked: req.query.booked === '1', cancelled: req.query.cancelled === '1',
    canCancel: ['confirmed', 'pending_payment'].includes(a.status) && new Date(a.starts_at) > new Date(),
    crumbs: [{ label: 'Home', url: '/' }, { label: 'Your consultation', url: req.originalUrl }], seo: { title: 'Your consultation', ...noindex },
  });
}

async function manageCancel(req, res) {
  const a = await booking.byToken(req.params.token);
  if (new Date(a.starts_at) > new Date()) await booking.cancel(a, { reason: String((req.body && req.body.reason) || '').slice(0, 255), by: 'client' });
  res.redirect(303, `/book/manage/${a.manage_token}?cancelled=1`);
}

async function calendar(req, res) {
  const a = await booking.byToken(req.params.token);
  const o = await booking.options();
  res.set('Content-Type', 'text/calendar; charset=utf-8');
  res.set('Content-Disposition', `attachment; filename="consultation-${a.reference}.ics"`);
  res.set('X-Robots-Tag', 'noindex');
  res.send(booking.ics(a, o.tz));
}

/* ---------------- Free downloads ---------------- */

async function resourcesIndex(req, res) {
  const c = await siteService.publicContext();
  const items = await resources.published();
  res.render('public/resources', {
    ...c, items, crumbs: [{ label: 'Home', url: '/' }, { label: c.s['resources.page_title'], url: '/resources' }],
    seo: { title: `${c.s['resources.page_title']}${c.s['seo.title_suffix'] || ''}`, description: c.s['resources.page_intro'], canonical: `${config.appUrl}/resources`, robots: 'index,follow' },
  });
}

async function resourceShow(req, res) {
  const r = await resources.bySlug(req.params.slug);
  const c = await siteService.publicContext();
  res.render('public/resource', {
    ...c, r, waTopic: r.title,
    crumbs: [{ label: 'Home', url: '/' }, { label: c.s['resources.page_title'], url: '/resources' }, { label: r.title, url: `/resources/${r.slug}` }],
    seo: { title: `${r.title}${c.s['seo.title_suffix'] || ''}`, description: r.summary, canonical: `${config.appUrl}/resources/${r.slug}`, robots: 'index,follow', image: r.image ? require('../services/mediaService').url(r.image, 'large') : null },
  });
}

async function resourceRequest(req, res) {
  const b = req.body || {};
  if (b._hp) return wantsJson(req) ? res.json({ ok: true, message: 'Thank you!' }) : res.redirect(303, '/resources');
  const r = await resources.bySlug(req.params.slug);
  if (!r.is_gated) return res.redirect(303, `/resources/${r.slug}/file`);
  const { url } = await resources.request(r, { name: b.name, email: b.email, phone: b.phone, newsletter: b.newsletter === '1' || b.newsletter === 'on' }, req);
  const message = `Thank you! We have emailed the download link to ${String(b.email).trim().toLowerCase()}.`;
  if (wantsJson(req)) return res.json({ ok: true, message, downloadUrl: url });
  req.flash('success', message);
  return res.redirect(303, url);
}

async function resourceFile(req, res) {
  const r = await resources.bySlug(req.params.slug);
  if (r.is_gated) return res.redirect(302, `/resources/${r.slug}`);
  if (!r.file) throw new NotFoundError();
  await r.increment('download_count');
  return resources.send(res, r, r.file);
}

async function resourceDownload(req, res) {
  const out = await resources.fileForToken(req.params.token);
  if (out.expired) {
    const c = await siteService.publicContext();
    return res.status(410).render('public/message', { ...c, seo: { title: 'Download link expired', ...noindex }, heading: 'This download link has expired', message: 'Request the download again and we will email you a fresh link.', ctaLabel: 'Get a new link', ctaUrl: `/resources/${out.resource.slug}` });
  }
  return resources.send(res, out.resource, out.media);
}

module.exports = { bookShow, bookSubmit, manage, manageCancel, calendar, resourcesIndex, resourceShow, resourceRequest, resourceFile, resourceDownload };
