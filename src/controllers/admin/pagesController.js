'use strict';
const models = require('../../models');
const pageService = require('../../services/pageService');
const mediaService = require('../../services/mediaService');
const audit = require('../../services/auditService');
const { listTypes, STYLE_FIELDS, SECTION_TYPES } = require('../../sections/registry');
const { collectMediaIds } = require('../../sections/sanitize');
const publicController = require('../publicController');
const { plain } = require('../../utils/sanitize');
const { paginate } = require('../../utils/helpers');
const { NotFoundError, ForbiddenError } = require('../../utils/errors');

const { Page, PageVersion, User, Op } = models;

/** Starter layouts offered when creating a page. */
const STARTERS = {
  blank: [],
  standard: [
    { type: 'page_header', data: { ...SECTION_TYPES.page_header.defaults } },
    { type: 'text_image', data: { ...SECTION_TYPES.text_image.defaults, heading: 'Introduce this page' } },
    { type: 'cta', data: { ...SECTION_TYPES.cta.defaults } },
  ],
  landing: [
    { type: 'hero', data: { ...SECTION_TYPES.hero.defaults } },
    { type: 'feature_grid', data: { ...SECTION_TYPES.feature_grid.defaults, heading: 'Why choose us' } },
    { type: 'testimonials', data: { ...SECTION_TYPES.testimonials.defaults } },
    { type: 'contact_form', data: { ...SECTION_TYPES.contact_form.defaults } },
  ],
};

async function loadPage(req) {
  const page = await Page.findByPk(req.params.id);
  if (!page) throw new NotFoundError('Page not found');
  return page;
}

async function index(req, res) {
  const where = {};
  const q = plain(req.query.q || '').slice(0, 100);
  if (q) where[Op.or] = [{ title: { [Op.like]: `%${q}%` } }, { slug: { [Op.like]: `%${q}%` } }];
  if (['draft', 'published', 'scheduled'].includes(req.query.status)) where.status = req.query.status;
  const total = await Page.count({ where });
  const pg = paginate(req.query.page, 30, total);
  const pages = await Page.findAll({ where, order: [['is_homepage', 'DESC'], ['is_system', 'DESC'], ['title', 'ASC']], limit: pg.perPage, offset: pg.offset, include: [{ model: User, as: 'editor', attributes: ['name'] }] });
  const counts = Object.fromEntries((await Page.findAll({ attributes: ['status', [models.sequelize.fn('COUNT', '*'), 'n']], group: ['status'], raw: true })).map((r) => [r.status, Number(r.n)]));
  res.render('admin/pages-list', { title: 'Pages', pages, pg, q, counts, query: req.query });
}

async function create(req, res) {
  const page = await pageService.create(req.body, req.user);
  const starter = STARTERS[req.body.starter] || [];
  if (starter.length) {
    const sections = starter.map((s) => ({ ...s, data: { ...s.data, ...(s.type === 'page_header' ? { heading: page.title } : {}) }, settings: {} }));
    await pageService.saveSections(page, sections, req.user, req.user.can);
  }
  await audit.log(req, 'create', 'Page', page.id, `Created page "${page.title}"`);
  res.redirect(`/admin/pages/${page.id}/builder`);
}

async function builder(req, res) {
  const page = await loadPage(req);
  const sections = await pageService.getDraftSections(page.id);
  const ids = [page.featured_image_id, page.og_image_id];
  for (const s of sections) ids.push(...collectMediaIds(s.type, s.data, s.settings));
  const media = await mediaService.byIds(ids.filter(Boolean));
  const mediaMap = Object.fromEntries(Object.values(media).map((m) => [m.id, { id: m.id, url: mediaService.url(m, m.kind === 'image' ? 'thumb' : null), name: m.original_name, kind: m.kind }]));
  const forms = await models.Form.findAll({ attributes: ['slug', 'name'], order: [['name', 'ASC']] });
  const downloads = await models.Resource.findAll({ attributes: ['slug', 'title'], order: [['title', 'ASC']] });
  const versions = await PageVersion.findAll({ where: { page_id: page.id }, order: [['version_number', 'DESC']], limit: 20, include: [{ model: User, as: 'creator', attributes: ['name'] }] });
  const restrictedTypes = Object.entries(SECTION_TYPES).filter(([, t]) => t.permission && !req.user.can(t.permission)).map(([k]) => k);
  res.render('admin/page-builder', {
    title: `Edit: ${page.title}`, page, useEditor: true, useSortable: true,
    boot: {
      page: { id: page.id, title: page.title, slug: page.slug, status: page.status, template: page.template, visibility: page.visibility, excerpt: page.excerpt,
        featured_image_id: page.featured_image_id, show_in_nav: page.show_in_nav, is_homepage: page.is_homepage, is_system: page.is_system, published_at: page.published_at,
        has_unpublished_changes: page.has_unpublished_changes, seo_title: page.seo_title, seo_description: page.seo_description, canonical_url: page.canonical_url,
        og_title: page.og_title, og_description: page.og_description, og_image_id: page.og_image_id, robots: page.robots, has_password: !!page.password_hash },
      sections: sections.filter((s) => !restrictedTypes.includes(s.type)).map((s) => ({ id: s.id, type: s.type, label: s.label, is_hidden: s.is_hidden, data: s.data || {}, settings: s.settings || {} })),
      hiddenRestricted: sections.filter((s) => restrictedTypes.includes(s.type)).length,
      types: listTypes(req.user.can), styleFields: STYLE_FIELDS, mediaMap, forms: forms.map((f) => [f.slug, f.name]),
      sources: { forms: forms.map((f) => [f.slug, f.name]), resources: downloads.map((r) => [r.slug, r.title]) },
      versions: versions.map((v) => ({ id: v.id, n: v.version_number, at: v.created_at, by: v.creator ? v.creator.name : null, note: v.note })),
      can: { publish: req.user.can('pages.publish'), delete: req.user.can('pages.delete') },
    },
  });
}

