'use strict';
const models = require('../models');
const { sanitizeRich, plain } = require('../utils/sanitize');
const { uniqueSlug, readingTime, truncate, slugify } = require('../utils/helpers');
const { AppError } = require('../utils/errors');

const { BlogPost, BlogCategory, BlogTag, User, Media, sequelize, Op } = models;

const liveWhere = () => ({ status: { [Op.in]: ['published', 'scheduled'] }, published_at: { [Op.lte]: new Date() } });
const listInclude = () => [
  { model: BlogCategory, as: 'category' },
  { model: User, as: 'author', attributes: ['id', 'name', 'slug', 'bio', 'avatar_media_id'], include: [{ model: Media, as: 'avatar' }] },
  { model: Media, as: 'featuredImage' },
];

async function publishedPosts({ featured = false, limit = 10, offset = 0, categoryId = null, tagId = null, authorId = null, q = null, excludeId = null } = {}) {
  const where = liveWhere();
  if (featured) where.is_featured = true;
  if (categoryId) where.category_id = categoryId;
  if (authorId) where.author_id = authorId;
  if (excludeId) where.id = { [Op.ne]: excludeId };
  if (q) where[Op.or] = [{ title: { [Op.like]: `%${q}%` } }, { excerpt: { [Op.like]: `%${q}%` } }, { content: { [Op.like]: `%${q}%` } }];
  const include = listInclude();
  if (tagId) include.push({ model: BlogTag, as: 'tags', where: { id: tagId }, through: { attributes: [] } });
  return BlogPost.findAll({ where, include, order: [['published_at', 'DESC'], ['id', 'DESC']], limit, offset, distinct: true });
}

async function countPublished({ categoryId = null, tagId = null, authorId = null, q = null } = {}) {
  const where = liveWhere();
  if (categoryId) where.category_id = categoryId;
  if (authorId) where.author_id = authorId;
  if (q) where[Op.or] = [{ title: { [Op.like]: `%${q}%` } }, { excerpt: { [Op.like]: `%${q}%` } }, { content: { [Op.like]: `%${q}%` } }];
  const include = tagId ? [{ model: BlogTag, as: 'tags', where: { id: tagId }, through: { attributes: [] } }] : [];
  return BlogPost.count({ where, include, distinct: true, col: 'id' });
}

async function related(post, limit = 3) {
  if (!post.show_related) return [];
  let posts = post.category_id ? await publishedPosts({ categoryId: post.category_id, limit, excludeId: post.id }) : [];
  if (posts.length < limit) {
    const more = await publishedPosts({ limit: limit + posts.length + 1, excludeId: post.id });
    const ids = new Set(posts.map((p) => p.id));
    posts = posts.concat(more.filter((p) => !ids.has(p.id))).slice(0, limit);
  }
  return posts;
}

async function syncTags(post, tagNames, t) {
  const names = [...new Set(String(tagNames || '').split(',').map((s) => plain(s)).filter(Boolean))].slice(0, 20);
  const tags = [];
  for (const name of names) {
    const slug = slugify(name);
    const [tag] = await BlogTag.findOrCreate({ where: { slug }, defaults: { name, slug }, transaction: t });
    tags.push(tag);
  }
  await post.setTags(tags, { transaction: t });
}

/**
 * Save a post from the admin form. `canPublish` = user may publish; otherwise the post stays a draft.
 */
async function save(post, body, user, canPublish) {
  const title = plain(body.title);
  if (!title) throw new AppError('Please give the article a title.', 422);
  const content = sanitizeRich(body.content);
  const gallery = String(body.gallery || '').split(',').map((x) => parseInt(x, 10)).filter((x) => x > 0);
  const data = {
    title,
    slug: await uniqueSlug(BlogPost, body.slug || title, post ? post.id : null),
    excerpt: plain(body.excerpt) || truncate(content, 220),
    content,
    featured_image_id: parseInt(body.featured_image_id, 10) || null,
    og_image_id: parseInt(body.og_image_id, 10) || null,
    gallery,
    category_id: parseInt(body.category_id, 10) || null,
    is_featured: !!body.is_featured,
    show_related: body.show_related !== undefined ? !!body.show_related : true,
    reading_time: parseInt(body.reading_time, 10) > 0 ? parseInt(body.reading_time, 10) : readingTime(content),
    seo_title: plain(body.seo_title) || null,
    seo_description: plain(body.seo_description) || null,
    canonical_url: plain(body.canonical_url) || null,
    og_title: plain(body.og_title) || null,
    og_description: plain(body.og_description) || null,
    robots: ['index,follow', 'noindex,follow', 'index,nofollow', 'noindex,nofollow'].includes(body.robots) ? body.robots : 'index,follow',
  };
  // "Email this post to blog subscribers" checkbox (only meaningful until the post has been sent).
  if (body._notify_field !== undefined && !(post && post.subscribers_notified_at)) data.notify_subscribers = !!body.notify_subscribers;
  if (canPublish && body.author_id) data.author_id = parseInt(body.author_id, 10) || (user && user.id);
  let status = ['draft', 'published', 'scheduled'].includes(body.status) ? body.status : 'draft';
  if (!canPublish && status !== 'draft') status = post && post.status !== 'draft' ? post.status : 'draft';
  data.status = status;
  if (status === 'published') data.published_at = post && post.published_at && post.status === 'published' ? post.published_at : new Date();
  if (status === 'scheduled') {
    const when = new Date(body.published_at);
    if (Number.isNaN(when.getTime())) throw new AppError('Choose a valid date and time to schedule publication.', 422);
    data.published_at = when;
  }
  return sequelize.transaction(async (t) => {
    let saved = post;
    if (saved) await saved.update(data, { transaction: t });
    else saved = await BlogPost.create({ ...data, author_id: data.author_id || (user ? user.id : null) }, { transaction: t });
    await syncTags(saved, body.tags, t);
    return saved;
  });
}

module.exports = { publishedPosts, countPublished, related, save, liveWhere, listInclude };
