'use strict';
const fs = require('fs');
const models = require('../../models');
const mediaService = require('../../services/mediaService');
const audit = require('../../services/auditService');
const { plain } = require('../../utils/sanitize');
const { paginate } = require('../../utils/helpers');
const { NotFoundError, ForbiddenError } = require('../../utils/errors');

const { Media, Op } = models;
const sizeLabel = (b) => (b > 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
const toJson = (m) => ({ id: m.id, name: m.original_name, title: m.title, alt: m.alt_text, kind: m.kind, mime: m.mime_type, url: mediaService.url(m), thumb: mediaService.url(m, m.kind === 'image' ? 'thumb' : null), size: m.size, sizeLabel: sizeLabel(m.size), width: m.width, height: m.height, created_at: m.created_at });

function filters(req) {
  const where = { visibility: 'public' };
  const q = plain(req.query.q || '').slice(0, 100);
  if (q) where[Op.or] = [{ original_name: { [Op.like]: `%${q}%` } }, { title: { [Op.like]: `%${q}%` } }, { alt_text: { [Op.like]: `%${q}%` } }];
  if (['image', 'video', 'document'].includes(req.query.kind)) where.kind = req.query.kind;
  return { where, q };
}

async function index(req, res) {
  const { where, q } = filters(req);
  const total = await Media.count({ where });
  const pg = paginate(req.query.page, 48, total);
  const items = await Media.findAll({ where, order: [['created_at', 'DESC']], limit: pg.perPage, offset: pg.offset, include: [{ model: models.User, as: 'uploader', attributes: ['name'] }] });
  res.render('admin/media', { title: 'Media Library', items: items.map((m) => ({ ...toJson(m), description: m.description, uploader: m.uploader ? m.uploader.name : null })), pg, q, query: req.query, accept: mediaService.ACCEPT, sharp: mediaService.hasSharp() });
}

async function api(req, res) {
  const { where } = filters(req);
  const total = await Media.count({ where });
  const pg = paginate(req.query.page, 36, total);
  const items = await Media.findAll({ where, order: [['created_at', 'DESC']], limit: pg.perPage, offset: pg.offset });
  res.json({ ok: true, items: items.map(toJson), total, hasMore: pg.hasNext });
}

async function upload(req, res) {
  if (!req.file) return res.status(422).json({ ok: false, error: 'No file received.' });
  const m = await mediaService.store(req.file, { userId: req.user.id });
  await audit.log(req, 'upload', 'Media', m.id, `Uploaded ${m.original_name}`);
  res.json({ ok: true, media: toJson(m) });
}

async function update(req, res) {
  const m = await Media.findOne({ where: { id: req.params.id, visibility: 'public' } });
  if (!m) throw new NotFoundError();
  await m.update({ title: plain(req.body.title).slice(0, 255) || m.title, alt_text: plain(req.body.alt_text).slice(0, 255) || null, description: plain(req.body.description) || null });
  if (req.accepts(['html', 'json']) === 'json') return res.json({ ok: true, media: toJson(m) });
  req.flash('success', 'File details updated.');
  return res.redirect(req.get('referer') || '/admin/media');
}

async function destroy(req, res) {
  const m = await Media.findOne({ where: { id: req.params.id, visibility: 'public' } });
  if (!m) throw new NotFoundError();
  await mediaService.remove(m);
  await audit.log(req, 'delete', 'Media', m.id, `Deleted ${m.original_name}`);
  req.flash('success', `"${m.original_name}" deleted. Pages that used it will no longer show it.`);
  res.redirect('/admin/media');
}

/** Private customer documents: only staff who can view enquiries may download; never public. */
async function download(req, res) {
  const m = await Media.findByPk(req.params.id);
  if (!m) throw new NotFoundError();
  if (m.visibility === 'private' && !req.user.can('enquiries.view')) throw new ForbiddenError();
  const file = mediaService.absolutePath(m);
  if (!fs.existsSync(file)) throw new NotFoundError('File missing on disk');
  await audit.log(req, 'download', 'Media', m.id, `Downloaded ${m.original_name}`);
  res.set('Cache-Control', 'private, no-store');
  res.set('X-Content-Type-Options', 'nosniff');
  res.download(file, m.original_name);
}

module.exports = { index, api, upload, update, destroy, download };
