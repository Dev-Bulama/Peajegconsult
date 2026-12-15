'use strict';
/**
 * Blog email subscriptions.
 *
 *  - Visitors subscribe with their email. With double opt-in (default, recommended under the NDPR/GDPR)
 *    they must click a confirmation link before they receive anything.
 *  - When a blog post goes live (published now, or a scheduled post reaching its date) every confirmed
 *    subscriber is emailed once. Emails are queued as notifications and sent in small batches so a large
 *    list does not exceed the hosting provider's SMTP sending limits.
 *  - Every email carries a personal unsubscribe link (and List-Unsubscribe headers for one-click
 *    unsubscribe in Gmail / Outlook).
 */
const config = require('../config');
const models = require('../models');
const settings = require('./settingsService');
const mail = require('./mailService');
const { randomToken, truncate, escapeHtml } = require('../utils/helpers');
const { plain } = require('../utils/sanitize');

const { NewsletterSubscriber, BlogPost, Notification, Op } = models;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const NEW_POST = 'blog.new_post';

const unsubscribeUrl = (sub) => `${config.appUrl}/newsletter/unsubscribe/${sub.token}`;
const confirmUrl = (sub) => `${config.appUrl}/newsletter/confirm/${sub.confirm_token}`;

/**
 * Subscribe an email address. Returns { status, message } where status is
 * 'pending' (confirmation email sent), 'subscribed' or 'already'.
 */
async function subscribe({ email, name = null, source = null, ip = null }) {
  email = String(email || '').trim().toLowerCase().slice(0, 191);
  if (!EMAIL_RE.test(email)) {
    const err = new Error('Please enter a valid email address.'); err.status = 422; err.details = { email: 'Invalid email' }; throw err;
  }
  const doubleOptIn = (await settings.get('newsletter.double_opt_in', true)) !== false;
  let sub = await NewsletterSubscriber.findOne({ where: { email } });
  if (sub && sub.status === 'subscribed') return { status: 'already', subscriber: sub };

  const data = {
    name: name ? String(name).slice(0, 150) : (sub ? sub.name : null),
    source: source ? String(source).slice(0, 150) : (sub ? sub.source : null),
    consent_ip: ip ? String(ip).slice(0, 64) : null,
    consent_at: new Date(),
    status: doubleOptIn ? 'pending' : 'subscribed',
    confirm_token: doubleOptIn ? randomToken(24) : null,
    confirmed_at: doubleOptIn ? null : new Date(),
    unsubscribed_at: null,
  };
  if (sub) await sub.update(data);
  else sub = await NewsletterSubscriber.create({ email, token: randomToken(24), ...data });

  if (doubleOptIn) {
    await mail.sendTemplate('newsletter.confirm', sub.email, { name: sub.name || 'there', confirm_url: confirmUrl(sub) });
  } else {
    await welcome(sub);
  }
  return { status: sub.status, subscriber: sub };
}

async function welcome(sub) {
  await mail.sendTemplate('newsletter.welcome', sub.email, { name: sub.name || 'there', blog_url: `${config.appUrl}/blog`, unsubscribe_url: unsubscribeUrl(sub) });
  await mail.notifyStaff('newsletter', `New blog subscriber: ${sub.email}`, '/admin/subscribers');
}

/** Confirm a pending subscription from the emailed link. Returns the subscriber or null. */
async function confirm(token) {
  if (!token || String(token).length < 16) return null;
  const sub = await NewsletterSubscriber.findOne({ where: { confirm_token: String(token) } });
  if (!sub) return null;
  if (sub.status !== 'subscribed') {
    await sub.update({ status: 'subscribed', confirmed_at: new Date(), confirm_token: null, unsubscribed_at: null });
    await welcome(sub);
  }
  return sub;
}

async function findByToken(token) {
  if (!token || String(token).length < 16) return null;
  return NewsletterSubscriber.findOne({ where: { token: String(token) } });
}

async function unsubscribe(token) {
  const sub = await findByToken(token);
  if (sub && sub.status !== 'unsubscribed') {
    await sub.update({ status: 'unsubscribed', unsubscribed_at: new Date(), confirm_token: null });
    // Drop any emails still waiting in the queue for this person.
    await Notification.update({ status: 'cancelled' }, { where: { channel: 'email', type: NEW_POST, recipient: sub.email, status: 'queued' } });
  }
  return sub;
}

const isLive = (post) => ['published', 'scheduled'].includes(post.status) && post.published_at && new Date(post.published_at) <= new Date();

/**
 * Queue the "new blog post" email for every confirmed subscriber. Safe to call repeatedly:
 * a post is only ever sent once (guarded by an atomic update of subscribers_notified_at).
 * Returns the number of emails queued.
 */
