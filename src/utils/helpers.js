'use strict';
const crypto = require('crypto');
const slugifyLib = require('slugify');

const slugify = (s) => slugifyLib(String(s || ''), { lower: true, strict: true, trim: true }).slice(0, 180) || 'item';

async function uniqueSlug(Model, base, excludeId = null, field = 'slug') {
  const root = slugify(base);
  let candidate = root;
  for (let i = 2; i < 500; i += 1) {
    const where = { [field]: candidate };
    const found = await Model.findOne({ where, paranoid: false });
    if (!found || (excludeId && Number(found.id) === Number(excludeId))) return candidate;
    candidate = `${root}-${i}`;
  }
  return `${root}-${Date.now()}`;
}

const escapeHtml = (s) => String(s === undefined || s === null ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const stripTags = (s) => String(s || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

const truncate = (s, n = 160) => { const t = stripTags(s); return t.length > n ? `${t.slice(0, n - 1).trim()}…` : t; };

const readingTime = (html) => Math.max(1, Math.round(stripTags(html).split(' ').filter(Boolean).length / 200));

const randomToken = (bytes = 32) => crypto.randomBytes(bytes).toString('hex');
const sha256 = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');

const toBool = (v) => v === true || v === 1 || ['1', 'true', 'on', 'yes'].includes(String(v).toLowerCase());
const toInt = (v, d = null) => { const n = parseInt(v, 10); return Number.isFinite(n) ? n : d; };
const nullIfEmpty = (v) => (v === undefined || v === null || String(v).trim() === '' ? null : v);

function formatMoney(amount, currency = 'NGN') {
  const n = Number(amount || 0);
  try { return new Intl.NumberFormat('en-NG', { style: 'currency', currency, maximumFractionDigits: n % 1 ? 2 : 0 }).format(n); } catch { return `${currency} ${n.toFixed(2)}`; }
}

function formatDate(d, opts = { day: 'numeric', month: 'short', year: 'numeric' }) {
  if (!d) return '';
  return new Date(d).toLocaleDateString('en-GB', opts);
}
function formatDateTime(d) {
  if (!d) return '';
  return new Date(d).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}
function timeAgo(d) {
  if (!d) return '';
  const s = Math.floor((Date.now() - new Date(d).getTime()) / 1000);
  if (s < 60) return 'just now';
  const units = [[31536000, 'year'], [2592000, 'month'], [86400, 'day'], [3600, 'hour'], [60, 'minute']];
  for (const [secs, name] of units) { const v = Math.floor(s / secs); if (v >= 1) return `${v} ${name}${v > 1 ? 's' : ''} ago`; }
  return 'just now';
}

function paginate(page, perPage, total) {
  const pages = Math.max(1, Math.ceil(total / perPage));
  const current = Math.min(Math.max(1, toInt(page, 1)), pages);
  return { current, pages, total, perPage, offset: (current - 1) * perPage, hasPrev: current > 1, hasNext: current < pages };
}

/** Accept only safe link targets: relative paths, http(s), mailto, tel, #anchors. */
function safeUrl(u, fallback = '#') {
  const s = String(u || '').trim();
  if (!s) return fallback;
  if (/^(https?:|mailto:|tel:|\/|#|\?)/i.test(s)) return s;
  if (/^[a-z0-9-]+(\/|$)/i.test(s) && !/^javascript:/i.test(s) && !s.includes(':')) return `/${s}`;
  return fallback;
}

function csv(rows, columns) {
  const esc = (v) => {
    let s = v === null || v === undefined ? '' : (v instanceof Date ? v.toISOString() : String(v));
    if (/^[=+\-@]/.test(s)) s = `'${s}`; // CSV/formula injection guard
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const head = columns.map((c) => esc(c.label)).join(',');
  const body = rows.map((r) => columns.map((c) => esc(typeof c.value === 'function' ? c.value(r) : r[c.key])).join(',')).join('\n');
  return `﻿${head}\n${body}\n`;
}

const STATUS_LABELS = {
  new: 'New', contacted: 'Contacted', in_progress: 'In Progress', awaiting_documents: 'Awaiting Documents',
  awaiting_payment: 'Awaiting Payment', completed: 'Completed', cancelled: 'Cancelled',
};

module.exports = {
  slugify, uniqueSlug, escapeHtml, stripTags, truncate, readingTime, randomToken, sha256, toBool, toInt, nullIfEmpty,
  formatMoney, formatDate, formatDateTime, timeAgo, paginate, safeUrl, csv, STATUS_LABELS,
};
