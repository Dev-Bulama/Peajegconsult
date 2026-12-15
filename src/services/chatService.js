'use strict';
const models = require('../models');
const settings = require('./settingsService');
const mail = require('./mailService');
const { plain } = require('../utils/sanitize');
const { randomToken, sha256 } = require('../utils/helpers');
const { AppError, NotFoundError } = require('../utils/errors');

const { ChatConversation, ChatMessage, Customer, sequelize, Op } = models;

/** Is the business inside its configured chat hours right now? */
function isOnline(hours, now = new Date()) {
  if (!hours || !Array.isArray(hours.days)) return true;
  const tz = hours.timezone || 'Africa/Lagos';
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: tz, weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(now);
  const get = (t) => (parts.find((p) => p.type === t) || {}).value;
  const dayIdx = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(get('weekday'));
  const hm = `${get('hour')}:${get('minute')}`;
  return hours.days.map(Number).includes(dayIdx) && hm >= (hours.start || '00:00') && hm < (hours.end || '23:59');
}

async function byToken(token) {
  if (!token || String(token).length < 20) return null;
  return ChatConversation.findOne({ where: { visitor_token_hash: sha256(token) } });
}

async function start({ name, email, phone, message, pageUrl }) {
  const n = plain(name); const e = plain(email).toLowerCase(); const m = plain(message);
  if (!n) throw new AppError('Please tell us your name.', 422, { name: 'Required' });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e)) throw new AppError('Please enter a valid email so we can reply.', 422, { email: 'Invalid email' });
  if (!m) throw new AppError('Please type a message.', 422, { message: 'Required' });
  const token = randomToken(24);
  const s = await settings.all();
  const conv = await sequelize.transaction(async (t) => {
    let customer = await Customer.findOne({ where: { email: e }, transaction: t });
    if (!customer) customer = await Customer.create({ email: e, name: n, phone: plain(phone) || null }, { transaction: t });
    const c = await ChatConversation.create({ visitor_token_hash: sha256(token), visitor_name: n, visitor_email: e, visitor_phone: plain(phone) || null, customer_id: customer.id, status: 'open', unread_admin: 1, last_message_at: new Date(), page_url: plain(pageUrl).slice(0, 500) }, { transaction: t });
    if (s['chat.welcome']) await ChatMessage.create({ conversation_id: c.id, sender: 'system', body: s['chat.welcome'] }, { transaction: t });
    await ChatMessage.create({ conversation_id: c.id, sender: 'visitor', body: m.slice(0, 4000) }, { transaction: t });
    if (!isOnline(s['chat.hours'])) await ChatMessage.create({ conversation_id: c.id, sender: 'system', body: s['chat.offline_message'] }, { transaction: t });
    return c;
  });
  await mail.notifyStaff('chat', `New chat from ${n}`, `/admin/chat/${conv.id}`);
  await mail.sendTemplate('chat.new_message', await mail.adminRecipients(), { name: n, email: e, message: m, admin_url: `/admin/chat/${conv.id}` });
  return { token, conversation: conv };
}

async function visitorSend(conv, body) {
  const b = plain(body).slice(0, 4000);
  if (!b) throw new AppError('Empty message', 422);
  if (conv.status === 'closed') await conv.update({ status: 'open' });
  const msg = await ChatMessage.create({ conversation_id: conv.id, sender: 'visitor', body: b });
  await conv.update({ unread_admin: conv.unread_admin + 1, last_message_at: new Date() });
  return msg;
}

async function messagesSince(conv, afterId = 0, forWhom = 'visitor') {
  const msgs = await ChatMessage.findAll({ where: { conversation_id: conv.id, id: { [Op.gt]: Number(afterId) || 0 } }, order: [['id', 'ASC']], limit: 200, include: [{ model: models.User, as: 'user', attributes: ['id', 'name'] }] });
  if (forWhom === 'visitor' && conv.unread_visitor) await conv.update({ unread_visitor: 0 });
  if (forWhom === 'staff' && conv.unread_admin) await conv.update({ unread_admin: 0 });
  return msgs.map((m) => ({ id: m.id, sender: m.sender, body: m.body, at: m.created_at, staff: m.user ? m.user.name.split(' ')[0] : null }));
}

async function staffReply(convId, user, body) {
  const conv = await ChatConversation.findByPk(convId);
  if (!conv) throw new NotFoundError('Conversation not found');
  const b = plain(body).slice(0, 4000);
  if (!b) throw new AppError('Empty message', 422);
  const msg = await ChatMessage.create({ conversation_id: conv.id, sender: 'staff', user_id: user.id, body: b });
  await conv.update({ unread_visitor: conv.unread_visitor + 1, last_message_at: new Date(), status: conv.status === 'closed' ? 'open' : conv.status, assigned_to: conv.assigned_to || user.id });
  return msg;
}

module.exports = { isOnline, byToken, start, visitorSend, messagesSince, staffReply };
