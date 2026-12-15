'use strict';
const models = require('../../models');
const analytics = require('../../services/analyticsService');
const { plain } = require('../../utils/sanitize');
const { paginate, csv, STATUS_LABELS } = require('../../utils/helpers');
const { NotFoundError } = require('../../utils/errors');

const { Enquiry, Customer, Service, Page, BlogPost, Subscription, SubscriptionPlan, Payment, ChatConversation, Notification, AuditLog, User, NewsletterSubscriber, Op, sequelize } = models;

async function dashboard(req, res) {
  const can = (p) => req.user.can(p);
  const now = new Date();
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const d = {};
  const jobs = [];
  if (can('enquiries.view')) {
    jobs.push((async () => {
      d.enquiriesNew = await Enquiry.count({ where: { status: 'new' } });
      d.enquiriesMonth = await Enquiry.count({ where: { created_at: { [Op.gte]: monthStart } } });
      d.enquiriesOpen = await Enquiry.count({ where: { status: { [Op.notIn]: ['completed', 'cancelled'] } } });
      d.followUps = await Enquiry.findAll({ where: { follow_up_at: { [Op.lte]: new Date(now.getTime() + 2 * 86400000) }, status: { [Op.notIn]: ['completed', 'cancelled'] } }, include: [{ model: Customer, as: 'customer' }], order: [['follow_up_at', 'ASC']], limit: 6 });
      d.recentEnquiries = await Enquiry.findAll({ include: [{ model: Customer, as: 'customer' }, { model: Service, as: 'service', attributes: ['title', 'icon'] }], order: [['created_at', 'DESC']], limit: 6 });
      const byService = await Enquiry.findAll({ where: { created_at: { [Op.gte]: new Date(now.getTime() - 90 * 86400000) } }, attributes: ['service_id', [sequelize.fn('COUNT', '*'), 'n']], group: ['service_id'], raw: true });
      const svc = await Service.findAll({ attributes: ['id', 'title'] });
      const names = Object.fromEntries(svc.map((s) => [s.id, s.title]));
      d.byService = byService.map((r) => ({ label: names[r.service_id] || 'General', n: Number(r.n) })).sort((a, b) => b.n - a.n);
    })());
  }
  if (can('subscriptions.manage') || can('payments.view')) {
    jobs.push((async () => {
      d.activeSubs = await Subscription.count({ where: { status: { [Op.in]: ['active', 'trialing'] } } });
      d.revenueMonth = await Payment.findAll({ where: { status: 'success', paid_at: { [Op.gte]: monthStart } }, attributes: ['currency', [sequelize.fn('SUM', sequelize.col('amount')), 'total']], group: ['currency'], raw: true });
      d.recentPayments = await Payment.findAll({ include: [{ model: Customer, as: 'customer' }, { model: SubscriptionPlan, as: 'plan', paranoid: false }], order: [['created_at', 'DESC']], limit: 5 });
    })());
  }
  if (can('chat.manage')) jobs.push((async () => { d.openChats = await ChatConversation.count({ where: { status: { [Op.ne]: 'closed' }, unread_admin: { [Op.gt]: 0 } } }); })());
  if (can('pages.view')) jobs.push((async () => { d.pages = await Page.count(); d.drafts = await Page.count({ where: { [Op.or]: [{ status: 'draft' }, { has_unpublished_changes: true }] } }); })());
  if (can('blog.manage') || can('blog.author')) jobs.push((async () => { d.posts = await BlogPost.count({ where: { status: 'published' } }); d.postDrafts = await BlogPost.count({ where: { status: 'draft' } }); })());
  if (can('analytics.view')) jobs.push((async () => { d.report = await analytics.report(); })());
  if (can('newsletter.manage')) jobs.push((async () => { d.subscribers = await NewsletterSubscriber.count({ where: { status: 'subscribed' } }); })());
  await Promise.all(jobs);
  res.render('admin/dashboard', { title: 'Dashboard', d, useCharts: !!d.report, STATUS_LABELS });
}

async function analyticsPage(req, res) {
  const r = await analytics.report(req.query.from, req.query.to);
  if (req.query.format === 'csv') {
    res.set('Content-Type', 'text/csv; charset=utf-8').set('Content-Disposition', `attachment; filename="analytics-${r.from}-to-${r.to}.csv"`);
    return res.send(csv(r.days, [{ label: 'Date', key: 'day' }, { label: 'Page views', key: 'views' }, { label: 'Visitors (sessions)', key: 'visitors' }, { label: 'Enquiries', key: 'enquiries' }]));
  }
  res.render('admin/analytics', { title: 'Analytics', r, useCharts: true });
}

