'use strict';
const models = require('../models');
const settings = require('./settingsService');
const mediaService = require('./mediaService');

const { Menu, MenuItem, ScriptIntegration, Media } = models;
let menuCache = null; let scriptCache = null;

async function menus() {
  if (menuCache) return menuCache;
  const all = await Menu.findAll({ include: [{ model: MenuItem, as: 'items' }], order: [[{ model: MenuItem, as: 'items' }, 'sort_order', 'ASC'], [{ model: MenuItem, as: 'items' }, 'id', 'ASC']] });
  const out = {};
  for (const m of all) {
    const items = m.items.filter((i) => !i.is_hidden).map((i) => i.get({ plain: true }));
    const top = items.filter((i) => !i.parent_id);
    for (const t of top) t.children = items.filter((i) => i.parent_id === t.id);
    out[m.location] = { name: m.name, items: top };
  }
  menuCache = out;
  return out;
}

async function scripts() {
  if (scriptCache) return scriptCache;
  const rows = await ScriptIntegration.findAll({ where: { is_enabled: true }, order: [['sort_order', 'ASC'], ['id', 'ASC']] });
  scriptCache = { head: [], body_start: [], body_end: [] };
  for (const r of rows) scriptCache[r.placement].push(r.code);
  return scriptCache;
}

function invalidate() { menuCache = null; scriptCache = null; settings.invalidate(); }

/** Everything the public layout needs. */
async function publicContext() {
  const s = await settings.all();
  const ids = ['site.logo', 'site.logo_footer', 'site.favicon', 'seo.default_og_image'].map((k) => s[k]).filter((v) => Number(v) > 0);
  const media = await mediaService.byIds(ids);
  const logo = media[s['site.logo']] ? mediaService.url(media[s['site.logo']]) : '/images/peajeg-logo.png';
  return {
    s,
    logoUrl: logo,
    footerLogoUrl: media[s['site.logo_footer']] ? mediaService.url(media[s['site.logo_footer']]) : logo,
    faviconUrl: media[s['site.favicon']] ? mediaService.url(media[s['site.favicon']]) : '/images/peajeg-logo.png',
    defaultOgImage: media[s['seo.default_og_image']] ? mediaService.url(media[s['seo.default_og_image']], 'large') : logo,
    menus: await menus(),
    scripts: await scripts(),
  };
}

module.exports = { menus, scripts, invalidate, publicContext };
