'use strict';
const models = require('../../models');
const audit = require('../../services/auditService');
const mail = require('../../services/mailService');
const { plain } = require('../../utils/sanitize');
const { paginate, csv, STATUS_LABELS } = require('../../utils/helpers');
const { NotFoundError } = require('../../utils/errors');

const { Enquiry, EnquiryNote, Customer, Service, User, FormSubmission, Form, NewsletterSubscriber, Op } = models;
const STATUSES = Object.keys(STATUS_LABELS);

function buildWhere(q) {
  const where = {};
  if (STATUSES.includes(q.status)) where.status = q.status;
  if (parseInt(q.service, 10)) where.service_id = parseInt(q.service, 10);
  if (q.assigned === 'me' && q._userId) where.assigned_to = q._userId;
  else if (q.assigned === 'none') where.assigned_to = null;
  else if (parseInt(q.assigned, 10)) where.assigned_to = parseInt(q.assigned, 10);
  if (q.from || q.to) {
    where.created_at = {};
    if (q.from && !Number.isNaN(Date.parse(q.from))) where.created_at[Op.gte] = new Date(`${q.from}T00:00:00Z`);
    if (q.to && !Number.isNaN(Date.parse(q.to))) where.created_at[Op.lte] = new Date(`${q.to}T23:59:59Z`);
  }
  if (q.followup === 'due') where.follow_up_at = { [Op.lte]: new Date() };
  const search = plain(q.q || '').slice(0, 100);
  if (search) where[Op.or] = [{ reference: { [Op.like]: `%${search}%` } }, { message: { [Op.like]: `%${search}%` } }, { destination: { [Op.like]: `%${search}%` } }, { '$customer.name$': { [Op.like]: `%${search}%` } }, { '$customer.email$': { [Op.like]: `%${search}%` } }, { '$customer.phone$': { [Op.like]: `%${search}%` } }];
  return where;
}
const include = () => [{ model: Customer, as: 'customer' }, { model: Service, as: 'service', attributes: ['id', 'title', 'icon'] }, { model: User, as: 'assignee', attributes: ['id', 'name'] }];

async function index(req, res) {
  const where = buildWhere({ ...req.query, _userId: req.user.id });
  const total = await Enquiry.count({ where, include: include(), distinct: true });
  const pg = paginate(req.query.page, 25, total);
  const rows = await Enquiry.findAll({ where, include: include(), order: [['created_at', 'DESC']], limit: pg.perPage, offset: pg.offset, subQuery: false });
  const counts = Object.fromEntries((await Enquiry.findAll({ attributes: ['status', [models.sequelize.fn('COUNT', '*'), 'n']], group: ['status'], raw: true })).map((r) => [r.status, Number(r.n)]));
  const services = await Service.findAll({ attributes: ['id', 'title'], order: [['sort_order', 'ASC']] });
  const staff = await User.findAll({ where: { status: 'active' }, attributes: ['id', 'name'], order: [['name', 'ASC']] });
  res.render('admin/enquiries-list', { title: 'Enquiries', rows, pg, counts, services, staff, query: req.query, STATUS_LABELS });
}

async function exportCsv(req, res) {
  const where = buildWhere({ ...req.query, _userId: req.user.id });
  const rows = await Enquiry.findAll({ where, include: include(), order: [['created_at', 'DESC']], subQuery: false });
  await audit.log(req, 'export', 'Enquiry', null, `Exported ${rows.length} enquiries to CSV`);
  res.set('Content-Type', 'text/csv; charset=utf-8').set('Content-Disposition', `attachment; filename="enquiries-${new Date().toISOString().slice(0, 10)}.csv"`);
  res.send(csv(rows, [
    { label: 'Reference', key: 'reference' }, { label: 'Date', value: (r) => r.created_at }, { label: 'Name', value: (r) => (r.customer ? r.customer.name : '') },
    { label: 'Email', value: (r) => (r.customer ? r.customer.email : '') }, { label: 'Phone', value: (r) => (r.customer ? r.customer.phone : '') },
    { label: 'Service', value: (r) => (r.service ? r.service.title : r.type) }, { label: 'Destination', key: 'destination' }, { label: 'Status', value: (r) => STATUS_LABELS[r.status] },
    { label: 'Assigned to', value: (r) => (r.assignee ? r.assignee.name : '') }, { label: 'Follow-up', value: (r) => r.follow_up_at }, { label: 'Message', key: 'message' }, { label: 'Source', key: 'source' },
  ]));
}

async function show(req, res) {
  const e = await Enquiry.findByPk(req.params.id, { include: [...include(), { model: FormSubmission, as: 'submission', include: [{ model: Form, as: 'form', include: [{ model: models.FormField, as: 'fields' }] }] }, { model: EnquiryNote, as: 'notes', include: [{ model: User, as: 'user', attributes: ['name'] }] }], order: [[{ model: EnquiryNote, as: 'notes' }, 'created_at', 'DESC']] });
  if (!e) throw new NotFoundError();
  const history = e.customer ? await Enquiry.findAll({ where: { customer_id: e.customer_id, id: { [Op.ne]: e.id } }, order: [['created_at', 'DESC']], limit: 10 }) : [];
  const staff = await User.findAll({ where: { status: 'active' }, attributes: ['id', 'name'], order: [['name', 'ASC']] });
  const services = await Service.findAll({ attributes: ['id', 'title'], order: [['sort_order', 'ASC']] });
  res.render('admin/enquiry-show', { title: `Enquiry ${e.reference}`, e, history, staff, services, STATUS_LABELS });
}

