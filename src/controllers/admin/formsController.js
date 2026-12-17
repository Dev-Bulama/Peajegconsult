'use strict';
const models = require('../../models');
const audit = require('../../services/auditService');
const { FIELD_TYPES, MAPS } = require('../../services/formService');
const { plain } = require('../../utils/sanitize');
const { uniqueSlug, paginate, csv, slugify } = require('../../utils/helpers');
const { NotFoundError, ValidationError } = require('../../utils/errors');

const { Form, FormField, FormSubmission, Customer, sequelize } = models;

async function index(req, res) {
  const forms = await Form.findAll({ order: [['name', 'ASC']], include: [{ model: FormField, as: 'fields', attributes: ['id'] }] });
  const counts = Object.fromEntries((await FormSubmission.findAll({ attributes: ['form_id', [sequelize.fn('COUNT', '*'), 'n']], group: ['form_id'], raw: true })).map((r) => [r.form_id, Number(r.n)]));
  res.render('admin/forms-list', { title: 'Forms', forms, counts });
}

async function edit(req, res) {
  const form = req.params.id ? await Form.findByPk(req.params.id, { include: [{ model: FormField, as: 'fields' }], order: [[{ model: FormField, as: 'fields' }, 'sort_order', 'ASC']] }) : null;
  if (req.params.id && !form) throw new NotFoundError();
  const services = await models.Service.findAll({ attributes: ['slug', 'title'], order: [['sort_order', 'ASC']] });
  const fields = form ? form.fields.map((f) => ({ name: f.name, label: f.label, type: f.type, placeholder: f.placeholder || '', help_text: f.help_text || '', options: (f.options || []).join('\n'), required: f.required, width: f.width, maps_to: f.maps_to || '', validation: f.validation || {}, condition: f.condition || { field: '', equals: '' } })) : [];
  res.render('admin/form-edit', { title: form ? `Edit form: ${form.name}` : 'New form', form, fields, types: FIELD_TYPES, maps: MAPS, services });
}

async function save(req, res) {
  const name = plain(req.body.name);
  if (!name) throw new ValidationError('Please give the form a name.', { name: 'Required' });
  let fields = [];
  try { fields = JSON.parse(req.body.fields_json || '[]'); } catch { fields = []; }
  const seen = new Set();
  const clean = fields.slice(0, 60).map((f, i) => {
    let key = slugify(f.name || f.label || `field_${i + 1}`).replace(/-/g, '_').slice(0, 60) || `field_${i + 1}`;
    while (seen.has(key)) key = `${key}_${i}`;
    seen.add(key);
    const type = FIELD_TYPES.includes(f.type) ? f.type : 'text';
    const v = f.validation || {};
    return {
      name: key, label: plain(f.label).slice(0, 255) || key, type, placeholder: plain(f.placeholder).slice(0, 255) || null, help_text: plain(f.help_text).slice(0, 500) || null,
      options: String(f.options || '').split('\n').map((o) => plain(o)).filter(Boolean).slice(0, 200), required: !!f.required, width: f.width === 'half' ? 'half' : 'full',
      maps_to: MAPS.includes(f.maps_to) ? f.maps_to : null, sort_order: i + 1,
      validation: { min: parseInt(v.min, 10) || null, max: parseInt(v.max, 10) || null, pattern: v.pattern ? String(v.pattern).slice(0, 200) : null, message: plain(v.message || '') || null },
      condition: f.condition && f.condition.field ? { field: plain(f.condition.field), equals: plain(f.condition.equals) } : null,
    };
  });
  let form = req.params.id ? await Form.findByPk(req.params.id) : null;
  const data = {
    name, description: plain(req.body.description) || null, submit_label: plain(req.body.submit_label) || 'Submit', success_message: plain(req.body.success_message) || null,
    notify_emails: String(req.body.notify_emails || '').split(',').map((e) => plain(e)).filter((e) => /^[^\s@]+@[^\s@]+$/.test(e)).join(', ') || null,
    enquiry_type: plain(req.body.enquiry_type) || null, create_enquiry: !!req.body.create_enquiry, status: req.body.status === 'inactive' ? 'inactive' : 'active',
  };
  await sequelize.transaction(async (t) => {
    if (form) await form.update({ ...data, slug: await uniqueSlug(Form, req.body.slug || form.slug, form.id) }, { transaction: t });
    else form = await Form.create({ ...data, slug: await uniqueSlug(Form, req.body.slug || name) }, { transaction: t });
    await FormField.destroy({ where: { form_id: form.id }, transaction: t });
    for (const f of clean) await FormField.create({ ...f, form_id: form.id }, { transaction: t });
  });
  await audit.log(req, req.params.id ? 'update' : 'create', 'Form', form.id, `Saved form "${form.name}" (${clean.length} fields)`);
  req.flash('success', 'Form saved.');
  res.redirect(`/admin/forms/${form.id}/edit`);
}

async function destroy(req, res) {
  const form = await Form.findByPk(req.params.id);
  if (!form) throw new NotFoundError();
  await form.destroy();
  await audit.log(req, 'delete', 'Form', form.id, `Deleted form "${form.name}"`);
  req.flash('success', 'Form deleted. Existing submissions and enquiries were kept.');
  res.redirect('/admin/forms');
}

async function submissions(req, res) {
  const form = await Form.findByPk(req.params.id, { include: [{ model: FormField, as: 'fields' }], order: [[{ model: FormField, as: 'fields' }, 'sort_order', 'ASC']] });
  if (!form) throw new NotFoundError();
  const total = await FormSubmission.count({ where: { form_id: form.id } });
  const pg = paginate(req.query.page, 30, total);
  const rows = await FormSubmission.findAll({ where: { form_id: form.id }, order: [['created_at', 'DESC']], limit: pg.perPage, offset: pg.offset, include: [{ model: Customer, as: 'customer' }] });
  if (req.query.format === 'csv' && req.user.can('enquiries.export')) {
    const all = await FormSubmission.findAll({ where: { form_id: form.id }, order: [['created_at', 'DESC']] });
    const cols = [{ label: 'Submitted', value: (r) => r.created_at }, ...form.fields.filter((f) => !['heading', 'step'].includes(f.type)).map((f) => ({ label: f.label, value: (r) => { const v = (r.data || {})[f.name]; return Array.isArray(v) ? v.join('; ') : v; } }))];
    await audit.log(req, 'export', 'Form', form.id, `Exported submissions of "${form.name}"`);
    res.set('Content-Type', 'text/csv; charset=utf-8').set('Content-Disposition', `attachment; filename="${form.slug}-submissions.csv"`);
    return res.send(csv(all, cols));
  }
  res.render('admin/form-submissions', { title: `${form.name} – submissions`, form, rows, pg, query: req.query });
}

module.exports = { index, edit, save, destroy, submissions };
