'use strict';
const bcrypt = require('bcryptjs');
const config = require('../config');
const models = require('../models');
const pageService = require('../services/pageService');
const renderService = require('../services/renderService');
const siteService = require('../services/siteService');
const blog = require('../services/blogService');
const forms = require('../services/formService');
const analytics = require('../services/analyticsService');
const newsletterService = require('../services/newsletterService');
const mediaService = require('../services/mediaService');
const { plain } = require('../utils/sanitize');
const { paginate, truncate, escapeHtml } = require('../utils/helpers');
const { NotFoundError } = require('../utils/errors');

const { Service, Destination, Institution, BlogCategory, BlogTag, User, Media, Op } = models;

/** Build SEO metadata with sensible fallbacks from settings. */
function seoFor(ctx, entity, { title, description, path, image, type = 'website', jsonLd = [] }) {
  const s = ctx.s;
  const e = entity || {};
  const fullTitle = e.seo_title || `${title}${path === '/' ? '' : s['seo.title_suffix'] || ''}`;
  const allowIndex = s['seo.allow_indexing'] !== false;
  return {
    title: fullTitle,
    description: e.seo_description || description || s['seo.default_description'] || s['site.description'] || '',
    canonical: e.canonical_url || `${config.appUrl}${path}`,
    ogTitle: e.og_title || e.seo_title || title,
    ogDescription: e.og_description || e.seo_description || description || s['seo.default_description'] || '',
    ogImage: absolute(image || ctx.defaultOgImage),
    ogType: type,
    robots: allowIndex ? (e.robots || 'index,follow') : 'noindex,nofollow',
    jsonLd,
  };
}
const absolute = (u) => (!u ? '' : /^https?:/i.test(u) ? u : `${config.appUrl}${u}`);

function breadcrumbLd(crumbs) {
  return { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: crumbs.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.label, item: absolute(c.url) })) };
}

function orgLd(ctx) {
  const s = ctx.s;
  const sameAs = ['social.facebook', 'social.instagram', 'social.linkedin', 'social.twitter', 'social.youtube'].map((k) => s[k]).filter(Boolean);
  return {
    '@context': 'https://schema.org', '@type': 'TravelAgency', name: s['site.legal_name'], alternateName: s['site.name'], url: config.appUrl,
    logo: absolute(ctx.logoUrl), email: s['contact.email'] || undefined, telephone: s['contact.phone'] || undefined,
    address: s['contact.address'] ? { '@type': 'PostalAddress', streetAddress: s['contact.address'], addressCountry: 'NG' } : undefined,
    sameAs: sameAs.length ? sameAs : undefined,
  };
}

async function render(req, res, view, data) {
  const ctx = await siteService.publicContext();
  res.render(view, { ...ctx, ...data });
}

/* ───────────── Builder pages ───────────── */

async function renderBuilderPage(req, res, page, sections, { preview = false } = {}) {
  const ctx = await siteService.publicContext();
  const resolved = await renderService.resolveSections(sections);
  const path = page.is_homepage ? '/' : `/${page.slug}`;
  const crumbs = page.is_homepage ? [] : [{ label: 'Home', url: '/' }, { label: page.title, url: path }];
  const jsonLd = page.is_homepage ? [orgLd(ctx)] : [breadcrumbLd(crumbs)];
  const faq = resolved.sections.find((s) => s.type === 'faq' && s.extra.faqs && s.extra.faqs.length);
  if (faq) jsonLd.push({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq.extra.faqs.map((f) => ({ '@type': 'Question', name: f.question, acceptedAnswer: { '@type': 'Answer', text: truncate(f.answer, 1000) } })) });
  const seo = seoFor(ctx, page, { title: page.title, description: page.excerpt, path, image: page.ogImage ? mediaService.url(page.ogImage, 'large') : (page.featuredImage ? mediaService.url(page.featuredImage, 'large') : null), jsonLd });
  if (preview) seo.robots = 'noindex,nofollow';
  res.render('public/page', { ...ctx, page, seo, crumbs, preview, ...resolved, renderService });
}

