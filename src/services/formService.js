'use strict';
const models = require('../models');
const mediaService = require('./mediaService');
const mail = require('./mailService');
const analytics = require('./analyticsService');
const { plain } = require('../utils/sanitize');
const { sha256, randomToken, STATUS_LABELS } = require('../utils/helpers');
const { ValidationError, NotFoundError } = require('../utils/errors');
const config = require('../config');

const { Form, FormField, FormSubmission, Customer, Enquiry, Service, sequelize } = models;

const FIELD_TYPES = ['text', 'email', 'phone', 'textarea', 'select', 'radio', 'checkbox', 'checkboxes', 'date', 'number', 'file', 'country', 'hidden', 'consent', 'heading', 'step'];
const MAPS = ['name', 'email', 'phone', 'country', 'message', 'service', 'destination', 'subject'];

async function getPublicForm(slug) {
  return Form.findOne({ where: { slug, status: 'active' }, include: [{ model: FormField, as: 'fields' }], order: [[{ model: FormField, as: 'fields' }, 'sort_order', 'ASC']] });
}

function conditionMet(field, values) {
  const c = field.condition;
  if (!c || !c.field) return true;
  const v = values[c.field];
  const list = Array.isArray(v) ? v : [v];
  return list.map(String).includes(String(c.equals));
}

/** Validate a public submission against the form definition. Returns { values, files } or throws ValidationError. */
function validate(form, body, files) {
  const errors = {};
  const values = {};
  const fileFields = [];
  for (const field of form.fields) {
    if (field.type === 'heading' || field.type === 'step') continue;
    if (!conditionMet(field, body)) continue;
    let v = body[field.name];
    const opts = (field.options || []).map(String);
    if (field.type === 'checkboxes') v = (Array.isArray(v) ? v : (v ? [v] : [])).map((x) => plain(x)).filter((x) => opts.includes(x));
    else if (field.type === 'checkbox' || field.type === 'consent') v = !!v && v !== 'false';
    else if (field.type === 'file') { const f = (files || []).filter((x) => x.fieldname === field.name); if (f.length) fileFields.push([field, f]); v = f.length ? f.map((x) => x.originalname).join(', ') : ''; }
    else v = plain(Array.isArray(v) ? v[0] : v);

    const empty = v === '' || v === undefined || v === null || v === false || (Array.isArray(v) && !v.length);
    if (field.required && empty) { errors[field.name] = `${field.label} is required.`; continue; }
    if (empty) { values[field.name] = field.type === 'checkbox' ? false : ''; continue; }
    const rules = field.validation || {};
    if (field.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) errors[field.name] = 'Please enter a valid email address.';
    if (field.type === 'phone' && !/^[+()\d\s-]{6,25}$/.test(v)) errors[field.name] = 'Please enter a valid phone number.';
    if (['select', 'radio'].includes(field.type) && opts.length && !opts.includes(v)) errors[field.name] = 'Please choose one of the options.';
    if (field.type === 'date' && Number.isNaN(new Date(v).getTime())) errors[field.name] = 'Please enter a valid date.';
    if (field.type === 'number') {
      const n = Number(v);
      if (!Number.isFinite(n)) errors[field.name] = 'Please enter a number.';
      else if (rules.min !== undefined && rules.min !== '' && n < Number(rules.min)) errors[field.name] = `Must be at least ${rules.min}.`;
      else if (rules.max !== undefined && rules.max !== '' && n > Number(rules.max)) errors[field.name] = `Must be ${rules.max} or less.`;
    } else if (typeof v === 'string') {
      if (rules.min && v.length < Number(rules.min)) errors[field.name] = `Please enter at least ${rules.min} characters.`;
      if (rules.max && v.length > Number(rules.max)) errors[field.name] = `Please keep this under ${rules.max} characters.`;
      if (v.length > 10000) errors[field.name] = 'This value is too long.';
      if (rules.pattern) { try { if (!new RegExp(`^(?:${rules.pattern})$`).test(v)) errors[field.name] = rules.message || 'Invalid format.'; } catch { /* bad admin regex: ignore */ } }
    }
    values[field.name] = v;
  }
  for (const [field, list] of fileFields) {
    for (const f of list) { try { mediaService.validateFile(f, ['image', 'document']); } catch (e) { errors[field.name] = e.message; } }
  }
  if (Object.keys(errors).length) throw new ValidationError('Please correct the highlighted fields.', errors);
  return { values, fileFields };
}

