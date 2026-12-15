const { request, getApp, models, createUser, login, ORIGIN } = require('./helpers');

afterAll(() => models.sequelize.close());

const valid = { full_name: 'Ada Obi', mobile: '+234 801 234 5678', email: 'ada@example.com', country: 'Czech Republic', purpose: 'Study Abroad', message: 'I want to study in Prague.', consent: '1' };
const submit = (slug, body) => request(getApp()).post(`/forms/${slug}/submit`).set('Origin', ORIGIN).set('Host', '127.0.0.1').set('Accept', 'application/json').type('form').send(body);

describe('Forms → CRM enquiries', () => {
  test('valid contact form creates submission, customer, enquiry and emails', async () => {
    const r = await submit('general-enquiry', valid);
    expect(r.status).toBe(200);
    expect(r.body.reference).toMatch(/^PEA-\d{6}-[A-Z0-9]+$/);
    const e = await models.Enquiry.findOne({ where: { reference: r.body.reference }, include: [{ model: models.Customer, as: 'customer' }, { model: models.Service, as: 'service' }] });
    expect(e.status).toBe('new');
    expect(e.customer.email).toBe('ada@example.com');
    expect(e.service.slug).toBe('study-abroad'); // "For what purpose" → service mapping
    expect(e.destination).toBe('Czech Republic');
    const mails = await models.Notification.findAll({ where: { type: ['enquiry.admin', 'enquiry.customer'] } });
    expect(mails.length).toBeGreaterThanOrEqual(1);
  });

  test('missing required fields / bad email return field errors', async () => {
    const r = await submit('general-enquiry', { ...valid, email: 'not-an-email', consent: '' });
    expect(r.status).toBe(422);
    expect(r.body.details.email).toBeTruthy();
    expect(r.body.details.consent).toBeTruthy();
  });

  test('select values outside the option list are refused', async () => {
    const r = await submit('general-enquiry', { ...valid, country: 'Atlantis' });
    expect(r.status).toBe(422);
  });

  test('conditional field is only required when its condition is met', async () => {
    const base = { full_name: 'B', mobile: '08012345678', email: 'b@example.com', country: 'Malta', visa_type: 'Student visa', consent: '1' };
    expect((await submit('visa-enquiry', { ...base, previous_refusal: 'No' })).status).toBe(200);
  });

  test('cross-site submissions are blocked', async () => {
    const r = await request(getApp()).post('/forms/general-enquiry/submit').set('Origin', 'https://evil.example').set('Accept', 'application/json').type('form').send(valid);
    expect(r.status).toBe(403);
  });

  test('honeypot silently drops bots', async () => {
    const before = await models.Enquiry.count();
    await submit('general-enquiry', { ...valid, _hp: 'spam' });
    expect(await models.Enquiry.count()).toBe(before);
  });

  test('staff update status, assign, add notes, export CSV', async () => {
    const support = await createUser(['customer-support']);
    const { agent, csrf } = await login(support);
    const e = await models.Enquiry.findOne({ order: [['id', 'DESC']] });
    await agent.post(`/admin/enquiries/${e.id}`).type('form').send({ _csrf: csrf, status: 'awaiting_documents', assigned_to: support.id, follow_up_at: '2030-01-10' });
    await agent.post(`/admin/enquiries/${e.id}/notes`).type('form').send({ _csrf: csrf, body: 'Called the client', type: 'call' });
    await e.reload();
    expect(e.status).toBe('awaiting_documents');
    expect(e.assigned_to).toBe(support.id);
    expect(await models.EnquiryNote.count({ where: { enquiry_id: e.id, type: 'call' } })).toBe(1);
    expect((await agent.get('/admin/enquiries/export.csv')).status).toBe(403); // support has no export permission
    const admin = await login(await createUser(['administrator']));
    const csv = await admin.agent.get('/admin/enquiries/export.csv');
    expect(csv.status).toBe(200);
    expect(csv.headers['content-type']).toMatch(/text\/csv/);
    expect(csv.text).toContain(e.reference);
    const filtered = await admin.agent.get('/admin/enquiries?status=awaiting_documents');
    expect(filtered.text).toContain(e.reference);
  });

  test('form builder: admin creates a form and it accepts submissions', async () => {
    const { agent, csrf } = await login(await createUser(['administrator']));
    const fields = [{ name: 'name', label: 'Name', type: 'text', required: true, maps_to: 'name' }, { name: 'email', label: 'Email', type: 'email', required: true, maps_to: 'email' }];
    const r = await agent.post('/admin/forms').type('form').send({ _csrf: csrf, name: 'Scholarship interest', slug: 'scholarship-interest', submit_label: 'Send', create_enquiry: '1', status: 'active', fields_json: JSON.stringify(fields) });
    expect(r.status).toBe(302);
    expect((await submit('scholarship-interest', { name: 'Z', email: 'z@example.com' })).status).toBe(200);
  });

  test('newsletter subscription and unsubscribe', async () => {
    const r = await request(getApp()).post('/newsletter/subscribe').set('Origin', ORIGIN).set('Host', '127.0.0.1').set('Accept', 'application/json').type('form').send({ email: 'news@example.com' });
    expect(r.status).toBe(200);
    const sub = await models.NewsletterSubscriber.findOne({ where: { email: 'news@example.com' } });
    expect(sub.status).toBe('subscribed');
    await request(getApp()).get(`/newsletter/unsubscribe/${sub.token}`);
    await sub.reload();
    expect(sub.status).toBe('unsubscribed');
  });
});
