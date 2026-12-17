'use strict';
/**
 * Consultation bookings taken on the website.
 *
 * - Slots come from Settings → Consultation booking (days, hours, length, notice, how far ahead), in the
 *   business time zone (Africa/Lagos by default), and are stored in UTC.
 * - A booking holds its slot through the unique `slot_key` column, so two people can never book the same
 *   time; cancelling sets slot_key to NULL and frees it.
 * - When a consultation fee is set, the booking is `pending_payment` and the slot is held for a limited
 *   time while the client pays through a normal payment link. Payment confirms it (paymentService calls
 *   onRequestPaid); the scheduler releases unpaid holds and sends reminders.
 * - Every booking also creates (or reuses) the customer and a CRM enquiry, so it shows up in the CRM.
 */
const { Op, UniqueConstraintError } = require('sequelize');
const config = require('../config');
const m = require('../models');
const mail = require('./mailService');
const settings = require('./settingsService');
const { randomToken, formatMoney } = require('../utils/helpers');
const { AppError, ValidationError, NotFoundError } = require('../utils/errors');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_RE = /^[+()\d\s-]{6,25}$/;
const clean = (v, n = 191) => String(v === undefined || v === null ? '' : v).replace(/[<>]/g, '').trim().slice(0, n);
const clamp = (v, lo, hi, d) => { const n = parseInt(v, 10); return Number.isFinite(n) ? Math.min(Math.max(n, lo), hi) : d; };

function validTz(tz) {
  try { new Intl.DateTimeFormat('en-GB', { timeZone: tz }); return tz; } catch { return 'Africa/Lagos'; }
}

/** Minutes the zone is ahead of UTC at a given instant. */
function tzOffset(date, tz) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
    .formatToParts(date).map((x) => [x.type, x.value]));
  return (Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second) - Math.floor(date.getTime() / 1000) * 1000) / 60000;
}

/** "2026-12-18" + "09:30" in `tz` → UTC Date. */
function fromZoned(ymd, hm, tz) {
  const [y, mo, d] = ymd.split('-').map(Number);
  const [hh, mm] = hm.split(':').map(Number);
  const guess = Date.UTC(y, mo - 1, d, hh, mm);
  let t = guess - tzOffset(new Date(guess), tz) * 60000;
  const off2 = tzOffset(new Date(t), tz);
  t = guess - off2 * 60000;
  return new Date(t);
}

/** UTC Date → { ymd, hm, weekday } in `tz`. */
function toZoned(date, tz) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short' })
    .formatToParts(date).map((x) => [x.type, x.value]));
  return { ymd: `${p.year}-${p.month}-${p.day}`, hm: `${String(+p.hour % 24).padStart(2, '0')}:${p.minute}`, weekday: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday) };
}

const slotKey = (date) => date.toISOString().slice(0, 16);

async function options() {
  const s = await settings.all();
  const h = s['booking.hours'] || {};
  const tz = validTz(h.timezone || 'Africa/Lagos');
  const fee = s['booking.fee_item_id'] ? await m.PaymentItem.findOne({ where: { id: s['booking.fee_item_id'], amount_type: 'fixed', is_active: true } }) : null;
  const paymentsOn = fee ? await require('./paymentService').isEnabled() : false;
  return {
    enabled: !!s['booking.enabled'], tz,
    days: [].concat(h.days || []).map(Number),
    start: /^\d{2}:\d{2}$/.test(h.start || '') ? h.start : '09:00',
    end: /^\d{2}:\d{2}$/.test(h.end || '') ? h.end : '17:00',
    slot: clamp(s['booking.slot_minutes'], 10, 240, 30),
    lead: clamp(s['booking.lead_hours'], 0, 24 * 14, 12),
    ahead: clamp(s['booking.days_ahead'], 1, 120, 21),
    hold: clamp(s['booking.hold_minutes'], 10, 24 * 60, 60),
    reminderHours: clamp(s['booking.reminder_hours'], 1, 72, 24),
    modes: (Array.isArray(s['booking.modes']) && s['booking.modes'].length ? s['booking.modes'] : ['Phone call']).map(String),
    fee: fee && paymentsOn ? fee : null,
    title: s['booking.page_title'], intro: s['booking.page_intro'], notify: s['booking.notify_email'],
    externalUrl: s['contact.booking_url'] || '',
    offerExternal: s['booking.offer_external'] !== false && !!s['contact.booking_url'],
    externalLabel: s['booking.external_label'] || 'Book on our online calendar instead',
  };
}