async function saveSections(req, res) {
  const page = await loadPage(req);
  const sections = await pageService.saveSections(page, req.body.sections, req.user, req.user.can);
  res.json({ ok: true, saved_at: new Date(), count: sections.length });
}

async function saveMeta(req, res) {
  const page = await loadPage(req);
  await pageService.updateMeta(page, req.body, req.user);
  await audit.log(req, 'update', 'Page', page.id, `Updated settings of page "${page.title}"`);
  res.json({ ok: true, page: { slug: page.slug, title: page.title } });
}

async function publish(req, res) {
  const page = await loadPage(req);
  if (Array.isArray(req.body.sections)) await pageService.saveSections(page, req.body.sections, req.user, req.user.can);
  const version = await pageService.publish(page, req.user, { publishAt: req.body.publish_at || null, note: plain(req.body.note || '') || null });
  await page.reload();
  await audit.log(req, 'publish', 'Page', page.id, `${page.status === 'scheduled' ? 'Scheduled' : 'Published'} page "${page.title}" (v${version.version_number})`);
  res.json({ ok: true, status: page.status, published_at: page.published_at, version: { id: version.id, n: version.version_number, at: version.created_at, by: req.user.name } });
}

async function unpublish(req, res) {
  const page = await loadPage(req);
  await pageService.unpublish(page, req.user);
  await audit.log(req, 'unpublish', 'Page', page.id, `Unpublished page "${page.title}"`);
  if (req.accepts(['html', 'json']) === 'json') return res.json({ ok: true, status: 'draft' });
  req.flash('success', 'Page unpublished — it is no longer visible to visitors.');
  return res.redirect('/admin/pages');
}

async function restore(req, res) {
  const page = await loadPage(req);
  await pageService.restoreVersion(page, req.params.versionId, req.user);
  await audit.log(req, 'restore', 'Page', page.id, `Restored version ${req.params.versionId} of "${page.title}" into draft`);
  res.json({ ok: true });
}

async function duplicate(req, res) {
  const page = await loadPage(req);
  const copy = await pageService.duplicate(page, req.user);
  await audit.log(req, 'duplicate', 'Page', copy.id, `Duplicated page "${page.title}"`);
  req.flash('success', 'Page duplicated as a draft.');
  res.redirect(`/admin/pages/${copy.id}/builder`);
}

async function destroy(req, res) {
  const page = await loadPage(req);
  if (page.is_system && !req.user.isSuperAdmin) throw new ForbiddenError('Core pages can only be deleted by a Super Administrator.');
  await pageService.remove(page);
  await audit.log(req, 'delete', 'Page', page.id, `Deleted page "${page.title}"`);
  req.flash('success', `Page "${page.title}" deleted.`);
  res.redirect('/admin/pages');
}

async function setHomepage(req, res) {
  const page = await loadPage(req);
  await pageService.setHomepage(page);
  await audit.log(req, 'update', 'Page', page.id, `Set "${page.title}" as homepage`);
  req.flash('success', `"${page.title}" is now the homepage.`);
  res.redirect('/admin/pages');
}

/** Render the DRAFT exactly as visitors will see it once published. */
async function preview(req, res) {
  const page = await loadPage(req);
  const sections = await pageService.getDraftSections(page.id);
  res.set('Cache-Control', 'no-store');
  return publicController.renderBuilderPage(req, res, page, sections.map((s) => s.get({ plain: true })), { preview: true });
}

module.exports = { index, create, builder, saveSections, saveMeta, publish, unpublish, restore, duplicate, destroy, setHomepage, preview, STARTERS };