async function home(req, res, next) {
  const page = await pageService.findLive({ homepage: true });
  if (!page) return next();
  analytics.track(req, 'pageview', { entity_type: 'page', entity_id: page.id });
  return renderBuilderPage(req, res, page, page.publishedVersion.snapshot.sections);
}

async function page(req, res, next) {
  const slug = String(req.params.slug || '').toLowerCase();
  const p = await pageService.findLive({ slug });
  if (!p) return next();
  if (p.is_homepage) return res.redirect(301, '/');
  if (p.visibility === 'private' && !req.user) return next();
  if (p.visibility === 'password' && !req.user && !(req.session && req.session.unlockedPages && req.session.unlockedPages.includes(p.id))) {
    return render(req, res, 'public/password', { page: p, seo: { title: p.title, robots: 'noindex,nofollow' }, error: req.query.error ? 'Incorrect password.' : null });
  }
  analytics.track(req, 'pageview', { entity_type: 'page', entity_id: p.id });
  return renderBuilderPage(req, res, p, p.publishedVersion.snapshot.sections);
}

async function unlockPage(req, res) {
  const p = await pageService.findLive({ slug: String(req.params.slug) });
  if (!p || p.visibility !== 'password' || !p.password_hash) throw new NotFoundError();
  if (await bcrypt.compare(String(req.body.password || ''), p.password_hash)) {
    req.session.unlockedPages = [...new Set([...(req.session.unlockedPages || []), p.id])];
    return res.redirect(`/${p.slug}`);
  }
  return res.redirect(`/${p.slug}?error=1`);
}

/* ───────────── Services / destinations / institutions ───────────── */

async function serviceDetail(req, res) {
  const service = await Service.findOne({ where: { slug: req.params.slug, status: 'published' }, include: [{ model: Media, as: 'image' }, { model: Media, as: 'ogImage' }, { model: models.Destination, as: 'destinations', where: { status: 'published' }, required: false }] });
  if (!service) throw new NotFoundError();
  const ctx = await siteService.publicContext();
  const form = service.form_id ? await models.Form.findOne({ where: { id: service.form_id, status: 'active' } }) : null;
  const fullForm = form ? await forms.getPublicForm(form.slug) : null;
  const others = await Service.findAll({ where: { status: 'published', id: { [Op.ne]: service.id } }, order: [['sort_order', 'ASC']], limit: 6 });
  const testimonials = await models.Testimonial.findAll({ where: { status: 'published', service_id: service.id }, limit: 3 });
  const crumbs = [{ label: 'Home', url: '/' }, { label: 'Services', url: '/services' }, { label: service.title, url: `/services/${service.slug}` }];
  const jsonLd = [breadcrumbLd(crumbs), { '@context': 'https://schema.org', '@type': 'Service', name: service.title, description: truncate(service.summary || service.description, 300), provider: { '@type': 'Organization', name: ctx.s['site.legal_name'] }, areaServed: 'Worldwide' }];
  if (service.faqs && service.faqs.length) jsonLd.push({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: service.faqs.map((f) => ({ '@type': 'Question', name: f.question, acceptedAnswer: { '@type': 'Answer', text: truncate(f.answer, 1000) } })) });
  const seo = seoFor(ctx, service, { title: service.title, description: truncate(service.summary, 160), path: `/services/${service.slug}`, image: service.ogImage ? mediaService.url(service.ogImage, 'large') : (service.image ? mediaService.url(service.image, 'large') : null), jsonLd });
  analytics.track(req, 'pageview', { entity_type: 'service', entity_id: service.id });
  const payItems = ctx.s['payments.show_on_services'] && ctx.s['payments.enabled'] && require('../services/payments/paystack').isConfigured()
    ? await models.PaymentItem.findAll({ where: { service_id: service.id, is_active: true }, order: [['sort_order', 'ASC']] }) : [];
  res.render('public/service', { ...ctx, service, form: fullForm, others, testimonials, crumbs, seo, payItems, waTopic: service.title });
}