/** Bookable days with their free slots, in the business time zone. */
async function availability(o) {
  o = o || await options();
  const now = Date.now();
  const earliest = now + o.lead * 3600000;
  const until = now + (o.ahead + 1) * 86400000;
  const taken = new Set((await m.Appointment.findAll({ where: { slot_key: { [Op.ne]: null }, starts_at: { [Op.gte]: new Date(now - 86400000), [Op.lte]: new Date(until) } }, attributes: ['slot_key'], raw: true })).map((r) => r.slot_key));
  const [sh, sm] = o.start.split(':').map(Number);
  const [eh, em] = o.end.split(':').map(Number);
  const out = [];
  const today = toZoned(new Date(now), o.tz).ymd;
  for (let i = 0; i <= o.ahead; i++) {
    const noonUtc = fromZoned(today, '12:00', o.tz).getTime() + i * 86400000;
    const z = toZoned(new Date(noonUtc), o.tz);
    if (!o.days.includes(z.weekday)) continue;
    const slots = [];
    for (let mins = sh * 60 + sm; mins + o.slot <= eh * 60 + em; mins += o.slot) {
      const hm = `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
      const at = fromZoned(z.ymd, hm, o.tz);
      if (at.getTime() < earliest || at.getTime() > until) continue;
      if (taken.has(slotKey(at))) continue;
      slots.push({ time: hm, label: fmt(at, o.tz, { hour: 'numeric', minute: '2-digit' }), iso: at.toISOString() });
    }
    if (slots.length) out.push({ date: z.ymd, label: fmt(new Date(noonUtc), o.tz, { weekday: 'short', day: 'numeric', month: 'short' }), long: fmt(new Date(noonUtc), o.tz, { weekday: 'long', day: 'numeric', month: 'long' }), slots });
  }
  return out;
}

function fmt(date, tz, opts) { return new Intl.DateTimeFormat('en-GB', { timeZone: tz, ...opts }).format(date); }
const whenLabel = (a, tz) => fmt(new Date(a.starts_at), tz, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit' });

async function findOrCreateCustomer({ name, email, phone }) {
  const [c] = await m.Customer.findOrCreate({ where: { email }, defaults: { email, name, phone } });
  const patch = {};
  if (name && !c.name) patch.name = name;
  if (phone && !c.phone) patch.phone = phone;
  if (Object.keys(patch).length) await c.update(patch);
  return c;
}

/** Public booking. Returns { appointment, payUrl }. */
async function book(input) {
  const o = await options();
  if (!o.enabled) throw new AppError('Online booking is not available right now.', 503);
  const errors = {};
  const name = clean(input.name, 150);
  const email = clean(input.email).toLowerCase();
  const phone = clean(input.phone, 40);
  const notes = clean(input.notes, 2000);
  const mode = o.modes.includes(String(input.mode)) ? String(input.mode) : null;
  const slot = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(String(input.slot || '')) ? String(input.slot).split('T') : [input.date, input.time];
  const date = /^\d{4}-\d{2}-\d{2}$/.test(String(slot[0] || '')) ? String(slot[0]) : null;
  const time = /^\d{2}:\d{2}$/.test(String(slot[1] || '')) ? String(slot[1]) : null;
  const service = input.service_id ? await m.Service.findOne({ where: { id: parseInt(input.service_id, 10) || 0, status: 'published' } }) : null;
  if (name.length < 2) errors.name = 'Please enter your full name.';
  if (!EMAIL_RE.test(email)) errors.email = 'Please enter a valid email address.';
  if (!PHONE_RE.test(phone)) errors.phone = 'Please enter a phone or WhatsApp number we can call.';
  if (!mode) errors.mode = 'Please choose how you would like to meet.';
  if (!date || !time) errors.time = 'Please choose a day and time.';
  if (Object.keys(errors).length) throw new ValidationError('Please correct the highlighted fields.', errors);

  const startsAt = fromZoned(date, time, o.tz);
  const free = (await availability(o)).some((d) => d.date === date && d.slots.some((x) => x.iso === startsAt.toISOString()));
  if (!free) throw new ValidationError('That time is no longer available. Please pick another.', { time: 'That time is no longer available. Please pick another.' });

  const customer = await findOrCreateCustomer({ name, email, phone });
  const topic = service ? service.title : clean(input.topic, 191) || 'General consultation';
  const enquiry = await m.Enquiry.create({
    reference: require('./formService').nextReference(), customer_id: customer.id, service_id: service ? service.id : null,
    type: service ? service.title : 'Consultation', subject: `Consultation booking: ${fmt(startsAt, o.tz, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}`,
    message: notes || null, status: 'new', source: 'Consultation booking',
  });
  let appt;
  try {
    appt = await m.Appointment.create({
      reference: `BK-${randomToken(4).toUpperCase()}`, customer_id: customer.id, enquiry_id: enquiry.id, service_id: service ? service.id : null,
      starts_at: startsAt, ends_at: new Date(startsAt.getTime() + o.slot * 60000), slot_key: slotKey(startsAt), mode, topic, name, email, phone, notes: notes || null,
      status: o.fee ? 'pending_payment' : 'confirmed', manage_token: randomToken(24), hold_expires_at: o.fee ? new Date(Date.now() + o.hold * 60000) : null,
    });
  } catch (e) {
    await enquiry.destroy().catch(() => {});
    if (e instanceof UniqueConstraintError) throw new ValidationError('Someone has just booked that time. Please pick another.', { time: 'Someone has just booked that time. Please pick another.' });
    throw e;
  }
  await m.EnquiryNote.create({ enquiry_id: enquiry.id, type: 'meeting', body: `Consultation booked online for ${whenLabel(appt, o.tz)} (${o.tz}) by ${mode}. Booking ${appt.reference}.` });

  let payUrl = null;
  if (o.fee) {
    const payments = require('./paymentService');
    const request = await payments.createRequest({ enquiryId: enquiry.id, itemId: o.fee.id, description: `${o.fee.name}: ${fmt(startsAt, o.tz, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}`, name, email, phone, sendEmail: false }, null);
    await request.update({ expires_at: appt.hold_expires_at });
    await appt.update({ payment_request_id: request.id });
    payUrl = payments.requestUrl(request);
    await mail.sendTemplate('booking.pending_payment', email, { ...vars(appt, o), amount: formatMoney(request.amount, request.currency), hold_until: fmt(appt.hold_expires_at, o.tz, { hour: 'numeric', minute: '2-digit', day: 'numeric', month: 'short' }), pay_url: payUrl }).catch(logMail);
  } else {
    await sendConfirmation(appt, o);
  }
  await notifyStaff(appt, o, 'New booking');
  return { appointment: appt, payUrl };
}

function vars(a, o) {
  return {
    name: a.name, email: a.email, phone: a.phone || '—', when: whenLabel(a, o.tz), timezone: o.tz, mode: a.mode, topic: a.topic || 'Consultation', reference: a.reference,
    notes: a.notes || '', status: a.status.replace('_', ' '), manage_url: `${config.appUrl}/book/manage/${a.manage_token}`,
    calendar_url: `${config.appUrl}/book/manage/${a.manage_token}/calendar.ics`, admin_url: `${config.appUrl}/admin/appointments/${a.id}`, book_url: `${config.appUrl}/book`,
  };
}
const logMail = (e) => console.error('[booking] email', e.message);

async function sendConfirmation(a, o) { await mail.sendTemplate('booking.confirmed', a.email, vars(a, o)).catch(logMail); }

async function notifyStaff(a, o, what) {
  const to = o.notify || (await mail.adminRecipients());
  if (to) await mail.sendTemplate('booking.staff', to, vars(a, o)).catch(logMail);
  await mail.notifyStaff('booking', `${what}: ${a.name}, ${fmt(new Date(a.starts_at), o.tz, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}`, `/admin/appointments/${a.id}`);
}

/** Called by paymentService when a payment link is paid. */
async function onRequestPaid(requestId) {
  const a = await m.Appointment.findOne({ where: { payment_request_id: requestId } });
  if (!a || a.status === 'confirmed' || a.status === 'completed') return a;
  const o = await options();
  if (a.status === 'pending_payment') {
    await a.update({ status: 'confirmed', hold_expires_at: null });
  } else if (a.status === 'cancelled') {
    // Paid after the hold ran out: take the slot back if it is still free.
    try { await a.update({ status: 'confirmed', slot_key: slotKey(new Date(a.starts_at)), cancelled_at: null, cancel_reason: null, hold_expires_at: null }); } catch (e) {
      if (!(e instanceof UniqueConstraintError)) throw e;
      await mail.notifyStaff('booking', `Paid booking ${a.reference} lost its slot (paid after the hold ended). Contact ${a.name} to rebook.`, `/admin/appointments/${a.id}`);
      return a;
    }
  }
  if (a.enquiry_id) await m.EnquiryNote.create({ enquiry_id: a.enquiry_id, type: 'status', body: `Consultation ${a.reference} confirmed after payment.` });
  await sendConfirmation(a, o);
  await notifyStaff(a, o, 'Paid booking confirmed');
  return a;
}

/** Cancels a booking (client, staff or the scheduler). */
async function cancel(a, { reason = '', by = 'client', user = null } = {}) {
  if (['cancelled', 'completed'].includes(a.status)) return a;
  const o = await options();
  await a.update({ status: 'cancelled', slot_key: null, cancelled_at: new Date(), cancel_reason: clean(reason, 255) || null, hold_expires_at: null });
  if (a.payment_request_id) await m.PaymentRequest.update({ status: 'cancelled' }, { where: { id: a.payment_request_id, status: 'open' } });
  if (a.enquiry_id) await m.EnquiryNote.create({ enquiry_id: a.enquiry_id, user_id: user ? user.id : null, type: 'status', body: `Consultation ${a.reference} cancelled by ${by}${reason ? `: ${clean(reason, 255)}` : ''}.` });
  if (by !== 'client') await mail.sendTemplate('booking.cancelled', a.email, { ...vars(a, o), reason: reason ? clean(reason, 255) : '' }).catch(logMail);
  if (by === 'client') await notifyStaff(a, o, 'Booking cancelled by client');
  return a;
}

async function setStatus(a, status, user) {
  if (!['confirmed', 'completed', 'no_show'].includes(status)) throw new AppError('Unknown status.', 422);
  if (a.status === 'cancelled') throw new AppError('This booking was cancelled. Ask the client to book again.', 422);
  await a.update({ status });
  if (a.enquiry_id) await m.EnquiryNote.create({ enquiry_id: a.enquiry_id, user_id: user ? user.id : null, type: 'status', body: `Consultation ${a.reference} marked ${status.replace('_', ' ')}.` });
  return a;
}

async function byToken(token) {
  if (!/^[a-f0-9]{48}$/.test(String(token))) throw new NotFoundError();
  const a = await m.Appointment.findOne({ where: { manage_token: token }, include: [{ model: m.PaymentRequest, as: 'paymentRequest' }] });
  if (!a) throw new NotFoundError();
  return a;
}

/** iCalendar file for the client's calendar app. */
function ics(a, tz) {
  const stamp = (d) => new Date(d).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const esc = (s) => String(s || '').replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\r?\n/g, '\\n');
  const host = new URL(config.appUrl).host;
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//PEAJEG CMS//Bookings//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'BEGIN:VEVENT',
    `UID:${a.reference}@${host}`, `DTSTAMP:${stamp(new Date())}`, `DTSTART:${stamp(a.starts_at)}`, `DTEND:${stamp(a.ends_at)}`,
    `SUMMARY:${esc(`Consultation: ${a.topic || 'PEAJEG Consults'}`)}`, `DESCRIPTION:${esc(`${a.mode}. Booking ${a.reference} (${tz}). Manage: ${config.appUrl}/book/manage/${a.manage_token}`)}`,
    a.status === 'cancelled' ? 'STATUS:CANCELLED' : 'STATUS:CONFIRMED', 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n');
}

/** Scheduler: release unpaid holds and send reminders. */
async function housekeeping() {
  const o = await options();
  let released = 0; let reminded = 0;
  for (const a of await m.Appointment.findAll({ where: { status: 'pending_payment', hold_expires_at: { [Op.lt]: new Date() } }, limit: 50 })) {
    const req = a.payment_request_id ? await m.PaymentRequest.findByPk(a.payment_request_id) : null;
    if (req && req.status === 'paid') { await onRequestPaid(req.id); continue; }
    await cancel(a, { reason: 'The consultation fee was not paid in time, so the slot was released.', by: 'system' });
    released += 1;
  }
  const soon = new Date(Date.now() + o.reminderHours * 3600000);
  for (const a of await m.Appointment.findAll({ where: { status: 'confirmed', reminder_sent_at: null, starts_at: { [Op.gt]: new Date(), [Op.lte]: soon } }, limit: 50 })) {
    // Booked inside the reminder window: the confirmation email is enough.
    if (Date.now() - new Date(a.created_at).getTime() < 2 * 3600000) { await a.update({ reminder_sent_at: new Date() }); continue; }
    await mail.sendTemplate('booking.reminder', a.email, vars(a, o)).catch(logMail);
    await a.update({ reminder_sent_at: new Date() });
    reminded += 1;
  }
  return { released, reminded };
}

module.exports = { options, availability, book, cancel, setStatus, onRequestPaid, byToken, ics, housekeeping, whenLabel, fmt, fromZoned, toZoned, slotKey, vars };
