'use strict';
/**
 * Free downloadable checklists and guides ("lead magnets").
 * Files live in PRIVATE storage and are only served through a token link (gated resources) or the
 * resource's own download route (open resources), never from /uploads. A gated request records the
 * visitor as a lead: customer, optional CRM enquiry, optional blog subscription (double opt-in rules apply).
 */
const fs = require('fs');
const config = require('../config');
const m = require('../models');
const mail = require('./mailService');
const settings = require('./settingsService');
const mediaService = require('./mediaService');
const { randomToken, sha256 } = require('../utils/helpers');
const { ValidationError, NotFoundError, AppError } = require('../utils/errors');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_RE = /^[+()\d\s-]{6,25}$/;
const clean = (v, n = 191) => String(v === undefined || v === null ? '' : v).replace(/[<>]/g, '').trim().slice(0, n);

const include = [{ model: m.Media, as: 'file' }, { model: m.Media, as: 'image' }, { model: m.Destination, as: 'destination', attributes: ['id', 'name', 'slug', 'country_code'] }];

async function published() {
  return m.Resource.findAll({ where: { status: 'published' }, include, order: [['is_featured', 'DESC'], ['sort_order', 'ASC'], ['title', 'ASC']] });
}

async function bySlug(slug) {
  const r = await m.Resource.findOne({ where: { slug: String(slug || '').slice(0, 191), status: 'published' }, include });
  if (!r) throw new NotFoundError();
  return r;
}

/** Visitor asks for a gated download. Returns { download, url }. */
async function request(resource, input, req) {
  const errors = {};
  const name = clean(input.name, 150);
  const email = clean(input.email).toLowerCase();
  const phone = clean(input.phone, 40);
  if (name.length < 2) errors.name = 'Please enter your name.';
  if (!EMAIL_RE.test(email)) errors.email = 'Please enter a valid email address.';
  if (phone && !PHONE_RE.test(phone)) errors.phone = 'Please enter a valid phone or WhatsApp number.';
  if (Object.keys(errors).length) throw new ValidationError('Please correct the highlighted fields.', errors);
  if (!resource.file) throw new AppError('This download is not available yet. Please contact us.', 409);

  const s = await settings.all();
  const days = Math.min(Math.max(parseInt(s['resources.link_days'], 10) || 7, 1), 90);
  const [customer] = await m.Customer.findOrCreate({ where: { email }, defaults: { email, name, phone: phone || null } });
  if ((!customer.name && name) || (!customer.phone && phone)) await customer.update({ name: customer.name || name, phone: customer.phone || phone || null });

  let enquiry = null;
  if (s['resources.create_enquiry'] !== false) {
    // One lead per person per guide: repeat requests reuse the enquiry instead of filling the CRM.
    const prior = await m.ResourceDownload.findOne({ where: { resource_id: resource.id, email }, order: [['id', 'DESC']] });
    enquiry = prior && prior.enquiry_id ? await m.Enquiry.findByPk(prior.enquiry_id) : null;
    if (!enquiry) {
      enquiry = await m.Enquiry.create({
        reference: require('./formService').nextReference(), customer_id: customer.id, type: 'Free download', subject: `Downloaded: ${resource.title}`.slice(0, 255),
        destination: resource.destination ? resource.destination.name : null, status: 'new', source: 'Free download', message: phone ? `WhatsApp/phone: ${phone}` : null,
      });
      await mail.notifyStaff('enquiry', `New download lead: ${name} (${resource.title})`, `/admin/enquiries/${enquiry.id}`);
    }
  }
  const download = await m.ResourceDownload.create({
    resource_id: resource.id, customer_id: customer.id, enquiry_id: enquiry ? enquiry.id : null, name, email, phone: phone || null,
    token: randomToken(24), newsletter: !!input.newsletter, expires_at: new Date(Date.now() + days * 86400000),
    ip_hash: sha256(`${req.ip}|${config.sessionSecret}`),
  });
  if (input.newsletter) {
    await require('./newsletterService').subscribe({ email, name, source: `Download: ${resource.title}`, ip: req.ip }).catch((e) => console.error('[resources] subscribe', e.message));
  }
  const url = `${config.appUrl}/resources/download/${download.token}`;
  await mail.sendTemplate('resource.download', email, { name, title: resource.title, days, download_url: url }).catch((e) => console.error('[resources] email', e.message));
  return { download, url: `/resources/download/${download.token}` };
}

/** Resolves a token link to the file to stream. */
async function fileForToken(token) {
  if (!/^[a-f0-9]{48}$/.test(String(token))) throw new NotFoundError();
  const d = await m.ResourceDownload.findOne({ where: { token }, include: [{ model: m.Resource, as: 'resource', include: [{ model: m.Media, as: 'file' }] }] });
  if (!d || !d.resource || d.resource.status !== 'published') throw new NotFoundError();
  if (d.expires_at && new Date(d.expires_at) < new Date()) return { expired: true, resource: d.resource };
  await d.update({ downloads: d.downloads + 1, last_downloaded_at: new Date() });
  await d.resource.increment('download_count');
  return { resource: d.resource, media: d.resource.file };
}

function send(res, resource, media) {
  if (!media) throw new NotFoundError();
  const file = mediaService.absolutePath(media);
  if (!fs.existsSync(file)) throw new NotFoundError();
  const ext = (media.original_name || '').split('.').pop().toLowerCase().replace(/[^a-z0-9]/g, '') || 'pdf';
  res.set('X-Robots-Tag', 'noindex');
  res.set('Cache-Control', 'private, no-store');
  return res.download(file, `${resource.slug}.${ext}`);
}

module.exports = { published, bySlug, request, fileForToken, send, include };
