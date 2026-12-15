'use strict';
const config = require('../config');
const models = require('../models');
const { sha256 } = require('../utils/helpers');

const { AnalyticsEvent, Enquiry, BlogPost, Subscription, Payment, FormSubmission, NewsletterSubscriber, sequelize, Op } = models;
const BOT = /bot|crawl|spider|slurp|facebookexternalhit|preview|monitor|curl|wget|python-requests|headless|lighthouse/i;

function device(ua) {
  if (/ipad|tablet/i.test(ua)) return 'tablet';
  if (/mobi|android|iphone/i.test(ua)) return 'mobile';
  return 'desktop';
}

/** Record a first-party event. No raw IPs or personal data are stored. */
async function track(req, type, extra = {}) {
  try {
    const ua = String(req.get('user-agent') || '');
    if (type === 'pageview' && (BOT.test(ua) || !ua)) return;
    if (req.session && req.session.userId && type === 'pageview') return; // don't count staff browsing
    const day = new Date().toISOString().slice(0, 10);
    let referrerHost = null;
    const ref = req.get('referer');
    if (ref) { try { const h = new URL(ref).host; if (h && h !== req.get('host')) referrerHost = h.slice(0, 191); } catch { /* ignore */ } }
    const q = req.query || {};
    const source = (q.utm_source && String(q.utm_source).slice(0, 100)) || (referrerHost ? referrerHost.replace(/^www\./, '') : 'direct');
    await AnalyticsEvent.create({
      type, path: (extra.path || req.path || '').slice(0, 500), entity_type: extra.entity_type || null, entity_id: extra.entity_id || null,
      referrer_host: referrerHost, source, medium: q.utm_medium ? String(q.utm_medium).slice(0, 100) : (referrerHost ? 'referral' : 'none'),
      campaign: q.utm_campaign ? String(q.utm_campaign).slice(0, 150) : null,
      session_hash: sha256(`${req.ip}|${ua}|${day}|${config.sessionSecret}`), device: device(ua),
    });
  } catch (e) { if (!config.isTest) console.error('[analytics]', e.message); }
}

function range(from, to) {
  const end = to ? new Date(`${to}T23:59:59.999Z`) : new Date();
  const start = from ? new Date(`${from}T00:00:00.000Z`) : new Date(end.getTime() - 29 * 86400000);
  start.setUTCHours(0, 0, 0, 0);
  return { start, end };
}

async function report(from, to) {
  const { start, end } = range(from, to);
  const between = { [Op.between]: [start, end] };
  const pv = { type: 'pageview', created_at: between };
  const [pageviews, visitorsRow, popular, sources, devices, daily, enquiries, enquiriesDaily, submissions, newsletter, subs, paySummary, blogTop] = await Promise.all([
    AnalyticsEvent.count({ where: pv }),
    AnalyticsEvent.findOne({ where: pv, attributes: [[sequelize.fn('COUNT', sequelize.fn('DISTINCT', sequelize.col('session_hash'))), 'n']], raw: true }),
    AnalyticsEvent.findAll({ where: pv, attributes: ['path', [sequelize.fn('COUNT', '*'), 'views']], group: ['path'], order: [[sequelize.literal('views'), 'DESC']], limit: 10, raw: true }),
    AnalyticsEvent.findAll({ where: pv, attributes: ['source', [sequelize.fn('COUNT', '*'), 'views']], group: ['source'], order: [[sequelize.literal('views'), 'DESC']], limit: 10, raw: true }),
    AnalyticsEvent.findAll({ where: pv, attributes: ['device', [sequelize.fn('COUNT', '*'), 'views']], group: ['device'], raw: true }),
    AnalyticsEvent.findAll({ where: pv, attributes: [[sequelize.fn('DATE', sequelize.col('created_at')), 'day'], [sequelize.fn('COUNT', '*'), 'views'], [sequelize.fn('COUNT', sequelize.fn('DISTINCT', sequelize.col('session_hash'))), 'visitors']], group: [sequelize.fn('DATE', sequelize.col('created_at'))], order: [[sequelize.literal('day'), 'ASC']], raw: true }),
    Enquiry.count({ where: { created_at: between } }),
    Enquiry.findAll({ where: { created_at: between }, attributes: [[sequelize.fn('DATE', sequelize.col('created_at')), 'day'], [sequelize.fn('COUNT', '*'), 'n']], group: [sequelize.fn('DATE', sequelize.col('created_at'))], raw: true }),
    FormSubmission.count({ where: { created_at: between } }),
    NewsletterSubscriber.count({ where: { created_at: between, status: 'subscribed' } }),
    Subscription.findAll({ where: { created_at: between }, attributes: ['status', [sequelize.fn('COUNT', '*'), 'n']], group: ['status'], raw: true }),
    Payment.findAll({ where: { created_at: between }, attributes: ['status', 'currency', [sequelize.fn('COUNT', '*'), 'n'], [sequelize.fn('SUM', sequelize.col('amount')), 'total']], group: ['status', 'currency'], raw: true }),
    AnalyticsEvent.findAll({ where: { ...pv, entity_type: 'blog_post' }, attributes: ['entity_id', [sequelize.fn('COUNT', '*'), 'views']], group: ['entity_id'], order: [[sequelize.literal('views'), 'DESC']], limit: 10, raw: true }),
  ]);
  const posts = blogTop.length ? await BlogPost.findAll({ where: { id: blogTop.map((b) => b.entity_id) }, attributes: ['id', 'title', 'slug'], paranoid: false }) : [];
  const postMap = Object.fromEntries(posts.map((p) => [p.id, p]));
  // fill daily series
  const days = [];
  const map = Object.fromEntries(daily.map((d) => [String(d.day).slice(0, 10), d]));
  const emap = Object.fromEntries(enquiriesDaily.map((d) => [String(d.day).slice(0, 10), Number(d.n)]));
  for (let t = new Date(start); t <= end; t = new Date(t.getTime() + 86400000)) {
    const k = t.toISOString().slice(0, 10);
    days.push({ day: k, views: Number(map[k] ? map[k].views : 0), visitors: Number(map[k] ? map[k].visitors : 0), enquiries: emap[k] || 0 });
  }
  const visitors = Number(visitorsRow ? visitorsRow.n : 0);
  return {
    from: start.toISOString().slice(0, 10), to: end.toISOString().slice(0, 10),
    pageviews, visitors, enquiries, submissions, newsletter,
    conversionRate: visitors ? ((enquiries / visitors) * 100).toFixed(1) : '0.0',
    popular: popular.map((p) => ({ path: p.path, views: Number(p.views) })),
    sources: sources.map((p) => ({ source: p.source, views: Number(p.views) })),
    devices: devices.map((p) => ({ device: p.device, views: Number(p.views) })),
    days,
    subscriptions: subs.map((s) => ({ status: s.status, n: Number(s.n) })),
    payments: paySummary.map((p) => ({ status: p.status, currency: p.currency, n: Number(p.n), total: Number(p.total || 0) })),
    blogTop: blogTop.map((b) => ({ id: b.entity_id, views: Number(b.views), title: postMap[b.entity_id] ? postMap[b.entity_id].title : `#${b.entity_id}`, slug: postMap[b.entity_id] ? postMap[b.entity_id].slug : '' })),
  };
}

module.exports = { track, report, range };