async function search(req, res) {
  const q = plain(req.query.q || '').slice(0, 100);
  const results = [];
  if (q.length >= 2) {
    const like = { [Op.like]: `%${q}%` };
    const can = (p) => req.user.can(p);
    if (can('pages.view')) (await Page.findAll({ where: { [Op.or]: [{ title: like }, { slug: like }] }, limit: 10 })).forEach((p) => results.push({ type: 'Page', title: p.title, sub: `/${p.slug}`, url: `/admin/pages/${p.id}/builder` }));
    if (can('blog.manage') || can('blog.author')) (await BlogPost.findAll({ where: { [Op.or]: [{ title: like }, { excerpt: like }] }, limit: 10 })).forEach((p) => results.push({ type: 'Blog post', title: p.title, sub: p.status, url: `/admin/blog/posts/${p.id}/edit` }));
    if (can('catalog.manage')) (await Service.findAll({ where: { title: like }, limit: 10 })).forEach((p) => results.push({ type: 'Service', title: p.title, sub: '', url: `/admin/r/services/${p.id}/edit` }));
    if (can('enquiries.view')) {
      (await Enquiry.findAll({ where: { [Op.or]: [{ reference: like }, { message: like }, { '$customer.name$': like }, { '$customer.email$': like }, { '$customer.phone$': like }] }, include: [{ model: Customer, as: 'customer' }], limit: 15, subQuery: false })).forEach((e) => results.push({ type: 'Enquiry', title: `${e.reference} — ${e.customer ? e.customer.name || e.customer.email : ''}`, sub: STATUS_LABELS[e.status], url: `/admin/enquiries/${e.id}` }));
    }
    if (can('subscriptions.manage')) (await Subscription.findAll({ where: { [Op.or]: [{ reference: like }, { '$customer.email$': like }] }, include: [{ model: Customer, as: 'customer' }], limit: 10, subQuery: false })).forEach((s) => results.push({ type: 'Subscription', title: s.reference, sub: s.customer ? s.customer.email : '', url: `/admin/subscriptions/${s.id}` }));
    if (can('payments.view')) (await Payment.findAll({ where: { reference: like }, limit: 10 })).forEach((p) => results.push({ type: 'Payment', title: p.reference, sub: p.status, url: `/admin/payments/${p.id}` }));
    if (can('users.manage')) (await User.findAll({ where: { [Op.or]: [{ name: like }, { email: like }] }, limit: 10 })).forEach((u) => results.push({ type: 'User', title: u.name, sub: u.email, url: `/admin/users/${u.id}/edit` }));
  }
  res.render('admin/search', { title: 'Search', q, searchQ: q, results });
}

async function notifications(req, res) {
  const tab = req.query.tab === 'email' && req.user.can('email.manage') ? 'email' : 'inbox';
  const where = tab === 'email' ? { channel: 'email' } : { channel: 'in_app', [Op.or]: [{ user_id: req.user.id }, { user_id: null }] };
  if (tab === 'email' && ['sent', 'failed', 'skipped', 'queued'].includes(req.query.status)) where.status = req.query.status;
  const total = await Notification.count({ where });
  const pg = paginate(req.query.page, 30, total);
  const rows = await Notification.findAll({ where, order: [['created_at', 'DESC']], limit: pg.perPage, offset: pg.offset });
  res.render('admin/notifications', { title: 'Notifications', rows, pg, tab, query: req.query });
}
async function openNotification(req, res) {
  const n = await Notification.findOne({ where: { id: req.params.id, channel: 'in_app', [Op.or]: [{ user_id: req.user.id }, { user_id: null }] } });
  if (!n) throw new NotFoundError();
  if (n.status === 'unread') await n.update({ status: 'read', read_at: new Date() });
  const link = n.link && n.link.startsWith('/admin') ? n.link : '/admin/notifications';
  res.redirect(link);
}
async function readAll(req, res) {
  await Notification.update({ status: 'read', read_at: new Date() }, { where: { channel: 'in_app', status: 'unread', [Op.or]: [{ user_id: req.user.id }, { user_id: null }] } });
  res.redirect(req.get('Referer') && req.get('Referer').includes('/admin') ? req.get('Referer') : '/admin');
}
async function retryEmail(req, res) {
  const n = await Notification.findOne({ where: { id: req.params.id, channel: 'email' } });
  if (!n) throw new NotFoundError();
  await require('../../services/mailService').deliver(n);
  req.flash(n.status === 'sent' ? 'success' : 'error', n.status === 'sent' ? 'Email re-sent.' : `Still failing: ${n.error || 'unknown error'}`);
  res.redirect('/admin/notifications?tab=email');
}

async function audit(req, res) {
  const where = {};
  if (req.query.action) where.action = plain(req.query.action);
  if (req.query.entity) where.entity_type = plain(req.query.entity);
  if (parseInt(req.query.user, 10)) where.user_id = parseInt(req.query.user, 10);
  const q = plain(req.query.q || '');
  if (q) where.description = { [Op.like]: `%${q}%` };
  const total = await AuditLog.count({ where });
  const pg = paginate(req.query.page, 50, total);
  const rows = await AuditLog.findAll({ where, include: [{ model: User, as: 'user', attributes: ['name', 'email'], paranoid: false }], order: [['created_at', 'DESC']], limit: pg.perPage, offset: pg.offset });
  const actions = (await AuditLog.findAll({ attributes: [[sequelize.fn('DISTINCT', sequelize.col('action')), 'action']], raw: true })).map((r) => r.action).sort();
  const entities = (await AuditLog.findAll({ attributes: [[sequelize.fn('DISTINCT', sequelize.col('entity_type')), 'e']], raw: true })).map((r) => r.e).filter(Boolean).sort();
  const users = await User.findAll({ attributes: ['id', 'name'], paranoid: false });
  res.render('admin/audit', { title: 'Audit log', rows, pg, actions, entities, users, query: req.query });
}

module.exports = { dashboard, analyticsPage, search, notifications, openNotification, readAll, retryEmail, audit };
