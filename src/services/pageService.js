'use strict';
const bcrypt = require('bcryptjs');
const models = require('../models');
const { sanitizeSection } = require('../sections/sanitize');
const { getType } = require('../sections/registry');
const { uniqueSlug, slugify } = require('../utils/helpers');
const { NotFoundError, AppError } = require('../utils/errors');
const { plain } = require('../utils/sanitize');

const { Page, PageSection, PageVersion, MenuItem, Menu, sequelize, Op } = models;
const RESERVED = ['admin', 'api', 'blog', 'services', 'destinations', 'institutions', 'uploads', 'assets', 'vendor', 'css', 'js', 'images',
  'sitemap.xml', 'robots.txt', 'forms', 'payments', 'webhooks', 'chat', 'newsletter', 'plans', 'checkout', 'preview', 'healthz', 'cron', 'page-unlock'];

async function safeSlug(input, title, excludeId) {
  const base = slugify(input || title);
  if (RESERVED.includes(base)) throw new AppError(`"${base}" is reserved by the system. Please choose another URL slug.`, 422);
  return uniqueSlug(Page, base, excludeId);
}

const META_FIELDS = ['title', 'template', 'visibility', 'excerpt', 'featured_image_id', 'show_in_nav', 'seo_title', 'seo_description',
  'canonical_url', 'og_title', 'og_description', 'og_image_id', 'robots'];

function cleanMeta(body) {
  const out = {};
  for (const k of META_FIELDS) {
    if (body[k] === undefined) continue;
    let v = body[k];
    if (['featured_image_id', 'og_image_id'].includes(k)) v = parseInt(v, 10) > 0 ? parseInt(v, 10) : null;
    else if (k === 'show_in_nav') v = v === true || v === 'true' || v === 'on' || v === '1';
    else v = plain(v);
    if (k === 'template' && !['default', 'full-width', 'landing'].includes(v)) v = 'default';
    if (k === 'visibility' && !['public', 'private', 'password'].includes(v)) v = 'public';
    if (k === 'robots' && !['index,follow', 'noindex,follow', 'index,nofollow', 'noindex,nofollow'].includes(v)) v = 'index,follow';
    out[k] = v === '' ? null : v;
  }
  if (out.title === null) delete out.title;
  return out;
}

async function create(body, user) {
  if (!body.title || !String(body.title).trim()) throw new AppError('Please give the page a title.', 422);
  const meta = cleanMeta(body);
  const page = await Page.create({ ...meta, slug: await safeSlug(body.slug, body.title), status: 'draft', author_id: user ? user.id : null, updated_by: user ? user.id : null, has_unpublished_changes: true, robots: meta.robots || 'index,follow' });
  if (body.password) await page.update({ password_hash: await bcrypt.hash(String(body.password), 10) });
  await syncNav(page);
  return page;
}

async function updateMeta(page, body, user) {
  const meta = cleanMeta(body);
  if (body.slug !== undefined && !page.is_homepage) meta.slug = await safeSlug(body.slug, body.title || page.title, page.id);
  if (body.password) meta.password_hash = await bcrypt.hash(String(body.password), 10);
  if (meta.visibility && meta.visibility !== 'password') meta.password_hash = null;
  meta.updated_by = user ? user.id : null;
  await page.update(meta);
  await syncNav(page);
  return page;
}

/** Keep the header menu in step with the page's "show in navigation" flag. */
async function syncNav(page) {
  const menu = await Menu.findOne({ where: { location: 'header' } });
  if (!menu) return;
  const url = page.is_homepage ? '/' : `/${page.slug}`;
  const existing = await MenuItem.findOne({ where: { menu_id: menu.id, css_class: `page-${page.id}` } });
  if (page.show_in_nav && !existing) {
    const max = (await MenuItem.max('sort_order', { where: { menu_id: menu.id, parent_id: null } })) || 0;
    await MenuItem.create({ menu_id: menu.id, label: page.title, url, sort_order: max + 1, css_class: `page-${page.id}` });
  } else if (!page.show_in_nav && existing) await existing.destroy();
  else if (existing && existing.url !== url) await existing.update({ url });
}

async function getDraftSections(pageId) {
  return PageSection.findAll({ where: { page_id: pageId }, order: [['sort_order', 'ASC'], ['id', 'ASC']] });
}

