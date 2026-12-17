'use strict';
const models = require('../../models');
const RESOURCES = require('../../admin/resources');
const audit = require('../../services/auditService');
const mediaService = require('../../services/mediaService');
const { plain, sanitizeRich } = require('../../utils/sanitize');
const { uniqueSlug, paginate, safeUrl } = require('../../utils/helpers');
const { NotFoundError, ForbiddenError, ValidationError } = require('../../utils/errors');

const { Op } = models;
const SEO_FIELDS = ['seo_title', 'seo_description', 'canonical_url', 'og_title', 'og_description', 'og_image_id', 'robots'];

function resource(req) {
  const r = RESOURCES[req.params.resource];
  if (!r) throw new NotFoundError();
  if (!req.user.can(r.permission)) throw new ForbiddenError();
  return { key: req.params.resource, ...r, Model: models[r.model] };
}

async function relationOptions(r) {
  const out = {};
  for (const f of r.fields) {
    if (f.type === 'relation' || f.type === 'multirelation') {
      const rows = await models[f.model].findAll({ attributes: ['id', f.labelField], order: [[f.labelField, 'ASC']] });
      out[f.name] = rows.map((x) => [x.id, x[f.labelField]]);
    }
  }
  return out;
}

async function list(req, res) {
  const r = resource(req);
  const where = {};
  const q = plain(req.query.q || '').slice(0, 100);
  if (q) where[Op.or] = r.search.map((f) => ({ [f]: { [Op.like]: `%${q}%` } }));
  for (const [field, opts] of r.filters || []) {
    if (req.query[field] && opts.some((o) => o[0] === req.query[field])) where[field] = req.query[field];
  }
  const total = await r.Model.count({ where });
  const pg = paginate(req.query.page, 25, total);
  const rows = await r.Model.findAll({ where, order: r.order, limit: pg.perPage, offset: pg.offset });
  const rel = {};
  for (const [col] of r.columns) {
    const f = r.fields.find((x) => x.name === col);
    if (f && f.type === 'relation') {
      const ids = [...new Set(rows.map((x) => x[col]).filter(Boolean))];
      const found = ids.length ? await models[f.model].findAll({ where: { id: ids } }) : [];
      rel[col] = Object.fromEntries(found.map((x) => [x.id, x[f.labelField]]));
    }
  }
  res.render('admin/resource-list', { title: r.label, r, rows, pg, q, rel, query: req.query });
}

async function loadMediaFor(r, record) {
  const ids = [];
  for (const f of r.fields) if (['image', 'privatefile'].includes(f.type) && record && record[f.name]) ids.push(record[f.name]);
  if (record && record.og_image_id) ids.push(record.og_image_id);
  const map = await mediaService.byIds(ids);
  return Object.fromEntries(Object.entries(map).map(([id, m]) => [id, { id: m.id, url: mediaService.url(m, 'thumb'), name: m.original_name }]));
}

async function form(req, res) {
  const r = resource(req);
  let record = null;
  if (req.params.id) {
    const include = r.fields.filter((f) => f.type === 'multirelation').map((f) => ({ model: models[f.model], as: f.assoc }));
    record = await r.Model.findByPk(req.params.id, { include });
    if (!record) throw new NotFoundError();
  } else if (r.noCreate) throw new NotFoundError();
  const values = record ? record.get({ plain: true }) : {};
  if (record) for (const f of r.fields.filter((x) => x.type === 'multirelation')) values[f.name] = (record[f.assoc] || []).map((x) => x.id);
  Object.assign(values, res.locals.old || {});
  res.render('admin/resource-form', { title: record ? `Edit ${r.singular}` : `New ${r.singular}`, r, record, values, options: await relationOptions(r), mediaMap: await loadMediaFor(r, values), useEditor: true });
}