function nextReference() { return `PEA-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}-${randomToken(3).toUpperCase()}`; }

/** Handle a public submission: store submission, customer, CRM enquiry; send notifications. */
async function submit(slug, req) {
  const form = await getPublicForm(slug);
  if (!form) throw new NotFoundError('Form not found');
  const { values, fileFields } = validate(form, req.body || {}, req.files || []);

  // Uploaded documents are stored PRIVATELY (never web-accessible).
  const storedFiles = [];
  for (const [field, list] of fileFields) {
    for (const f of list) {
      const m = await mediaService.store(f, { visibility: 'private', allowedKinds: ['image', 'document'] });
      storedFiles.push({ field: field.name, media_id: m.id, name: m.original_name });
    }
  }
  const mapped = {};
  for (const field of form.fields) if (field.maps_to && values[field.name] !== undefined) mapped[field.maps_to] = values[field.name];

  const result = await sequelize.transaction(async (t) => {
    let customer = null;
    if (mapped.email) {
      customer = await Customer.findOne({ where: { email: String(mapped.email).toLowerCase() }, transaction: t });
      if (customer) await customer.update({ name: mapped.name || customer.name, phone: mapped.phone || customer.phone, country: mapped.country || customer.country }, { transaction: t });
      else customer = await Customer.create({ email: String(mapped.email).toLowerCase(), name: mapped.name || null, phone: mapped.phone || null, country: mapped.country || null }, { transaction: t });
    }
    const submission = await FormSubmission.create({
      form_id: form.id, customer_id: customer ? customer.id : null, data: values, files: storedFiles,
      page_url: plain(req.body._page || req.get('referer') || '').slice(0, 500), ip_hash: sha256(`${req.ip}|${config.sessionSecret}`), user_agent: String(req.get('user-agent') || '').slice(0, 500),
    }, { transaction: t });
    let enquiry = null;
    if (form.create_enquiry) {
      let service = null;
      if (mapped.service) service = await Service.findOne({ where: { title: mapped.service }, transaction: t }) || await Service.findOne({ where: { slug: String(mapped.service) }, transaction: t });
      if (!service && form.enquiry_type) service = await Service.findOne({ where: { slug: form.enquiry_type }, transaction: t });
      enquiry = await Enquiry.create({
        reference: nextReference(), customer_id: customer ? customer.id : null, form_submission_id: submission.id, service_id: service ? service.id : null,
        type: service ? service.title : (mapped.service || form.name), subject: mapped.subject || form.name, message: mapped.message || null,
        destination: mapped.destination || mapped.country || null, status: 'new', source: form.name,
      }, { transaction: t });
    }
    return { submission, enquiry, customer };
  });

  // Notifications (outside the transaction; failures are recorded in notification history, never lost).
  const summary = form.fields.filter((f) => !['heading', 'step', 'hidden'].includes(f.type)).map((f) => {
    const v = values[f.name];
    return `<tr><td style="padding:4px 12px 4px 0;color:#4a5568;vertical-align:top"><strong>${escape(f.label)}</strong></td><td style="padding:4px 0">${escape(Array.isArray(v) ? v.join(', ') : (v === true ? 'Yes' : v === false ? 'No' : v))}</td></tr>`;
  }).join('');
  const vars = {
    form_name: form.name, reference: result.enquiry ? result.enquiry.reference : `SUB-${result.submission.id}`,
    name: mapped.name || 'there', email: mapped.email || '', phone: mapped.phone || '', summary_html: `<table>${summary}</table>`,
    admin_url: result.enquiry ? `${config.appUrl}/admin/enquiries/${result.enquiry.id}` : `${config.appUrl}/admin/forms/${form.id}/submissions`,
    status: result.enquiry ? STATUS_LABELS[result.enquiry.status] : '',
  };
  const recipients = form.notify_emails || await mail.adminRecipients();
  await mail.sendTemplate('enquiry.admin', recipients, vars);
  if (mapped.email) await mail.sendTemplate('enquiry.customer', mapped.email, vars);
  await mail.notifyStaff('enquiry', `New ${form.name}: ${mapped.name || mapped.email || 'visitor'}`, vars.admin_url.replace(config.appUrl, ''));
  await analytics.track(req, 'enquiry', { path: vars.admin_url.replace(config.appUrl, ''), entity_type: 'form', entity_id: form.id });
  return { form, ...result };
}

function escape(s) { return String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

module.exports = { getPublicForm, validate, submit, FIELD_TYPES, MAPS, conditionMet, nextReference };
