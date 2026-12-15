'use strict';
const models = require('../../models');
const blog = require('../../services/blogService');
const mediaService = require('../../services/mediaService');
const audit = require('../../services/auditService');
const newsletter = require('../../services/newsletterService');
const { plain } = require('../../utils/sanitize');
const { paginate } = require('../../utils/helpers');
const { NotFoundError, ForbiddenError } = require('../../utils/errors');

const { BlogPost, BlogCategory, BlogTag, User, Media, Role, Op } = models;
const manages = (u) => u.can('blog.manage');

async function loadPost(req) {
  const post = await BlogPost.findByPk(req.params.id, { include: [{ model: BlogTag, as: 'tags' }] });
  if (!post) throw new NotFoundError();
  if (!manages(req.user) && post.author_id !== req.user.id) throw new ForbiddenError('You can only edit your own articles.');
  return post;
}

async function index(req, res) {
  const where = {};
  const q = plain(req.query.q || '').slice(0, 100);
  if (q) where.title = { [Op.like]: `%${q}%` };
  if (['draft', 'published', 'scheduled'].includes(req.query.status)) where.status = req.query.status;
  if (parseInt(req.query.category, 10)) where.category_id = parseInt(req.query.category, 10);
  if (!manages(req.user)) where.author_id = req.user.id;
  const total = await BlogPost.count({ where });
  const pg = paginate(req.query.page, 25, total);
  const posts = await BlogPost.findAll({ where, order: [['updated_at', 'DESC']], limit: pg.perPage, offset: pg.offset, include: [{ model: BlogCategory, as: 'category' }, { model: User, as: 'author', attributes: ['name'] }, { model: Media, as: 'featuredImage' }] });
  const categories = await BlogCategory.findAll({ order: [['name', 'ASC']] });
  res.render('admin/blog-list', { title: 'Blog', posts, pg, q, categories, query: req.query });
}

async function form(req, res) {
  const post = req.params.id ? await loadPost(req) : null;
  const values = post ? { ...post.get({ plain: true }), tags: post.tags.map((t) => t.name).join(', ') } : { status: 'draft', show_related: true, robots: 'index,follow' };
  Object.assign(values, res.locals.old || {});
  const ids = [values.featured_image_id, values.og_image_id, ...(values.gallery || [])].filter(Boolean);
  const media = await mediaService.byIds(ids);
  const mediaMap = Object.fromEntries(Object.values(media).map((m) => [m.id, { id: m.id, url: mediaService.url(m, 'thumb'), name: m.original_name }]));
  const categories = await BlogCategory.findAll({ order: [['name', 'ASC']] });
  const authors = manages(req.user) ? await User.findAll({ where: { status: 'active' }, attributes: ['id', 'name'], order: [['name', 'ASC']] }) : [];
  res.render('admin/blog-form', { title: post ? 'Edit article' : 'New article', post, values, mediaMap, categories, authors, canPublish: req.user.can('blog.publish'), useEditor: true, subscriberCount: await models.NewsletterSubscriber.count({ where: { status: 'subscribed' } }) });
}

async function save(req, res) {
  const post = req.params.id ? await loadPost(req) : null;
  const saved = await blog.save(post, req.body, req.user, req.user.can('blog.publish'));
  await audit.log(req, post ? 'update' : 'create', 'BlogPost', saved.id, `${post ? 'Updated' : 'Created'} article "${saved.title}" (${saved.status})`);
  const emailed = await newsletter.queuePost(saved); // first time a post goes live: email confirmed subscribers
  if (emailed) await audit.log(req, 'notify', 'BlogPost', saved.id, `Queued "${saved.title}" for ${emailed} blog subscriber(s)`);
  const sent = emailed ? ` It is being emailed to ${emailed} subscriber${emailed === 1 ? '' : 's'}.` : '';
  req.flash('success', saved.status === 'published' ? `Article published.${sent}` : (saved.status === 'scheduled' ? (saved.published_at <= new Date() ? `Article published.${sent}` : 'Article scheduled. Subscribers will be emailed when it goes live.') : 'Draft saved.'));
  res.redirect(`/admin/blog/posts/${saved.id}/edit`);
}

async function destroy(req, res) {
  const post = await loadPost(req);
  if (!manages(req.user) && post.status !== 'draft') throw new ForbiddenError('Only editors can delete published articles.');
  await post.destroy();
  await audit.log(req, 'delete', 'BlogPost', post.id, `Deleted article "${post.title}"`);
  req.flash('success', 'Article deleted.');
  res.redirect('/admin/blog/posts');
}

async function tags(req, res) {
  const rows = await BlogTag.findAll({ order: [['name', 'ASC']], include: [{ model: BlogPost, as: 'posts', attributes: ['id'], through: { attributes: [] } }] });
  res.render('admin/blog-tags', { title: 'Blog tags', tags: rows });
}
async function deleteTag(req, res) {
  await BlogTag.destroy({ where: { id: req.params.id } });
  req.flash('success', 'Tag removed.');
  res.redirect('/admin/blog/tags');
}

module.exports = { index, form, save, destroy, tags, deleteTag };
