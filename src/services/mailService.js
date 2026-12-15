'use strict';
const nodemailer = require('nodemailer');
const config = require('../config');
const { EmailTemplate, Notification, Op } = require('../models');
const settings = require('./settingsService');
const { escapeHtml } = require('../utils/helpers');

let transporter = null;
let transporterKey = '';

function getTransport() {
  const key = JSON.stringify([config.mail.transport, config.mail.host, config.mail.port, config.mail.user]);
  if (transporter && key === transporterKey) return transporter;
  transporterKey = key;
  if (config.mail.transport === 'json' || config.mail.transport === 'log') transporter = nodemailer.createTransport({ jsonTransport: true });
  else if (config.mail.host) {
    transporter = nodemailer.createTransport({
      host: config.mail.host, port: config.mail.port, secure: config.mail.secure,
      auth: config.mail.user ? { user: config.mail.user, pass: config.mail.pass } : undefined,
    });
  } else transporter = null;
  return transporter;
}

function isConfigured() { return config.mail.transport !== 'smtp' || !!config.mail.host; }

/** Replace {{ placeholders }}; values are HTML-escaped unless the key ends with _html. */
function interpolate(str, vars, html = true) {
  return String(str || '').replace(/\{\{\s*([a-zA-Z0-9_.]+)\s*\}\}/g, (_, k) => {
    const v = k.split('.').reduce((o, p) => (o && o[p] !== undefined ? o[p] : ''), vars);
    if (k.endsWith('_html') || !html) return v === null || v === undefined ? '' : String(v);
    return escapeHtml(v);
  });
}

async function layout(bodyHtml) {
  const s = await settings.all();
  const name = escapeHtml(s['site.name']);
  return `<!doctype html><html><body style="margin:0;background:#f2f4f7;font-family:Segoe UI,Arial,sans-serif;color:#1c2b3a">
<table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px">
<table width="600" cellpadding="0" cellspacing="0" style="max-width:600px;background:#fff;border-radius:12px;overflow:hidden">
<tr><td style="background:${escapeHtml(s['theme.navy'])};padding:20px 28px;color:#fff;font-size:20px;font-weight:700">${name}</td></tr>
<tr><td style="padding:28px;font-size:15px;line-height:1.6">${bodyHtml}</td></tr>
<tr><td style="padding:16px 28px;background:#f8f6f0;font-size:12px;color:#8a95a3">${escapeHtml(s['site.legal_name'])} · ${escapeHtml(s['site.registration'])}</td></tr>
</table></td></tr></table></body></html>`;
}

async function deliver(notification) {
  const t = getTransport();
  if (!t) {
    await notification.update({ status: 'skipped', error: 'SMTP is not configured (set SMTP_HOST in .env).', attempts: notification.attempts + 1 });
    return notification;
  }
  try {
    const fromName = await settings.get('mail.from_name');
    const from = config.mail.from.includes('<') ? config.mail.from : `${fromName} <${config.mail.from}>`;
    const message = { from, to: notification.recipient, subject: notification.subject, html: await layout(notification.body) };
    const unsub = notification.meta && notification.meta.unsubscribe_url;
    if (unsub) {
      // RFC 2369 / RFC 8058: lets Gmail, Outlook etc. show a one-click "Unsubscribe" button.
      message.headers = { 'List-Unsubscribe': `<${unsub}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' };
    }
    const info = await t.sendMail(message);
    if (config.mail.transport === 'log' && !config.isTest) console.log(`[mail] (log transport) to=${notification.recipient} subject="${notification.subject}"`);
    await notification.update({ status: 'sent', sent_at: new Date(), attempts: notification.attempts + 1, error: null });
    module.exports.lastMessage = info && info.message ? JSON.parse(info.message) : info;
  } catch (e) {
    await notification.update({ status: 'failed', error: String(e.message).slice(0, 1000), attempts: notification.attempts + 1 });
  }
  return notification;
}

/** Send an email using an editable template from email_templates. */
async function sendTemplate(key, to, vars = {}) {
  const recipients = (Array.isArray(to) ? to : String(to || '').split(',')).map((x) => x.trim()).filter(Boolean);
  if (!recipients.length) return null;
  const tpl = await EmailTemplate.findOne({ where: { key } });
  const s = await settings.all();
  const ctx = { site_name: s['site.name'], site_url: config.appUrl, ...vars };
  const subject = tpl ? interpolate(tpl.subject, ctx, false) : `${s['site.name']} notification`;
  const body = tpl ? interpolate(tpl.body, ctx) : `<p>${escapeHtml(JSON.stringify(vars))}</p>`;
  const n = await Notification.create({ channel: 'email', type: key, recipient: recipients.join(', '), subject, body, status: 'queued' });
  return deliver(n);
}

async function adminRecipients() {
  const r = await settings.get('mail.admin_recipients', '');
  return r || (await settings.get('contact.email', ''));
}

/** In-app notification for the admin bell. */
async function notifyStaff(type, subject, link, userId = null) {
  return Notification.create({ channel: 'in_app', type, subject, link, user_id: userId, status: 'unread', recipient: userId ? null : 'staff' });
}

/** Retry failed/queued emails (called by the scheduler/cron). Queued blog newsletters are sent by newsletterService in batches. */
async function retryFailed() {
  const rows = await Notification.findAll({
    where: { channel: 'email', attempts: { [Op.lt]: 3 }, [Op.or]: [{ status: 'failed' }, { status: 'queued', type: { [Op.ne]: 'blog.new_post' } }] }, limit: 50,
  });
  for (const n of rows) await deliver(n);
  return rows.length;
}

module.exports = { sendTemplate, notifyStaff, adminRecipients, retryFailed, interpolate, isConfigured, deliver, layout, lastMessage: null };