async function queuePost(post) {
  if (!post || !post.notify_subscribers || post.subscribers_notified_at || !isLive(post)) return 0;
  const [claimed] = await BlogPost.update({ subscribers_notified_at: new Date() }, { where: { id: post.id, subscribers_notified_at: null } });
  if (!claimed) return 0;

  const full = await BlogPost.findByPk(post.id, { include: [{ model: models.Media, as: 'featuredImage' }, { model: models.User, as: 'author', attributes: ['name'] }] });
  const s = await settings.all();
  const tpl = await models.EmailTemplate.findOne({ where: { key: NEW_POST } });
  const postUrl = `${config.appUrl}/blog/${full.slug}`;
  const excerpt = truncate(full.excerpt || plain(full.content || ''), 300);
  const imageUrl = full.featuredImage ? require('./mediaService').url(full.featuredImage, 'large') : '';
  const base = {
    site_name: s['site.name'], site_url: config.appUrl, post_title: full.title, post_excerpt: excerpt, post_url: postUrl,
    author_name: full.author ? full.author.name : s['site.name'],
    post_image_html: imageUrl ? `<p><a href="${escapeHtml(postUrl)}"><img src="${escapeHtml(/^https?:/.test(imageUrl) ? imageUrl : config.appUrl + imageUrl)}" alt="" style="max-width:100%;border-radius:8px"></a></p>` : '',
  };

  let queued = 0; let lastId = 0;
  for (;;) {
    const subs = await NewsletterSubscriber.findAll({ where: { status: 'subscribed', id: { [Op.gt]: lastId } }, order: [['id', 'ASC']], limit: 500 });
    if (!subs.length) break;
    const rows = subs.map((sub) => {
      const vars = { ...base, name: sub.name || 'there', unsubscribe_url: unsubscribeUrl(sub) };
      return {
        channel: 'email', type: NEW_POST, recipient: sub.email, status: 'queued', attempts: 0,
        subject: tpl ? mail.interpolate(tpl.subject, vars, false) : `New on ${s['site.name']}: ${full.title}`,
        body: tpl ? mail.interpolate(tpl.body, vars) : `<p><a href="${escapeHtml(postUrl)}">${escapeHtml(full.title)}</a></p>`,
        link: `/admin/blog/posts/${full.id}/edit`,
        meta: { post_id: full.id, subscriber_id: sub.id, unsubscribe_url: unsubscribeUrl(sub) },
      };
    });
    await Notification.bulkCreate(rows);
    queued += rows.length; lastId = subs[subs.length - 1].id;
  }
  await full.update({ subscribers_notified_at: new Date(), subscribers_notified_count: queued });
  if (queued) await mail.notifyStaff('newsletter', `"${full.title}" is being emailed to ${queued} subscriber${queued === 1 ? '' : 's'}`, `/admin/blog/posts/${full.id}/edit`);
  // Start sending straight away; the scheduler / cron job sends any remaining batches.
  if (!config.isTest) setImmediate(() => sendQueued().catch((e) => console.error('[newsletter]', e.message)));
  return queued;
}

/** Find posts that went live (e.g. scheduled ones) but have not been emailed yet. Only recent posts, to avoid surprise blasts. */
async function queueDuePosts() {
  const since = new Date(Date.now() - 3 * 86400000);
  const posts = await BlogPost.findAll({
    where: { notify_subscribers: true, subscribers_notified_at: null, status: { [Op.in]: ['published', 'scheduled'] }, published_at: { [Op.lte]: new Date(), [Op.gte]: since } },
  });
  let n = 0;
  for (const p of posts) n += await queuePost(p);
  return n;
}

let sending = false;
/** Send the next batch of queued newsletter emails (batch size from settings, default 40 per run). */
async function sendQueued(limit) {
  if (sending) return 0;
  sending = true;
  try {
    const batch = limit || Math.max(1, Math.min(500, Number(await settings.get('newsletter.batch_size', 40)) || 40));
    const rows = await Notification.findAll({ where: { channel: 'email', type: NEW_POST, status: 'queued' }, order: [['id', 'ASC']], limit: batch });
    for (const n of rows) await mail.deliver(n);
    return rows.length;
  } finally { sending = false; }
}

async function stats() {
  const rows = await NewsletterSubscriber.findAll({ attributes: ['status', [models.sequelize.fn('COUNT', '*'), 'n']], group: ['status'], raw: true });
  const out = { subscribed: 0, pending: 0, unsubscribed: 0 };
  for (const r of rows) out[r.status] = Number(r.n);
  out.queued = await Notification.count({ where: { channel: 'email', type: NEW_POST, status: 'queued' } });
  return out;
}

module.exports = { subscribe, confirm, unsubscribe, findByToken, queuePost, queueDuePosts, sendQueued, stats, unsubscribeUrl, NEW_POST, EMAIL_RE };
