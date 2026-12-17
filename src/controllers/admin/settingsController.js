'use strict';
const models = require('../../models');
const settings = require('../../services/settingsService');
const site = require('../../services/siteService');
const audit = require('../../services/auditService');
const mail = require('../../services/mailService');
const mediaService = require('../../services/mediaService');
const config = require('../../config');
const { SETTINGS_TABS, APPEARANCE_TABS, WEEKDAYS } = require('../../admin/settingsForms');
const { plain } = require('../../utils/sanitize');
const { safeUrl, toBool } = require('../../utils/helpers');
const { ForbiddenError, NotFoundError, ValidationError } = require('../../utils/errors');

const { Menu, MenuItem, ScriptIntegration, Page, Service, sequelize } = models;

function parseField(f, raw) {
  switch (f.type) {
    case 'toggle': return toBool(raw);
    case 'image': return parseInt(raw, 10) || null;
    case 'number': return Number.isFinite(Number(raw)) ? Number(raw) : null;
    case 'lines': return String(raw || '').split(/\r?\n/).map((s) => plain(s)).filter(Boolean);
    case 'url': { const v = plain(raw); return v ? safeUrl(v, '') : ''; }
    case 'email': { const v = plain(raw).toLowerCase(); if (v && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) throw new ValidationError('Please enter a valid email address.', { [f.name]: 'Invalid email' }); return v; }
    case 'color': { const v = String(raw || '').trim(); if (!/^#[0-9a-fA-F]{6}$/.test(v)) throw new ValidationError('Colours must be hex values like #1A6FB5.', { [f.name]: 'Invalid colour' }); return v; }
    case 'select': { const v = String(raw); return f.options.some((o) => String(o[0]) === v) ? v : f.options[0][0]; }
    case 'hours': {
      const h = raw || {};
      const days = [].concat(h.days || []).map(Number).filter((d) => d >= 0 && d <= 6);
      const time = (t, d) => (/^\d{2}:\d{2}$/.test(t || '') ? t : d);
      return { days, start: time(h.start, '09:00'), end: time(h.end, '17:00'), timezone: plain(h.timezone) || 'Africa/Lagos' };
    }
    case 'columns': {
      let arr = []; try { arr = JSON.parse(raw || '[]'); } catch { arr = []; }
      return arr.slice(0, 4).map((c) => ({ title: plain(c.title).slice(0, 60), menu: plain(c.menu).slice(0, 60) })).filter((c) => c.menu);
    }
    default: return plain(raw);
  }
}

async function mediaMapFor(fields, values) {
  const ids = fields.filter((f) => f.type === 'image' && values[f.name]).map((f) => values[f.name]);
  const map = await mediaService.byIds(ids);
  return Object.fromEntries(Object.entries(map).map(([id, m]) => [id, { id: m.id, url: mediaService.url(m, 'thumb'), name: m.original_name }]));
}

/** Fills select options that come from the database (e.g. the consultation fee list). */
async function resolveOptions(tab) {
  if (!tab.fields.some((f) => f.optionsSource)) return tab;
  const fields = [];
  for (const f of tab.fields) {
    if (f.optionsSource === 'fees') {
      const fees = await models.PaymentItem.findAll({ where: { amount_type: 'fixed' }, order: [['sort_order', 'ASC'], ['name', 'ASC']] });
      fields.push({ ...f, options: [['', 'Free (no fee)'], ...fees.map((x) => [String(x.id), `${x.name} (${require('../../utils/helpers').formatMoney(x.amount, x.currency)})${x.is_active ? '' : ' (inactive)'}`])] });
    } else fields.push(f);
  }
  return { ...tab, fields };
}

function settingsTab(req) {
  const tabs = Object.entries(SETTINGS_TABS).filter(([, t]) => req.user.can(t.permission));
  if (!tabs.length) throw new ForbiddenError();
  const key = req.params.tab || tabs[0][0];
  const tab = SETTINGS_TABS[key];
  if (!tab) throw new NotFoundError();
  if (!req.user.can(tab.permission)) throw new ForbiddenError();
  return { key, tab, tabs };
}

async function settingsPage(req, res) {
  const { key, tabs } = settingsTab(req);
  const tab = await resolveOptions(settingsTab(req).tab);
  const values = { ...(await settings.all()), ...(res.locals.old || {}) };
  const menus = await Menu.findAll({ order: [['name', 'ASC']] });
  res.render('admin/settings', { title: `Settings · ${tab.label}`, tabs, key, tab, values, mediaMap: await mediaMapFor(tab.fields, values), options: {}, menus, base: '/admin/settings', WEEKDAYS, env: envStatus() });
}

function envStatus() {
  return {
    mailTransport: config.mail.transport, mailHost: config.mail.host || null, mailFrom: config.mail.from, mailReady: mail.isConfigured(),
    paystackReady: require('../../services/payments/paystack').isConfigured(), paystackMode: require('../../services/payments/paystack').mode(),
    bookingUrl: `${config.appUrl}/book`,
    webhookUrl: `${config.appUrl}/webhooks/paystack`, callbackUrl: `${config.appUrl}/payments/callback`,
  };
}

async function saveSettings(req, res) {
  const { key } = settingsTab(req);
  const tab = await resolveOptions(settingsTab(req).tab);
  const values = {};
  for (const f of tab.fields) values[f.name] = parseField(f, req.body[f.name]);
  await settings.setMany(values);
  site.invalidate();
  await audit.log(req, 'update', 'Settings', key, `Updated ${tab.label} settings`);
  req.flash('success', `${tab.label} settings saved.`);
  res.redirect(`/admin/settings/${key}`);
}

async function testEmail(req, res) {
  const n = await mail.sendTemplate('system.test', req.user.email, { name: req.user.name });
  req.flash(n && n.status === 'sent' ? 'success' : 'error', n && n.status === 'sent' ? `Test email sent to ${req.user.email}.` : `Test email not sent: ${(n && n.error) || 'check SMTP settings'}`);
  res.redirect('/admin/settings/email');
}

/* Appearance */
async function appearance(req, res) {
  const key = APPEARANCE_TABS[req.params.tab] ? req.params.tab : 'brand';
  const tab = APPEARANCE_TABS[key];
  const values = await settings.all();
  const menus = await Menu.findAll({ order: [['name', 'ASC']] });
  res.render('admin/settings', { title: `Appearance · ${tab.label}`, tabs: Object.entries(APPEARANCE_TABS), key, tab, values, mediaMap: await mediaMapFor(tab.fields, values), options: {}, menus, base: '/admin/appearance', WEEKDAYS, env: null });
}
async function saveAppearance(req, res) {
  const key = req.params.tab;
  const tab = APPEARANCE_TABS[key];
  if (!tab) throw new NotFoundError();
  const values = {};
  for (const f of tab.fields) values[f.name] = parseField(f, req.body[f.name]);
  await settings.setMany(values);
  site.invalidate();
  await audit.log(req, 'update', 'Appearance', key, `Updated appearance: ${tab.label}`);
  req.flash('success', 'Appearance saved. Changes are live on the website.');
  res.redirect(`/admin/appearance/${key}`);
}

/* Menus */
async function menus(req, res) {
  const all = await Menu.findAll({ order: [['id', 'ASC']] });
  const current = req.params.id ? all.find((m) => String(m.id) === req.params.id) : all[0];
  const items = current ? await MenuItem.findAll({ where: { menu_id: current.id }, order: [['sort_order', 'ASC'], ['id', 'ASC']] }) : [];
  const tree = items.filter((i) => !i.parent_id).map((i) => ({ id: i.id, label: i.label, url: i.url, target: i.target, is_hidden: i.is_hidden, css_class: i.css_class, children: items.filter((c) => c.parent_id === i.id).map((c) => ({ id: c.id, label: c.label, url: c.url, target: c.target, is_hidden: c.is_hidden, css_class: c.css_class, children: [] })) }));
  const pages = await Page.findAll({ attributes: ['title', 'slug', 'is_homepage'], order: [['title', 'ASC']] });
  const services = await Service.findAll({ attributes: ['title', 'slug'], order: [['sort_order', 'ASC']] });
  const links = [...pages.map((p) => ({ label: p.title, url: p.is_homepage ? '/' : `/${p.slug}` })), ...services.map((s) => ({ label: s.title, url: `/services/${s.slug}` })), { label: 'Blog', url: '/blog' }];
  res.render('admin/menus', { title: 'Menus', all, current, tree, links, useSortable: true });
}

async function saveMenu(req, res) {
  const menu = await Menu.findByPk(req.params.id);
  if (!menu) throw new NotFoundError();
  let tree = req.body.items;
  if (typeof tree === 'string') { try { tree = JSON.parse(tree); } catch { tree = null; } }
  if (!Array.isArray(tree)) throw new ValidationError('Invalid menu data');
  const clean = (i) => ({ label: plain(i.label).slice(0, 150) || 'Link', url: safeUrl(plain(i.url)) || '#', target: i.target === '_blank' ? '_blank' : '_self', is_hidden: !!i.is_hidden, css_class: plain(i.css_class || '').slice(0, 120) || null });
  await sequelize.transaction(async (t) => {
    await MenuItem.destroy({ where: { menu_id: menu.id }, transaction: t });
    let order = 0;
    for (const item of tree.slice(0, 50)) {
      const parent = await MenuItem.create({ ...clean(item), menu_id: menu.id, sort_order: order++ }, { transaction: t });
      for (const child of (item.children || []).slice(0, 30)) {
        await MenuItem.create({ ...clean(child), menu_id: menu.id, parent_id: parent.id, sort_order: order++ }, { transaction: t });
      }
    }
  });
  site.invalidate();
  await audit.log(req, 'update', 'Menu', menu.id, `Updated menu "${menu.name}"`);
  if (req.xhr || (req.get('Accept') || '').includes('json')) return res.json({ ok: true });
  req.flash('success', 'Menu saved.');
  res.redirect(`/admin/menus/${menu.id}`);
}

async function createMenu(req, res) {
  const name = plain(req.body.name);
  const location = plain(req.body.location).toLowerCase().replace(/[^a-z0-9_]/g, '_').slice(0, 60);
  if (!name || !location) throw new ValidationError('Name and location key are required.', { name: !name ? 'Required' : undefined, location: !location ? 'Required' : undefined });
  if (await Menu.findOne({ where: { location } })) throw new ValidationError('A menu with that location key already exists.', { location: 'Already used' });
  const m = await Menu.create({ name, location });
  await audit.log(req, 'create', 'Menu', m.id, `Created menu "${name}"`);
  res.redirect(`/admin/menus/${m.id}`);
}
async function deleteMenu(req, res) {
  const m = await Menu.findByPk(req.params.id);
  if (!m) throw new NotFoundError();
  if (['header', 'footer_quick', 'footer_services', 'footer_legal'].includes(m.location)) throw new ValidationError('Built-in menus cannot be deleted. Remove their links instead.');
  await m.destroy();
  site.invalidate();
  req.flash('success', 'Menu deleted.');
  res.redirect('/admin/menus');
}

/* Scripts & chat widgets: limited to roles with scripts.manage (Super Administrator and Administrator by default). */
const CHAT_PROVIDERS = [['tawk', 'Tawk.to'], ['tidio', 'Tidio'], ['crisp', 'Crisp'], ['zoho_salesiq', 'Zoho SalesIQ'], ['livechat', 'LiveChat'], ['smartsupp', 'Smartsupp'], ['jivochat', 'JivoChat'], ['whatsapp_widget', 'WhatsApp chat widget'], ['chat_widget', 'Other chat widget / chatbot']];
const PROVIDERS = [
  ...CHAT_PROVIDERS,
  ['google_analytics', 'Google Analytics'], ['google_tag_manager', 'Google Tag Manager'], ['meta_pixel', 'Meta Pixel'], ['tiktok_pixel', 'TikTok Pixel'],
  ['search_console', 'Search Console verification'], ['custom', 'Custom code'],
];
const isChat = (provider) => CHAT_PROVIDERS.some((p) => p[0] === provider);
async function scripts(req, res) {
  const rows = await ScriptIntegration.findAll({ order: [['placement', 'ASC'], ['sort_order', 'ASC']], include: [{ model: models.User, as: 'creator', attributes: ['name'] }] });
  const edit = req.params.id ? rows.find((r) => String(r.id) === req.params.id) : null;
  const enabledChats = rows.filter((r) => r.is_enabled && isChat(r.provider));
  const preset = !edit && req.query.provider && PROVIDERS.some((p) => p[0] === req.query.provider) ? req.query.provider : null;
  const old = res.locals.old && Object.keys(res.locals.old).length ? res.locals.old : null;
  const values = old || (edit ? edit.toJSON() : (preset ? { provider: preset, placement: 'body_end', name: `${PROVIDERS.find((p) => p[0] === preset)[1]}${isChat(preset) ? ' chat' : ''}` } : {}));
  res.render('admin/scripts', { title: 'Scripts & chat widgets', rows, edit, PROVIDERS, CHAT_PROVIDERS, isChat, enabledChats, values });
}
async function saveScript(req, res) {
  const data = {
    name: plain(req.body.name).slice(0, 150),
    provider: PROVIDERS.some((p) => p[0] === req.body.provider) ? req.body.provider : 'custom',
    placement: ['head', 'body_start', 'body_end'].includes(req.body.placement) ? req.body.placement : 'body_end',
    code: String(req.body.code || '').slice(0, 20000),
    is_enabled: toBool(req.body.is_enabled),
    sort_order: parseInt(req.body.sort_order, 10) || 0,
  };
  if (!data.name || !data.code.trim()) throw new ValidationError('Name and code are required.', { name: !data.name ? 'Required' : undefined, code: !data.code.trim() ? 'Required' : undefined });
  if (!/<(script|noscript|meta|link|style|iframe)\b/i.test(data.code)) throw new ValidationError('Code must contain a <script>, <noscript>, <meta>, <link>, <style> or <iframe> tag.', { code: 'Paste the full snippet including its tags' });
  let row;
  if (req.params.id) {
    row = await ScriptIntegration.findByPk(req.params.id);
    if (!row) throw new NotFoundError();
    await row.update(data);
  } else {
    row = await ScriptIntegration.create({ ...data, created_by: req.user.id });
  }
  site.invalidate();
  await audit.log(req, req.params.id ? 'update' : 'create', 'ScriptIntegration', row.id, `${req.params.id ? 'Updated' : 'Added'} script "${row.name}" (${row.placement}, ${row.is_enabled ? 'enabled' : 'disabled'})`);
  req.flash('success', 'Script saved.');
  res.redirect('/admin/scripts');
}
async function toggleScript(req, res) {
  const row = await ScriptIntegration.findByPk(req.params.id);
  if (!row) throw new NotFoundError();
  await row.update({ is_enabled: !row.is_enabled });
  site.invalidate();
  await audit.log(req, 'update', 'ScriptIntegration', row.id, `${row.is_enabled ? 'Enabled' : 'Disabled'} script "${row.name}"`);
  res.redirect('/admin/scripts');
}
async function deleteScript(req, res) {
  const row = await ScriptIntegration.findByPk(req.params.id);
  if (!row) throw new NotFoundError();
  await row.destroy();
  site.invalidate();
  await audit.log(req, 'delete', 'ScriptIntegration', row.id, `Deleted script "${row.name}"`);
  req.flash('success', 'Script deleted.');
  res.redirect('/admin/scripts');
}

module.exports = { settingsPage, saveSettings, testEmail, appearance, saveAppearance, menus, saveMenu, createMenu, deleteMenu, scripts, saveScript, toggleScript, deleteScript, parseField };
