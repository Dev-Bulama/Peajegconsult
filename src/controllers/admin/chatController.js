'use strict';
const models = require('../../models');
const chat = require('../../services/chatService');
const mail = require('../../services/mailService');
const { NotFoundError } = require('../../utils/errors');

const { ChatConversation, User, Op } = models;

async function index(req, res) {
  const status = ['open', 'pending', 'closed'].includes(req.query.status) ? req.query.status : null;
  const where = status ? { status } : { status: { [Op.ne]: 'closed' } };
  if (req.query.mine) where.assigned_to = req.user.id;
  const rows = await ChatConversation.findAll({ where, include: [{ model: User, as: 'assignee', attributes: ['name'] }], order: [['last_message_at', 'DESC']], limit: 100 });
  const current = req.params.id ? await ChatConversation.findByPk(req.params.id, { include: [{ model: User, as: 'assignee', attributes: ['id', 'name'] }] }) : null;
  if (req.params.id && !current) throw new NotFoundError();
  const staff = await User.findAll({ where: { status: 'active' }, attributes: ['id', 'name'] });
  res.render('admin/chat', { title: 'Chat inbox', rows, current, staff, query: req.query });
}

async function poll(req, res) {
  const conv = await ChatConversation.findByPk(req.params.id);
  if (!conv) throw new NotFoundError();
  const messages = await chat.messagesSince(conv, req.query.after, 'staff');
  res.json({ messages, status: conv.status });
}

async function reply(req, res) {
  const msg = await chat.staffReply(req.params.id, req.user, req.body.body);
  const conv = await ChatConversation.findByPk(req.params.id);
  // If the visitor gave an email and is likely gone, an email copy keeps the conversation alive.
  if (req.body.email_copy && conv.visitor_email) {
    await mail.sendTemplate('chat.reply', conv.visitor_email, { name: conv.visitor_name || 'there', message: msg.body, staff: req.user.name });
  }
  if (req.xhr || (req.get('Accept') || '').includes('application/json')) return res.json({ ok: true, id: msg.id });
  res.redirect(`/admin/chat/${req.params.id}`);
}

async function update(req, res) {
  const conv = await ChatConversation.findByPk(req.params.id);
  if (!conv) throw new NotFoundError();
  const changes = {};
  if (['open', 'pending', 'closed'].includes(req.body.status)) changes.status = req.body.status;
  if (req.body.assigned_to !== undefined) changes.assigned_to = parseInt(req.body.assigned_to, 10) || null;
  await conv.update(changes);
  if (changes.status === 'closed') await models.ChatMessage.create({ conversation_id: conv.id, sender: 'system', body: 'This conversation was closed. Send a new message any time to reopen it.' });
  req.flash('success', 'Conversation updated.');
  res.redirect(`/admin/chat/${conv.id}`);
}

async function unreadCount(req, res) {
  const n = await ChatConversation.sum('unread_admin', { where: { status: { [Op.ne]: 'closed' } } });
  res.json({ unread: n || 0 });
}

module.exports = { index, poll, reply, update, unreadCount };