async function update(req, res) {
  const e = await Enquiry.findByPk(req.params.id, { include: [{ model: Customer, as: 'customer' }] });
  if (!e) throw new NotFoundError();
  const changes = {}; const notes = [];
  if (STATUSES.includes(req.body.status) && req.body.status !== e.status) { changes.status = req.body.status; notes.push(`Status changed from ${STATUS_LABELS[e.status]} to ${STATUS_LABELS[req.body.status]}`); }
  if (req.body.assigned_to !== undefined) {
    const a = parseInt(req.body.assigned_to, 10) || null;
    if (a !== e.assigned_to) {
      changes.assigned_to = a;
      const u = a ? await User.findByPk(a) : null;
      notes.push(u ? `Assigned to ${u.name}` : 'Unassigned');
      if (u && u.id !== req.user.id) await mail.notifyStaff('assignment', `Enquiry ${e.reference} was assigned to you`, `/admin/enquiries/${e.id}`, u.id);
    }
  }
  if (req.body.follow_up_at !== undefined) { const d = req.body.follow_up_at ? new Date(req.body.follow_up_at) : null; changes.follow_up_at = d && !Number.isNaN(d.getTime()) ? d : null; }
  if (req.body.priority && ['low', 'normal', 'high'].includes(req.body.priority)) changes.priority = req.body.priority;
  if (req.body.service_id !== undefined) changes.service_id = parseInt(req.body.service_id, 10) || null;
  await e.update(changes);
  for (const n of notes) await EnquiryNote.create({ enquiry_id: e.id, user_id: req.user.id, type: 'status', body: n });
  if (changes.status && e.customer && req.body.notify_customer) {
    await mail.sendTemplate('enquiry.status', e.customer.email, { name: e.customer.name || 'there', reference: e.reference, status: STATUS_LABELS[changes.status] });
  }
  await audit.log(req, 'update', 'Enquiry', e.id, `Updated enquiry ${e.reference}: ${notes.join('; ') || 'details'}`);
  req.flash('success', 'Enquiry updated.');
  res.redirect(`/admin/enquiries/${e.id}`);
}

async function addNote(req, res) {
  const e = await Enquiry.findByPk(req.params.id);
  if (!e) throw new NotFoundError();
  const body = plain(req.body.body);
  if (body) {
    const type = ['note', 'call', 'email', 'whatsapp', 'meeting'].includes(req.body.type) ? req.body.type : 'note';
    await EnquiryNote.create({ enquiry_id: e.id, user_id: req.user.id, type, body });
    if (type !== 'note') await e.update({ last_contacted_at: new Date(), status: e.status === 'new' ? 'contacted' : e.status });
  }
  req.flash('success', 'Note added.');
  res.redirect(`/admin/enquiries/${e.id}#notes`);
}

async function destroy(req, res) {
  const e = await Enquiry.findByPk(req.params.id);
  if (!e) throw new NotFoundError();
  await e.destroy();
  await audit.log(req, 'delete', 'Enquiry', e.id, `Deleted enquiry ${e.reference}`);
  req.flash('success', `Enquiry ${e.reference} deleted.`);
  res.redirect('/admin/enquiries');
}

/* Newsletter */
async function newsletter(req, res) {
  const where = {};
  const q = plain(req.query.q || '');
  if (q) where.email = { [Op.like]: `%${q}%` };
  if (['subscribed', 'unsubscribed'].includes(req.query.status)) where.status = req.query.status;
  if (req.query.format === 'csv') {
    const all = await NewsletterSubscriber.findAll({ where, order: [['created_at', 'DESC']] });
    res.set('Content-Type', 'text/csv; charset=utf-8').set('Content-Disposition', 'attachment; filename="newsletter-subscribers.csv"');
    return res.send(csv(all, [{ label: 'Email', key: 'email' }, { label: 'Name', key: 'name' }, { label: 'Status', key: 'status' }, { label: 'Source', key: 'source' }, { label: 'Subscribed', value: (r) => r.created_at }]));
  }
  const total = await NewsletterSubscriber.count({ where });
  const pg = paginate(req.query.page, 50, total);
  const rows = await NewsletterSubscriber.findAll({ where, order: [['created_at', 'DESC']], limit: pg.perPage, offset: pg.offset });
  res.render('admin/newsletter', { title: 'Newsletter subscribers', rows, pg, q, query: req.query });
}
async function newsletterDelete(req, res) {
  await NewsletterSubscriber.destroy({ where: { id: req.params.id } });
  req.flash('success', 'Subscriber removed.');
  res.redirect('/admin/newsletter');
}

module.exports = { index, exportCsv, show, update, addNote, destroy, newsletter, newsletterDelete };