async function destinationDetail(req, res) {
  const d = await Destination.findOne({ where: { slug: req.params.slug, status: 'published' }, include: [{ model: Media, as: 'image' }, { model: Media, as: 'ogImage' }, { model: Service, as: 'services', where: { status: 'published' }, required: false }, { model: Institution, as: 'institutions', where: { status: 'published' }, required: false, include: [{ model: Media, as: 'logo' }] }] });
  if (!d) throw new NotFoundError();
  const ctx = await siteService.publicContext();
  const crumbs = [{ label: 'Home', url: '/' }, { label: 'Destinations', url: '/destinations' }, { label: d.name, url: `/destinations/${d.slug}` }];
  const jsonLd = [breadcrumbLd(crumbs), { '@context': 'https://schema.org', '@type': 'TouristDestination', name: d.name, description: truncate(d.summary || d.description, 300) }];
  const seo = seoFor(ctx, d, { title: `Study & Travel in ${d.name}`, description: truncate(d.summary || d.description, 160), path: `/destinations/${d.slug}`, image: d.ogImage ? mediaService.url(d.ogImage, 'large') : (d.image ? mediaService.url(d.image, 'large') : null), jsonLd });
  const form = await forms.getPublicForm('general-enquiry');
  const downloads = await models.Resource.findAll({ where: { destination_id: d.id, status: 'published' }, include: [{ model: Media, as: 'image' }, { model: Media, as: 'file' }], order: [['sort_order', 'ASC']], limit: 3 });
  const hasAssessment = !!(await pageService.findLive({ slug: 'assessment' }));
  analytics.track(req, 'pageview', { entity_type: 'destination', entity_id: d.id });
  res.render('public/destination', { ...ctx, d, crumbs, seo, form, downloads, hasAssessment, waTopic: `${d.name}` });
}

async function destinationIndexFallback(req, res, next) {
  // A builder page with slug "destinations" takes precedence; otherwise show a generated listing.
  const p = await pageService.findLive({ slug: 'destinations' });
  if (p) return page(Object.assign(req, { params: { slug: 'destinations' } }), res, next);
  const ctx = await siteService.publicContext();
  const list = await Destination.findAll({ where: { status: 'published' }, order: [['sort_order', 'ASC'], ['name', 'ASC']], include: [{ model: Media, as: 'image' }] });
  const crumbs = [{ label: 'Home', url: '/' }, { label: 'Destinations', url: '/destinations' }];
  res.render('public/listing', { ...ctx, kind: 'destinations', items: list, crumbs, heading: 'Destinations', seo: seoFor(ctx, null, { title: 'Destinations', path: '/destinations', jsonLd: [breadcrumbLd(crumbs)] }) });
}

async function institutionsIndexFallback(req, res, next) {
  const p = await pageService.findLive({ slug: 'institutions' });
  if (p) return page(Object.assign(req, { params: { slug: 'institutions' } }), res, next);
  const ctx = await siteService.publicContext();
  const list = await Institution.findAll({ where: { status: 'published' }, order: [['sort_order', 'ASC'], ['name', 'ASC']], include: [{ model: Media, as: 'logo' }, { model: Destination, as: 'destination' }] });
  const crumbs = [{ label: 'Home', url: '/' }, { label: 'Partner Institutions', url: '/institutions' }];
  res.render('public/listing', { ...ctx, kind: 'institutions', items: list, crumbs, heading: 'Universities & Partner Institutions', seo: seoFor(ctx, null, { title: 'Partner Institutions', path: '/institutions', jsonLd: [breadcrumbLd(crumbs)] }) });
}

async function servicesIndexFallback(req, res, next) {
  const p = await pageService.findLive({ slug: 'services' });
  if (p) return page(Object.assign(req, { params: { slug: 'services' } }), res, next);
  const ctx = await siteService.publicContext();
  const list = await Service.findAll({ where: { status: 'published' }, order: [['sort_order', 'ASC']], include: [{ model: Media, as: 'image' }] });
  const crumbs = [{ label: 'Home', url: '/' }, { label: 'Services', url: '/services' }];
  res.render('public/listing', { ...ctx, kind: 'services', items: list, crumbs, heading: 'Our Services', seo: seoFor(ctx, null, { title: 'Our Services', path: '/services', jsonLd: [breadcrumbLd(crumbs)] }) });
}

