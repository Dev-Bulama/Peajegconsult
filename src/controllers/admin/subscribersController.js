'use strict';
/** Admin → Blog → Subscribers: blog email subscription list, manual add, CSV export and send history. */
const models = require('../../models');
const audit = require('../../services/auditService');
const newsletter = require('../../services/newsletterService');
const mail = require('../../services/mailService');
const { plain } = require('../../utils/sanitize');
const { paginate, csv, randomToken } = require('../../utils/helpers');
const { NotFoundError, ValidationError } = require('../../utils/errors');

const { NewsletterSubscriber, BlogPost, Notification, sequelize, Op } = models;
const STATUSES = ['subscribed', 'pending', 'unsubscribed'];

function filters(req) {
  const where = {};
  const q = plain(req.query.q || '');
  if (q) where[Op.or] = [{ email: { [Op.like]: `%${q}%` } }, { name: { [Op.like]: `%${q}%` } }];
  if (STATUSES.includes(req.query.status)) where.status = req.query.status;
  return { where, q };
}

async function sendHistory() {
  const posts = await BlogPost.findAll({ where: { subscribers_notified_at: { [Op.ne]: null } }, order: [['subscribers_notified_at', 'DESC']], limit: 10, attributes: ['id', 'title', 'slug', 'subscribers_notified_at', 'subscribers_notified_count'] });
  if (!posts.length) return [];
  const links = posts.map((p) => `/admin/blog/posts/${p.id}/edit`);
  const rows = await Notification.findAll({
    where: { channel: 'email', type: newsletter.NEW_POST, link: { [Op.in]: links } },
    attributes: ['link', 'status', [sequelize.fn('COUNT', '*'), 'n']], group: ['link', 'status'], raw: true,
  });
  return posts.map((p) => {
    const counts = { sent: 0, queued: 0, failed: 0, skipped: 0, cancelled: 0 };
    for (const r of rows) if (r.link === `/admin/blog/posts/${p.id}/edit`) counts[r.status] = Number(r.n);
    return { post: p, counts };
  });
}

async function index(req, res) {
  const { where, q } = filters(req);
  if (req.query.format === 'csv') {
    const all = await NewsletterSubscriber.findAll({ where, order: [['created_at', 'DESC']] });
    res.set('Content-Type', 'text/csv; charset=utf-8').set('Content-Disposition', `attachment; filename="blog-subscribers-${new Date().toISOString().slice(0, 10)}.csv"`);
    await audit.log(req, 'export', 'NewsletterSubscriber', null, `Exported ${all.length} blog subscribers`);
    return res.send(csv(all, [
      { label: 'Email', key: 'email' }, { label: 'Name', key: 'name' }, { label: 'Status', key: 'status' }, { label: 'Source', key: 'source' },
      { label: 'Signed up', value: (r) => r.created_at }, { label: 'Confirmed', value: (r) => r.confirmed_at || '' }, { label: 'Unsubscribed', value: (r) => r.unsubscribed_at || '' },
    ]));
  }
  const total = await NewsletterSubscriber.count({ where });
  const pg = paginate(req.query.page, 50, total);
  const rows = await NewsletterSubscriber.findAll({ where, order: [['created_at', 'DESC']], limit: pg.perPage, offset: pg.offset });
  res.render('admin/subscribers', {
    title: 'Blog subscribers', rows, pg, q, query: req.query, stats: await newsletter.stats(), history: await sendHistory(),
    mailReady: mail.isConfigured(), doubleOptIn: (await require('../../services/settingsService').get('newsletter.double_opt_in', true)) !== false,
  });
}

/** Staff add someone who has asked to subscribe (e.g. at an event). They still confirm by email unless consent is recorded. */
async function create(req, res) {
  const email = plain(req.body.email).toLowerCase();
  if (!newsletter.EMAIL_RE.test(email)) throw new ValidationError('Enter a valid email address.', { email: 'Invalid email' });
  const name = plain(req.body.name) || null;
  const consentGiven = !!req.body.consent_confirmed;
  let sub = await NewsletterSubscriber.findOne({ where: { email } });
  if (sub && sub.status === 'subscribed') { req.flash('success', `${email} is already subscribed.`); return res.redirect('/admin/subscribers'); }
  if (consentGiven) {
    const data = { name: name || (sub && sub.name), status: 'subscribed', confirmed_at: new Date(), confirm_token: null, unsubscribed_at: null, consent_at: new Date(), source: `Added by ${req.user.name}` };
    if (sub) await sub.update(data); else sub = await NewsletterSubscriber.create({ email, token: randomToken(24), ...data });
    req.flash('success', `${email} added as a subscriber.`);
  } else {
    const r = await newsletter.subscribe({ email, name, source: `Added by ${req.user.name}` });
    sub = r.subscriber;
    req.flash('success', r.status === 'pending' ? `Confirmation email sent to ${email}. They will be added once they click the link.` : `${email} added as a subscriber.`);
  }
  await audit.log(req, 'create', 'NewsletterSubscriber', sub.id, `Added blog subscriber ${email}${consentGiven ? ' (consent recorded by staff)' : ''}`);
  res.redirect('/admin/subscribers');
}

async function load(req) {
  const sub = await NewsletterSubscriber.findByPk(req.params.id);
  if (!sub) throw new NotFoundError();
  return sub;
}

async function unsubscribe(req, res) {
  const sub = await load(req);
  await newsletter.unsubscribe(sub.token);
  await audit.log(req, 'update', 'NewsletterSubscriber', sub.id, `Unsubscribed ${sub.email}`);
  req.flash('success', `${sub.email} unsubscribed.`);
  res.redirect(req.get('referer') || '/admin/subscribers');
}

async function resend(req, res) {
  const sub = await load(req);
  if (sub.status !== 'pending') { req.flash('success', 'Only pending subscribers need a confirmation email.'); return res.redirect('/admin/subscribers'); }
  await newsletter.subscribe({ email: sub.email, name: sub.name, source: sub.source });
  req.flash('success', `Confirmation email re-sent to ${sub.email}.`);
  res.redirect('/admin/subscribers?status=pending');
}

async function destroy(req, res) {
  const sub = await load(req);
  await Notification.update({ status: 'cancelled' }, { where: { channel: 'email', type: newsletter.NEW_POST, recipient: sub.email, status: 'queued' } });
  await sub.destroy();
  await audit.log(req, 'delete', 'NewsletterSubscriber', sub.id, `Deleted blog subscriber ${sub.email}`);
  req.flash('success', 'Subscriber deleted.');
  res.redirect('/admin/subscribers');
}

/** Push the next batch now instead of waiting for the scheduler. */
async function sendNow(req, res) {
  const n = await newsletter.sendQueued();
  req.flash('success', n ? `Sent a batch of ${n} email(s). Remaining emails go out automatically every few minutes.` : 'Nothing waiting to be sent.');
  res.redirect('/admin/subscribers');
}

module.exports = { index, create, unsubscribe, resend, destroy, sendNow };
