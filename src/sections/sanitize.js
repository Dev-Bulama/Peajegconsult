'use strict';
const { SECTION_TYPES, STYLE_FIELDS } = require('./registry');
const { sanitizeRich, plain } = require('../utils/sanitize');
const { safeUrl } = require('../utils/helpers');
const { ForbiddenError, AppError } = require('../utils/errors');

function cleanValue(field, value) {
  switch (field.type) {
    case 'richtext': return sanitizeRich(value);
    case 'textarea': return field.code ? String(value || '') : plain(value);
    case 'text': return plain(value).slice(0, 500);
    case 'icon': return plain(value).replace(/[^a-z0-9 -]/gi, '').slice(0, 80);
    case 'url': return value ? safeUrl(plain(value), '') : '';
    case 'image': { const n = parseInt(value, 10); return Number.isInteger(n) && n > 0 ? n : null; }
    case 'number': {
      let n = Number(value);
      if (!Number.isFinite(n)) n = field.default !== undefined ? field.default : 0;
      if (field.min !== undefined) n = Math.max(field.min, n);
      if (field.max !== undefined) n = Math.min(field.max, n);
      return n;
    }
    case 'toggle': return value === true || value === 'true' || value === 1 || value === '1' || value === 'on';
    case 'color': return /^#[0-9a-f]{3,8}$/i.test(String(value || '')) ? value : '';
    case 'select': {
      if (field.source) return plain(value).slice(0, 191);
      const allowed = field.options.map((o) => String(o[0]));
      return allowed.includes(String(value)) ? String(value) : (field.default !== undefined ? field.default : allowed[0]);
    }
    case 'list': {
      const arr = Array.isArray(value) ? value : [];
      const max = field.max || 100;
      return arr.slice(0, max).map((item) => cleanObject(field.fields, item || {}));
    }
    default: return plain(value);
  }
}

function cleanObject(fields, input) {
  const out = {};
  for (const field of fields) {
    const v = input[field.key];
    if (v === undefined && field.type !== 'toggle') { if (field.default !== undefined) out[field.key] = field.default; else if (field.type === 'list') out[field.key] = []; continue; }
    out[field.key] = cleanValue(field, v);
  }
  return out;
}

/** Validate and sanitise one builder section. `can` checks the current user's permissions. */
function sanitizeSection(section, can) {
  const def = SECTION_TYPES[section.type];
  if (!def) throw new AppError(`Unknown section type "${section.type}".`, 422);
  if (def.permission && !can(def.permission)) throw new ForbiddenError(`You are not allowed to use the "${def.name}" section.`);
  return {
    type: section.type,
    label: plain(section.label || '').slice(0, 150) || null,
    is_hidden: !!section.is_hidden,
    data: cleanObject(def.fields, section.data || {}),
    settings: cleanObject(STYLE_FIELDS, section.settings || {}),
  };
}

/** Collect every media id referenced by image fields (for batch loading at render time). */
function collectMediaIds(type, data, settings) {
  const ids = [];
  const walk = (fields, obj) => {
    for (const f of fields) {
      const v = obj ? obj[f.key] : null;
      if (f.type === 'image' && v) ids.push(Number(v));
      if (f.type === 'list' && Array.isArray(v)) v.forEach((it) => walk(f.fields, it));
    }
  };
  const def = SECTION_TYPES[type];
  if (def) walk(def.fields, data || {});
  walk(STYLE_FIELDS, settings || {});
  return ids;
}

module.exports = { sanitizeSection, collectMediaIds, cleanObject };