/** Convert the posted form into model attributes using the field definitions. */
async function parse(r, body, record) {
  const data = {}; const errors = {}; const relations = {};
  for (const f of r.fields) {
    if (f.type === 'seo') {
      for (const k of SEO_FIELDS) {
        if (body[k] === undefined) continue;
        if (k === 'og_image_id') data[k] = parseInt(body[k], 10) || null;
        else if (k === 'robots') data[k] = ['index,follow', 'noindex,follow', 'index,nofollow', 'noindex,nofollow'].includes(body[k]) ? body[k] : 'index,follow';
        else data[k] = plain(body[k]) || null;
      }
      continue;
    }
    if (['readonly', 'placeholders'].includes(f.type)) continue;
    const raw = body[f.name];
    let v;
    switch (f.type) {
      case 'richtext': v = sanitizeRich(raw); break;
      case 'url': v = raw ? safeUrl(plain(raw), '') || null : null; break;
      case 'number': v = raw === '' || raw === undefined ? (f.default !== undefined ? f.default : null) : parseInt(raw, 10); if (Number.isNaN(v)) { errors[f.name] = 'Must be a number.'; v = null; } break;
      case 'money': v = raw === '' || raw === undefined ? null : Number(String(raw).replace(/,/g, '')); if (v !== null && (!Number.isFinite(v) || v < 0)) { errors[f.name] = 'Enter a valid amount.'; v = null; } break;
      case 'toggle': v = raw === 'on' || raw === '1' || raw === 'true' || raw === true; break;
      case 'select': { const allowed = f.options.map((o) => String(o[0])); v = allowed.includes(String(raw)) ? String(raw) : (record ? record[f.name] : (f.default !== undefined ? f.default : allowed[0])); if (f.name === 'rating') v = parseInt(v, 10); break; }
      case 'image': case 'relation': v = parseInt(raw, 10) || null; break;
      case 'privatefile': { v = parseInt(raw, 10) || null; if (v && !(await models.Media.findOne({ where: { id: v, visibility: 'private' } }))) { errors[f.name] = 'Upload the file again.'; v = null; } break; }
      case 'multirelation': relations[f.assoc] = (Array.isArray(raw) ? raw : (raw ? [raw] : [])).map((x) => parseInt(x, 10)).filter(Boolean); continue;
      case 'lines': v = String(raw || '').split('\n').map((x) => plain(x)).filter(Boolean).slice(0, 100); break;
      case 'faqs': {
        let arr = [];
        try { arr = JSON.parse(raw || '[]'); } catch { arr = []; }
        v = (Array.isArray(arr) ? arr : []).map((x) => ({ question: plain(x.question), answer: sanitizeRich(x.answer) })).filter((x) => x.question).slice(0, 50);
        break;
      }
      case 'slug': continue; // handled below
      case 'email': v = plain(raw) || null; if (v && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) errors[f.name] = 'Invalid email.'; break;
      default: v = plain(raw); if (v === '') v = null;
    }
    if (f.required && (v === null || v === '' || v === undefined)) errors[f.name] = `${f.label} is required.`;
    data[f.name] = v;
  }
  if (r.slugFrom) {
    const base = plain(body.slug) || data[r.slugFrom] || (record && record[r.slugFrom]) || 'item';
    data.slug = await uniqueSlug(r.Model, base, record ? record.id : null);
  }
  if (r.validate) r.validate(data, errors);
  if (Object.keys(errors).length) throw new ValidationError('Please correct the highlighted fields.', errors);
  return { data, relations };
}

async function save(req, res) {
  const r = resource(req);
  let record = req.params.id ? await r.Model.findByPk(req.params.id) : null;
  if (req.params.id && !record) throw new NotFoundError();
  if (!record && r.noCreate) throw new NotFoundError();
  const { data, relations } = await parse(r, req.body, record);
  await models.sequelize.transaction(async (t) => {
    if (record) await record.update(data, { transaction: t });
    else record = await r.Model.create(data, { transaction: t });
    for (const [assoc, ids] of Object.entries(relations)) {
      const accessor = `set${assoc.charAt(0).toUpperCase()}${assoc.slice(1)}`;
      await record[accessor](ids, { transaction: t });
    }
  });
  await audit.log(req, req.params.id ? 'update' : 'create', r.model, record.id, `${req.params.id ? 'Updated' : 'Created'} ${r.singular.toLowerCase()} "${record[r.titleField]}"`);
  req.flash('success', `${r.singular} saved.`);
  res.redirect(req.body._continue ? `/admin/r/${r.key}/${record.id}/edit` : `/admin/r/${r.key}`);
}

async function duplicate(req, res) {
  const r = resource(req);
  if (r.noCreate) throw new NotFoundError();
  const record = await r.Model.findByPk(req.params.id);
  if (!record) throw new NotFoundError();
  const data = record.get({ plain: true });
  delete data.id; delete data.created_at; delete data.updated_at; delete data.deleted_at;
  data[r.titleField] = `${data[r.titleField]} (Copy)`;
  if (r.slugFrom) data.slug = await uniqueSlug(r.Model, `${record.slug}-copy`);
  if (data.status) data.status = 'draft';
  const copy = await r.Model.create(data);
  await audit.log(req, 'duplicate', r.model, copy.id, `Duplicated ${r.singular.toLowerCase()} "${record[r.titleField]}"`);
  req.flash('success', `${r.singular} duplicated as a draft.`);
  res.redirect(`/admin/r/${r.key}/${copy.id}/edit`);
}

async function destroy(req, res) {
  const r = resource(req);
  if (r.noDelete) throw new ForbiddenError('This item cannot be deleted.');
  const record = await r.Model.findByPk(req.params.id);
  if (!record) throw new NotFoundError();
  await record.destroy();
  await audit.log(req, 'delete', r.model, record.id, `Deleted ${r.singular.toLowerCase()} "${record[r.titleField]}"`);
  req.flash('success', `${r.singular} deleted.`);
  res.redirect(`/admin/r/${r.key}`);
}

/** POST /admin/r/:resource/upload-file: stores a document in PRIVATE storage for a `privatefile` field. */
async function uploadPrivate(req, res) {
  const r = resource(req);
  if (!r.fields.some((f) => f.type === 'privatefile')) throw new NotFoundError();
  if (!req.file) return res.status(422).json({ ok: false, error: 'No file received.' });
  try {
    const m = await mediaService.store(req.file, { userId: req.user.id, visibility: 'private', allowedKinds: ['document'] });
    await audit.log(req, 'upload', 'Media', m.id, `Uploaded private file ${m.original_name} for ${r.label}`);
    return res.json({ ok: true, id: m.id, name: m.original_name, size: m.size });
  } catch (e) {
    return res.status(422).json({ ok: false, error: e.message || 'This file type is not allowed.' });
  }
}

module.exports = { list, form, save, duplicate, destroy, uploadPrivate };