async function institutionDetail(req, res) {
  const inst = await Institution.findOne({ where: { slug: req.params.slug, status: 'published' }, include: [{ model: Media, as: 'logo' }, { model: Media, as: 'ogImage' }, { model: Destination, as: 'destination' }] });
  if (!inst) throw new NotFoundError();
  const ctx = await siteService.publicContext();
  const crumbs = [{ label: 'Home', url: '/' }, { label: 'Institutions', url: '/institutions' }, { label: inst.name, url: `/institutions/${inst.slug}` }];
  const jsonLd = [breadcrumbLd(crumbs), { '@context': 'https://schema.org', '@type': 'CollegeOrUniversity', name: inst.name, url: inst.website || undefined }];
  const seo = seoFor(ctx, inst, { title: inst.name, description: truncate(inst.description, 160), path: `/institutions/${inst.slug}`, image: inst.logo ? mediaService.url(inst.logo, 'large') : null, jsonLd });
  const form = await forms.getPublicForm('study-abroad-enquiry');
  analytics.track(req, 'pageview', { entity_type: 'institution', entity_id: inst.id });
  res.render('public/institution', { ...ctx, inst, crumbs, seo, form });
}

/* ───────────── Blog ───────────── */

const PER_PAGE = 9;

async function blogIndex(req, res) {
  const ctx = await siteService.publicContext();
  const filter = {};
  let heading = 'Travel Blog'; let intro = 'Study and travel stories, visa tips and destination guides.'; let base = '/blog'; let entity = null;
  const crumbs = [{ label: 'Home', url: '/' }, { label: 'Blog', url: '/blog' }];
  if (req.params.category) {
    entity = await BlogCategory.findOne({ where: { slug: req.params.category } });
    if (!entity) throw new NotFoundError();
    filter.categoryId = entity.id; heading = entity.name; intro = entity.description || `Articles in ${entity.name}`; base = `/blog/category/${entity.slug}`;
    crumbs.push({ label: entity.name, url: base });
  } else if (req.params.tag) {
    entity = await BlogTag.findOne({ where: { slug: req.params.tag } });
    if (!entity) throw new NotFoundError();
    filter.tagId = entity.id; heading = `Tagged: ${entity.name}`; intro = ''; base = `/blog/tag/${entity.slug}`;
    crumbs.push({ label: `#${entity.name}`, url: base });
  } else if (req.params.author) {
    entity = await User.findOne({ where: { slug: req.params.author }, include: [{ model: Media, as: 'avatar' }] });
    if (!entity) throw new NotFoundError();
    filter.authorId = entity.id; heading = entity.name; intro = entity.bio || ''; base = `/blog/author/${entity.slug}`;
    crumbs.push({ label: entity.name, url: base });
  }
  const q = plain(req.query.q || '').slice(0, 100);
  if (q) { filter.q = q; heading = `Search: “${q}”`; }
  const total = await blog.countPublished(filter);
  const pg = paginate(req.query.page, PER_PAGE, total);
  const posts = await blog.publishedPosts({ ...filter, limit: PER_PAGE, offset: pg.offset });
  const categories = await BlogCategory.findAll({ order: [['sort_order', 'ASC'], ['name', 'ASC']] });
  const recent = await blog.publishedPosts({ limit: 5 });
  const tags = await BlogTag.findAll({ limit: 30, order: [['name', 'ASC']] });
  const seoEntity = entity && entity.seo_title !== undefined ? entity : null;
  const seo = seoFor(ctx, seoEntity, { title: heading, description: intro, path: base + (pg.current > 1 ? `?page=${pg.current}` : ''), jsonLd: [breadcrumbLd(crumbs)] });
  if (q) seo.robots = 'noindex,follow';
  analytics.track(req, 'pageview');
  res.render('public/blog-index', { ...ctx, posts, pg, heading, intro, base, q, categories, recent, tags, crumbs, author: req.params.author ? entity : null, seo });
}