/** Replace the page's draft sections with the builder's list (one transaction). Published content is untouched. */
async function saveSections(page, sections, user, can) {
  if (!Array.isArray(sections)) throw new AppError('Invalid sections payload.', 422);
  const clean = sections.map((s) => sanitizeSection(s, can));
  // Keep restricted (e.g. custom HTML) sections a user without permission cannot see/edit.
  const existing = await getDraftSections(page.id);
  const keepRestricted = existing.filter((s) => { const d = getType(s.type); return d && d.permission && !can(d.permission); });
  await sequelize.transaction(async (t) => {
    await PageSection.destroy({ where: { page_id: page.id, id: { [Op.notIn]: keepRestricted.map((s) => s.id).concat([0]) } }, transaction: t });
    let order = 0;
    for (const s of clean) {
      order += 1;
      await PageSection.create({ ...s, page_id: page.id, sort_order: order }, { transaction: t });
    }
    for (const s of keepRestricted) { order += 1; await s.update({ sort_order: order }, { transaction: t }); }
    await page.update({ has_unpublished_changes: true, updated_by: user ? user.id : null }, { transaction: t });
  });
  return getDraftSections(page.id);
}

function snapshotOf(page, sections) {
  return {
    title: page.title,
    template: page.template,
    sections: sections.map((s) => ({ type: s.type, label: s.label, is_hidden: s.is_hidden, data: s.data, settings: s.settings })),
  };
}

/** Publish the current draft as a new immutable version. Optional publishAt schedules it. */
async function publish(page, user, { publishAt = null, note = null } = {}) {
  const sections = await getDraftSections(page.id);
  return sequelize.transaction(async (t) => {
    const last = (await PageVersion.max('version_number', { where: { page_id: page.id }, transaction: t })) || 0;
    const version = await PageVersion.create({ page_id: page.id, version_number: last + 1, snapshot: snapshotOf(page, sections), note, created_by: user ? user.id : null }, { transaction: t });
    const when = publishAt ? new Date(publishAt) : new Date();
    if (Number.isNaN(when.getTime())) throw new AppError('Invalid publication date.', 422);
    const scheduled = when.getTime() > Date.now() + 30000;
    await page.update({ published_version_id: version.id, status: scheduled ? 'scheduled' : 'published', published_at: when, has_unpublished_changes: false, updated_by: user ? user.id : null }, { transaction: t });
    return version;
  });
}

async function unpublish(page, user) {
  if (page.is_homepage) throw new AppError('The homepage cannot be unpublished.', 422);
  await page.update({ status: 'draft', updated_by: user ? user.id : null });
}

async function restoreVersion(page, versionId, user) {
  const v = await PageVersion.findOne({ where: { id: versionId, page_id: page.id } });
  if (!v) throw new NotFoundError('Version not found');
  await sequelize.transaction(async (t) => {
    await PageSection.destroy({ where: { page_id: page.id }, transaction: t });
    let order = 0;
    for (const s of v.snapshot.sections || []) { order += 1; await PageSection.create({ ...s, page_id: page.id, sort_order: order }, { transaction: t }); }
    await page.update({ has_unpublished_changes: true, updated_by: user ? user.id : null }, { transaction: t });
  });
}

async function duplicate(page, user) {
  const sections = await getDraftSections(page.id);
  return sequelize.transaction(async (t) => {
    const copy = await Page.create({
      ...Object.fromEntries(META_FIELDS.map((k) => [k, page[k]])),
      title: `${page.title} (Copy)`, slug: await uniqueSlug(Page, `${page.slug}-copy`), status: 'draft', show_in_nav: false,
      is_homepage: false, is_system: false, has_unpublished_changes: true, author_id: user ? user.id : null, updated_by: user ? user.id : null,
    }, { transaction: t });
    for (const s of sections) await PageSection.create({ page_id: copy.id, type: s.type, label: s.label, data: s.data, settings: s.settings, is_hidden: s.is_hidden, sort_order: s.sort_order }, { transaction: t });
    return copy;
  });
}

async function remove(page) {
  if (page.is_homepage) throw new AppError('The homepage cannot be deleted. Set another page as homepage first.', 422);
  await page.update({ show_in_nav: false });
  await syncNav(page);
  await page.destroy();
}

async function setHomepage(page) {
  if (page.status !== 'published') throw new AppError('Publish the page before making it the homepage.', 422);
  await sequelize.transaction(async (t) => {
    await Page.update({ is_homepage: false }, { where: { is_homepage: true }, transaction: t });
    await page.update({ is_homepage: true }, { transaction: t });
  });
}

const livePageWhere = () => ({ status: { [Op.in]: ['published', 'scheduled'] }, published_at: { [Op.lte]: new Date() }, published_version_id: { [Op.ne]: null } });

async function findLive({ slug, homepage }) {
  const where = livePageWhere();
  if (homepage) where.is_homepage = true; else where.slug = slug;
  return Page.findOne({ where, include: [{ model: PageVersion, as: 'publishedVersion' }, { model: models.Media, as: 'featuredImage' }, { model: models.Media, as: 'ogImage' }] });
}

module.exports = { create, updateMeta, saveSections, getDraftSections, publish, unpublish, restoreVersion, duplicate, remove, setHomepage, findLive, livePageWhere, snapshotOf, RESERVED };
