'use strict';
/** Admin: consultation bookings and free-download leads. */
const models = require('../../models');
const booking = require('../../services/bookingService');
const audit = require('../../services/auditService');
const { paginate, csv } = require('../../utils/helpers');
const { plain } = require('../../utils/sanitize');
const { NotFoundError, AppError } = require('../../utils/errors');

const { Appointment, Enquiry, Service, ResourceDownload, Resource, Op } = models;

/* ---------------- Bookings ---------------- */

async function appointments(req, res) {
  const o = await booking.options();
  const view = ['upcoming', 'past', 'cancelled', 'all'].includes(req.query.view) ? req.query.view : 'upcoming';
  const q = plain(req.query.q || '').slice(0, 100);
  const now = new Date();
  const where = {};
  if (view === 'upcoming') Object.assign(where, { status: { [Op.in]: ['confirmed', 'pending_payment'] }, ends_at: { [Op.gte]: now } });
  if (view === 'past') Object.assign(where, { status: { [Op.in]: ['confirmed', 'completed', 'no_show'] }, ends_at: { [Op.lt]: now } });
  if (view === 'cancelled') where.status = 'cancelled';
  if (q) where[Op.or] = [{ name: { [Op.like]: `%${q}%` } }, { email: { [Op.like]: `%${q}%` } }, { phone: { [Op.like]: `%${q}%` } }, { reference: { [Op.like]: `%${q}%` } }];
  const total = await Appointment.count({ where });
  const pg = paginate(req.query.page, 50, total);
  const rows = await Appointment.findAll({ where, order: [['starts_at', view === 'upcoming' ? 'ASC' : 'DESC']], limit: pg.perPage, offset: pg.offset, include: [{ model: Enquiry, as: 'enquiry', attributes: ['id', 'reference'] }] });
  // Group by day in the business time zone for an agenda view.
  const groups = [];
  for (const a of rows) {
    const day = booking.fmt(new Date(a.starts_at), o.tz, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    if (!groups.length || groups[groups.length - 1].day !== day) groups.push({ day, items: [] });
    groups[groups.length - 1].items.push({ a, time: booking.fmt(new Date(a.starts_at), o.tz, { hour: 'numeric', minute: '2-digit' }) });
  }
  const counts = {
    today: await Appointment.count({ where: { status: { [Op.in]: ['confirmed', 'pending_payment'] }, starts_at: { [Op.gte]: now, [Op.lt]: new Date(now.getTime() + 86400000) } } }),
    week: await Appointment.count({ where: { status: { [Op.in]: ['confirmed', 'pending_payment'] }, starts_at: { [Op.gte]: now, [Op.lt]: new Date(now.getTime() + 7 * 86400000) } } }),
    pending: await Appointment.count({ where: { status: 'pending_payment' } }),
  };
  res.render('admin/appointments', { title: 'Consultation bookings', groups, pg, view, q, o, counts });
}

async function load(req) {
  const a = await Appointment.findByPk(req.params.id, { include: [{ model: Enquiry, as: 'enquiry', attributes: ['id', 'reference', 'status'] }, { model: Service, as: 'service', attributes: ['title'] }, { model: models.PaymentRequest, as: 'paymentRequest' }] });
  if (!a) throw new NotFoundError();
  return a;
}

async function appointment(req, res) {
  const a = await load(req);
  const o = await booking.options();
  res.render('admin/appointment-show', { title: `Booking ${a.reference}`, a, o, when: booking.whenLabel(a, o.tz) });
}

async function appointmentStatus(req, res) {
  const a = await load(req);
  const action = String(req.body.action || '');
  try {
    if (action === 'cancel') await booking.cancel(a, { reason: plain(req.body.reason || '').slice(0, 255), by: 'staff', user: req.user });
    else await booking.setStatus(a, action, req.user);
    await audit.log(req, 'update', 'Appointment', a.id, `Booking ${a.reference}: ${action}`);
    req.flash('success', action === 'cancel' ? 'Booking cancelled and the client has been emailed.' : 'Booking updated.');
  } catch (e) {
    if (!(e instanceof AppError)) throw e;
    req.flash('error', e.message);
  }
  res.redirect(`/admin/appointments/${a.id}`);
}

/* ---------------- Download leads ---------------- */

async function downloads(req, res) {
  const q = plain(req.query.q || '').slice(0, 100);
  const where = {};
  if (req.query.resource) where.resource_id = parseInt(req.query.resource, 10) || 0;
  if (q) where[Op.or] = [{ name: { [Op.like]: `%${q}%` } }, { email: { [Op.like]: `%${q}%` } }, { phone: { [Op.like]: `%${q}%` } }];
  const include = [{ model: Resource, as: 'resource', attributes: ['id', 'title', 'slug'] }, { model: Enquiry, as: 'enquiry', attributes: ['id', 'reference', 'status'] }];
  if (req.query.format === 'csv') {
    const all = await ResourceDownload.findAll({ where, include, order: [['created_at', 'DESC']] });
    await audit.log(req, 'export', 'ResourceDownload', null, `Exported ${all.length} download leads`);
    res.set('Content-Type', 'text/csv; charset=utf-8').set('Content-Disposition', `attachment; filename="download-leads-${new Date().toISOString().slice(0, 10)}.csv"`);
    return res.send(csv(all, [
      { label: 'Date', value: (r) => r.created_at }, { label: 'Name', key: 'name' }, { label: 'Email', key: 'email' }, { label: 'WhatsApp/phone', key: 'phone' },
      { label: 'Download', value: (r) => (r.resource ? r.resource.title : '') }, { label: 'Blog opt-in', value: (r) => (r.newsletter ? 'yes' : 'no') },
      { label: 'Times downloaded', key: 'downloads' }, { label: 'Enquiry', value: (r) => (r.enquiry ? r.enquiry.reference : '') },
    ]));
  }
  const total = await ResourceDownload.count({ where });
  const pg = paginate(req.query.page, 50, total);
  const rows = await ResourceDownload.findAll({ where, include, order: [['created_at', 'DESC']], limit: pg.perPage, offset: pg.offset });
  const resources = await Resource.findAll({ attributes: ['id', 'title', 'download_count'], order: [['title', 'ASC']] });
  res.render('admin/downloads', { title: 'Download leads', rows, pg, q, query: req.query, resources });
}

module.exports = { appointments, appointment, appointmentStatus, downloads };