async function blogPost(req, res) {
  const post = await models.BlogPost.findOne({ where: { slug: req.params.slug, ...blog.liveWhere() }, include: [...blog.listInclude(), { model: BlogTag, as: 'tags' }, { model: Media, as: 'ogImage' }] });
  if (!post) throw new NotFoundError();
  const ctx = await siteService.publicContext();
  const gallery = post.gallery && post.gallery.length ? Object.values(await mediaService.byIds(post.gallery)) : [];
  const related = await blog.related(post, 3);
  const recent = await blog.publishedPosts({ limit: 5, excludeId: post.id });
  const crumbs = [{ label: 'Home', url: '/' }, { label: 'Blog', url: '/blog' }];
  if (post.category) crumbs.push({ label: post.category.name, url: `/blog/category/${post.category.slug}` });
  crumbs.push({ label: post.title, url: `/blog/${post.slug}` });
  const image = post.ogImage ? mediaService.url(post.ogImage, 'large') : (post.featuredImage ? mediaService.url(post.featuredImage, 'large') : null);
  const jsonLd = [breadcrumbLd(crumbs), {
    '@context': 'https://schema.org', '@type': 'BlogPosting', headline: post.title, description: post.excerpt, image: image ? absolute(image) : undefined,
    datePublished: post.published_at, dateModified: post.updated_at, author: post.author ? { '@type': 'Person', name: post.author.name } : undefined,
    publisher: { '@type': 'Organization', name: ctx.s['site.legal_name'], logo: { '@type': 'ImageObject', url: absolute(ctx.logoUrl) } }, mainEntityOfPage: `${config.appUrl}/blog/${post.slug}`,
  }];
  const seo = seoFor(ctx, post, { title: post.title, description: post.excerpt, path: `/blog/${post.slug}`, image, type: 'article', jsonLd });
  await post.increment('view_count', { silent: true }).catch(() => {});
  analytics.track(req, 'pageview', { entity_type: 'blog_post', entity_id: post.id });
  res.render('public/blog-post', { ...ctx, post, gallery, related, recent, crumbs, seo, shareUrl: `${config.appUrl}/blog/${post.slug}` });
}

/* ───────────── Forms, newsletter ───────────── */

async function submitForm(req, res) {
  try {
    if (req.body && req.body._hp) return res.json({ ok: true, message: 'Thank you!' }); // honeypot: silently drop bots
    const { form, enquiry } = await forms.submit(req.params.slug, req);
    const message = form.success_message || 'Thank you! Your message has been received.';
    if ((req.get('accept') || '').includes('application/json') || req.xhr) return res.json({ ok: true, message, reference: enquiry ? enquiry.reference : null });
    req.flash('success', message);
    return res.redirect(req.get('referer') || '/');
  } catch (e) {
    if (e.status === 422 && !((req.get('accept') || '').includes('application/json'))) { req.flash('error', e.message); req.session.formErrors = e.details; return res.redirect(req.get('referer') || '/'); }
    throw e;
  }
}

async function newsletter(req, res) {
  req.body = req.body || {};
  const wantsJson = (req.get('accept') || '').includes('application/json');
  if (req.body._hp) return wantsJson ? res.json({ ok: true, message: 'Thanks for subscribing!' }) : res.redirect(req.get('referer') || '/blog');
  const { status } = await newsletterService.subscribe({
    email: plain(req.body.email), name: plain(req.body.name) || null,
    source: plain(req.body._page || req.get('referer') || '').slice(0, 150), ip: req.ip,
  });
  if (status !== 'already') analytics.track(req, 'newsletter_signup', { path: plain(req.body._page || '').slice(0, 500) });
  const message = status === 'pending'
    ? 'Almost done! Please check your inbox and click the link to confirm your subscription.'
    : (status === 'already' ? 'You are already subscribed. Thank you!' : (plain(req.body._success) || 'Thanks for subscribing! You will get an email when we publish a new post.'));
  if (wantsJson) return res.json({ ok: true, status, message });
  req.flash('success', message);
  return res.redirect(req.get('referer') || '/blog');
}

const noindex = { robots: 'noindex,nofollow' };

async function confirmSubscription(req, res) {
  const sub = await newsletterService.confirm(req.params.token);
  await render(req, res, 'public/message', sub
    ? { seo: { title: 'Subscription confirmed', ...noindex }, heading: 'You are subscribed', message: 'Thank you for confirming. You will receive an email whenever we publish a new article.', ctaLabel: 'Read the blog', ctaUrl: '/blog' }
    : { seo: { title: 'Link expired', ...noindex }, heading: 'This link is no longer valid', message: 'Your subscription may already be confirmed. If not, please subscribe again from our blog.', ctaLabel: 'Go to the blog', ctaUrl: '/blog' });
}

/** GET shows a confirmation button (so link scanners in mail apps cannot unsubscribe people by accident). */
async function unsubscribePage(req, res) {
  const sub = await newsletterService.findByToken(req.params.token);
  if (!sub) throw new NotFoundError();
  await render(req, res, 'public/unsubscribe', { sub, token: req.params.token, done: sub.status === 'unsubscribed', seo: { title: 'Unsubscribe', ...noindex } });
}

/** POST from our page, or RFC 8058 one-click (List-Unsubscribe-Post) from Gmail / Outlook. The token is the credential. */
async function unsubscribe(req, res) {
  const sub = await newsletterService.unsubscribe(req.params.token);
  if (!sub) throw new NotFoundError();
  if (req.body && req.body['List-Unsubscribe'] === 'One-Click') return res.status(200).send('Unsubscribed');
  await render(req, res, 'public/unsubscribe', { sub, token: req.params.token, done: true, seo: { title: 'Unsubscribed', ...noindex } });
}

/* ───────────── SEO files ───────────── */

async function sitemap(req, res) {
  const s = (await siteService.publicContext()).s;
  const urls = [];
  const pages = await models.Page.findAll({ where: { ...pageService.livePageWhere(), visibility: 'public', robots: { [Op.like]: 'index%' } } });
  for (const p of pages) urls.push([p.is_homepage ? '/' : `/${p.slug}`, p.updated_at, p.is_homepage ? '1.0' : '0.8']);
  for (const x of await Service.findAll({ where: { status: 'published' } })) urls.push([`/services/${x.slug}`, x.updated_at, '0.8']);
  for (const x of await Destination.findAll({ where: { status: 'published' } })) urls.push([`/destinations/${x.slug}`, x.updated_at, '0.7']);
  for (const x of await Institution.findAll({ where: { status: 'published' } })) urls.push([`/institutions/${x.slug}`, x.updated_at, '0.6']);
  const posts = await models.BlogPost.findAll({ where: { ...blog.liveWhere(), robots: { [Op.like]: 'index%' } } });
  if (posts.length) urls.push(['/blog', posts[0].updated_at, '0.7']);
  for (const x of posts) urls.push([`/blog/${x.slug}`, x.updated_at, '0.6']);
  for (const x of await BlogCategory.findAll()) urls.push([`/blog/category/${x.slug}`, x.updated_at, '0.4']);
  const body = s['seo.allow_indexing'] === false ? [] : urls;
  res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body.map(([u, d, p]) => `  <url><loc>${escapeHtml(config.appUrl + u)}</loc><lastmod>${new Date(d).toISOString().slice(0, 10)}</lastmod><priority>${p}</priority></url>`).join('\n')}\n</urlset>\n`);
}

async function robots(req, res) {
  const s = (await siteService.publicContext()).s;
  const lines = ['User-agent: *'];
  if (s['seo.allow_indexing'] === false) lines.push('Disallow: /');
  else lines.push('Disallow: /admin', 'Disallow: /newsletter', 'Disallow: /forms', 'Allow: /');
  if (s['seo.robots_extra']) lines.push(String(s['seo.robots_extra']));
  lines.push('', `Sitemap: ${config.appUrl}/sitemap.xml`);
  res.type('text/plain').send(`${lines.join('\n')}\n`);
}

module.exports = {
  home, page, unlockPage, serviceDetail, destinationDetail, institutionDetail, destinationIndexFallback, institutionsIndexFallback, servicesIndexFallback,
  blogIndex, blogPost, submitForm, newsletter, confirmSubscription, unsubscribePage, unsubscribe, sitemap, robots, renderBuilderPage, seoFor,
};
