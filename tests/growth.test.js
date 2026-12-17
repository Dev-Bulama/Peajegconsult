const fs = require('fs');
const path = require('path');
const { request, getApp, models, createUser, login, ORIGIN } = require('./helpers');
const config = require('../src/config');
const settings = require('../src/services/settingsService');
const booking = require('../src/services/bookingService');

const SECRET = 'sk_test_unit_only_not_a_real_key';
const originalKey = config.paystack.secretKey;
const post = (url, body, accept) => {
  const r = request(getApp()).post(url).set('Origin', ORIGIN).set('Host', '127.0.0.1').type('form');
  if (accept) r.set('Accept', accept);
  return r.send(body);
};
const client = (n) => ({ name: 'Bola Booker', email: `booker${n}.${Date.now()}@test.local`, phone: '+2348011112222', mode: 'Phone call' });
const BOOKING = {
  'booking.enabled': true, 'booking.hours': { days: [0, 1, 2, 3, 4, 5, 6], start: '09:00', end: '17:00', timezone: 'Africa/Lagos' },
  'booking.slot_minutes': 30, 'booking.lead_hours': 1, 'booking.days_ahead': 10, 'booking.fee_item_id': '', 'booking.modes': ['Phone call', 'WhatsApp call'],
};
const slots = async () => (await booking.availability()).flatMap((d) => d.slots.map((s) => `${d.date}T${s.time}`));

let fee; let privateFile;
beforeAll(async () => {
  await settings.setMany(BOOKING);
  fee = await models.PaymentItem.create({ name: 'Consultation fee (test)', slug: `consult-fee-${Date.now()}`, amount_type: 'fixed', amount: 10000, currency: 'NGN', is_active: true });
});
afterAll(async () => {
  config.paystack.secretKey = originalKey;
  await settings.setMany({ 'booking.enabled': false, 'booking.fee_item_id': '', 'payments.enabled': false });
  if (privateFile && fs.existsSync(privateFile)) fs.unlinkSync(privateFile);
  await models.sequelize.close();
});

describe('Consultation booking', () => {
  test('booking page lists free slots in the business time zone', async () => {
    const r = await request(getApp()).get('/book');
    expect(r.status).toBe(200);
    expect(r.text).toContain('Africa/Lagos'.replace('_', ' '));
    expect(r.text).toMatch(/name="slot" value="\d{4}-\d{2}-\d{2}T09:00"|name="slot" value="\d{4}-\d{2}-\d{2}T\d{2}:\d{2}"/);
    const s = await slots();
    expect(s.length).toBeGreaterThan(0);
    // 09:00 in Lagos (UTC+1) is 08:00 UTC
    expect(booking.fromZoned('2026-03-02', '09:00', 'Africa/Lagos').toISOString()).toBe('2026-03-02T08:00:00.000Z');
  });

  test('free booking: confirmed, enquiry + customer created, slot taken, second booking refused', async () => {
    const [slot] = await slots();
    const who = client(1);
    const r = await post('/book', { ...who, slot });
    expect(r.status).toBe(303);
    expect(r.headers.location).toMatch(/^\/book\/manage\/[a-f0-9]{48}\?booked=1$/);
    const a = await models.Appointment.findOne({ where: { email: who.email }, include: [{ model: models.Enquiry, as: 'enquiry' }] });
    expect(a.status).toBe('confirmed');
    expect(a.enquiry.source).toBe('Consultation booking');
    expect(await models.Customer.count({ where: { email: who.email } })).toBe(1);
    expect(await slots()).not.toContain(slot);

    const again = await post('/book', { ...client(2), slot });
    expect(again.status).toBe(422);
    expect(again.text).toContain('no longer available');

    // manage page, calendar file, then cancel frees the slot
    const token = a.manage_token;
    const page = await request(getApp()).get(`/book/manage/${token}`);
    expect(page.status).toBe(200);
    expect(page.text).toContain(a.reference);
    const ics = await request(getApp()).get(`/book/manage/${token}/calendar.ics`);
    expect(ics.headers['content-type']).toMatch(/text\/calendar/);
    expect(ics.text).toContain('BEGIN:VEVENT');
    const c = await post(`/book/manage/${token}/cancel`, { reason: 'Change of plans' });
    expect(c.status).toBe(303);
    await a.reload();
    expect(a.status).toBe('cancelled');
    expect(a.slot_key).toBeNull();
    expect(await slots()).toContain(slot);
  });

  test('validation errors and unknown manage tokens', async () => {
    const r = await post('/book', { name: 'X', email: 'nope', phone: '', mode: 'Carrier pigeon' });
    expect(r.status).toBe(422);
    expect((await request(getApp()).get(`/book/manage/${'0'.repeat(48)}`)).status).toBe(404);
  });

  test('paid booking holds the slot, is confirmed once paid; unpaid holds are released', async () => {
    config.paystack.secretKey = SECRET;
    await settings.setMany({ 'payments.enabled': true, 'booking.fee_item_id': String(fee.id) });
    try {
      const [s1, s2] = await slots();
      const who = client(3);
      const r = await post('/book', { ...who, slot: s1 });
      expect(r.status).toBe(303);
      expect(r.headers.location).toMatch(/\/pay\/r\//);
      const a = await models.Appointment.findOne({ where: { email: who.email } });
      expect(a.status).toBe('pending_payment');
      expect(await slots()).not.toContain(s1);
      const req = await models.PaymentRequest.findByPk(a.payment_request_id);
      expect(Number(req.amount)).toBe(10000);
      await req.update({ status: 'paid', paid_at: new Date() });
      await booking.onRequestPaid(req.id);
      await a.reload();
      expect(a.status).toBe('confirmed');

      const late = client(4);
      await post('/book', { ...late, slot: s2 });
      const b = await models.Appointment.findOne({ where: { email: late.email } });
      await b.update({ hold_expires_at: new Date(Date.now() - 60000) });
      const out = await booking.housekeeping();
      expect(out.released).toBeGreaterThanOrEqual(1);
      await b.reload();
      expect(b.status).toBe('cancelled');
      expect(await slots()).toContain(s2);
      const breq = await models.PaymentRequest.findByPk(b.payment_request_id);
      expect(breq.status).toBe('cancelled');
    } finally {
      await settings.setMany({ 'payments.enabled': false, 'booking.fee_item_id': '' });
      config.paystack.secretKey = originalKey;
    }
  });

  test('website booking offers the Zcal link as an alternative; site links go to /book', async () => {
    await settings.setMany({ 'contact.booking_url': 'https://zcal.co/example/30min', 'booking.offer_external': true, 'booking.external_label': 'Prefer Zcal? Book there instead' });
    const r = await request(getApp()).get('/book');
    expect(r.status).toBe(200);
    expect(r.text).toContain('href="https://zcal.co/example/30min"');
    expect(r.text).toContain('Prefer Zcal? Book there instead');
    const svc = await request(getApp()).get('/services/study-abroad');
    expect(svc.text).toMatch(/href="\/book\?service=\d+"/);
    expect(svc.text).toContain('<a href="/book">Book a Consultation</a>');
    await settings.setMany({ 'booking.offer_external': false });
    expect((await request(getApp()).get('/book')).text).not.toContain('zcal.co/example');
    await settings.setMany({ 'booking.offer_external': true });
  });

  test('booking switched off sends visitors to the external booking link', async () => {
    await settings.setMany({ 'booking.enabled': false, 'contact.booking_url': 'https://example.com/book' });
    const r = await request(getApp()).get('/book');
    await settings.setMany({ 'booking.enabled': true });
    expect(r.status).toBe(302);
    expect(r.headers.location).toBe('https://example.com/book');
  });
});

describe('Free downloads (lead magnets)', () => {
  let gated; let open;
  beforeAll(async () => {
    const name = `test-guide-${Date.now()}.pdf`;
    fs.mkdirSync(config.uploads.privateDir, { recursive: true });
    privateFile = path.join(config.uploads.privateDir, name);
    fs.writeFileSync(privateFile, '%PDF-1.4 test');
    const media = await models.Media.create({ filename: name, original_name: 'checklist.pdf', mime_type: 'application/pdf', extension: 'pdf', kind: 'document', size: 13, path: name, visibility: 'private' });
    const tag = Date.now();
    gated = await models.Resource.create({ title: 'Visa checklist', slug: `visa-checklist-${tag}`, summary: 'Test', file_id: media.id, is_gated: true, status: 'published' });
    open = await models.Resource.create({ title: 'Open guide', slug: `open-guide-${tag}`, file_id: media.id, is_gated: false, status: 'published' });
  });

  test('gated guide: lead form, lead in the CRM, emailed token link that expires', async () => {
    const page = await request(getApp()).get(`/resources/${gated.slug}`);
    expect(page.status).toBe(200);
    expect(page.text).toContain('name="email"');
    expect((await request(getApp()).get(`/resources/${gated.slug}/file`)).status).toBe(302);

    const email = `lead.${Date.now()}@test.local`;
    const r = await post(`/resources/${gated.slug}`, { name: 'Lara Lead', email, phone: '+2348033334444' }, 'application/json');
    expect(r.status).toBe(200);
    expect(r.body.downloadUrl).toMatch(/^\/resources\/download\/[a-f0-9]{48}$/);
    const d = await models.ResourceDownload.findOne({ where: { email } });
    const e = await models.Enquiry.findByPk(d.enquiry_id);
    expect(e.source).toBe('Free download');

    // the same person asking again reuses the lead
    await post(`/resources/${gated.slug}`, { name: 'Lara Lead', email }, 'application/json');
    expect(await models.Enquiry.count({ where: { source: 'Free download', customer_id: e.customer_id } })).toBe(1);

    const file = await request(getApp()).get(r.body.downloadUrl);
    expect(file.status).toBe(200);
    expect(file.headers['content-disposition']).toContain('attachment');
    expect(file.headers['x-robots-tag']).toBe('noindex');
    await gated.reload();
    expect(gated.download_count).toBeGreaterThanOrEqual(1);

    await d.update({ expires_at: new Date(Date.now() - 1000) });
    expect((await request(getApp()).get(r.body.downloadUrl)).status).toBe(410);
  });

  test('invalid lead details are refused; open guides download directly', async () => {
    const bad = await post(`/resources/${gated.slug}`, { name: '', email: 'x' }, 'application/json');
    expect(bad.status).toBe(422);
    const f = await request(getApp()).get(`/resources/${open.slug}/file`);
    expect(f.status).toBe(200);
    expect((await request(getApp()).get('/resources')).text).toContain('Visa checklist');
    expect((await request(getApp()).get(`/resources/download/${'a'.repeat(48)}`)).status).toBe(404);
  });
});

describe('Website growth pages and sections', () => {
  test('homepage has the pathway hero, finder, trust bar, pillars and process', async () => {
    const r = await request(getApp()).get('/');
    expect(r.status).toBe(200);
    for (const s of ['pathway-hero', 'data-tabs', 'action="/assessment"', 'action="/plan-your-trip"', 'trust-bar', 'RC: 7380488', 'class="pillar ', 'process-steps', 'dest-carousel']) expect(r.text).toContain(s);
    expect(r.text).not.toContain('&amp;amp;');
  });

  test('multi-step assessment form renders steps and accepts a submission', async () => {
    const page = await request(getApp()).get('/assessment?destination=Malta');
    expect(page.status).toBe(200);
    expect(page.text).toContain('is-multistep');
    expect((page.text.match(/data-step="/g) || []).length).toBe(4);
    const r = await request(getApp()).post('/forms/study-visa-assessment/submit').set('Origin', ORIGIN).set('Host', '127.0.0.1').set('Accept', 'application/json').type('form').send({
      purpose: 'Study abroad', destination: 'Malta', start_timeline: 'Within 3 months', study_level: 'Postgraduate (Master’s)',
      passport: 'Yes', previous_refusal: 'No', full_name: 'Tunde Test', mobile: '+2348055556666', email: `assess.${Date.now()}@test.local`, consent: '1',
    });
    expect(r.status).toBe(200);
    const e = await models.Enquiry.findOne({ where: { reference: r.body.reference } });
    expect(e.destination).toBe('Malta');
    const missing = await request(getApp()).post('/forms/study-visa-assessment/submit').set('Origin', ORIGIN).set('Host', '127.0.0.1').set('Accept', 'application/json').type('form').send({ purpose: 'Study abroad', previous_refusal: 'Yes' });
    expect(missing.status).toBe(422);
  });

  test('trip planner and visa refusal pages are live', async () => {
    const trip = await request(getApp()).get('/plan-your-trip');
    expect(trip.status).toBe(200);
    expect(trip.text).toContain('Parents visiting a student');
    const appeal = await request(getApp()).get('/visa-refusal-appeal');
    expect(appeal.status).toBe(200);
    expect(appeal.text).toContain('visa-refusal-review');
    expect(appeal.text).toContain('type="file"');
  });

  test('WhatsApp button pre-fills a message naming the page', async () => {
    await settings.setMany({ 'contact.whatsapp_button': true, 'contact.whatsapp': '+2348000000000', 'contact.whatsapp_page_message': 'Hello, I am interested in {page}.' });
    const r = await request(getApp()).get('/services/study-abroad');
    expect(r.text).toContain(encodeURIComponent('Hello, I am interested in Study Abroad.'));
  });
});

describe('Growth admin screens and permissions', () => {
  test('support staff see bookings, content editors manage downloads', async () => {
    const support = await login(await createUser(['customer-support']));
    expect((await support.agent.get('/admin/appointments')).status).toBe(200);
    expect((await support.agent.get('/admin/downloads')).status).toBe(403);
    expect((await support.agent.get('/admin/r/resources')).status).toBe(403);
    const editor = await login(await createUser(['content-editor']));
    expect((await editor.agent.get('/admin/appointments')).status).toBe(403);
    expect((await editor.agent.get('/admin/r/resources')).status).toBe(200);
    expect((await editor.agent.get('/admin/downloads')).status).toBe(200);
    const admin = await login(await createUser(['super-admin']));
    expect((await admin.agent.get('/admin/settings/booking')).status).toBe(200);
    expect((await admin.agent.get('/admin/downloads?format=csv')).status).toBe(200);
    const a = await models.Appointment.findOne({ order: [['id', 'DESC']] });
    expect((await admin.agent.get(`/admin/appointments/${a.id}`)).status).toBe(200);
  });

  test('private file upload for downloads needs CSRF and stores privately', async () => {
    const admin = await login(await createUser(['super-admin']));
    const noToken = await admin.agent.post('/admin/r/resources/upload-file').attach('file', Buffer.from('%PDF-1.4 x'), 'guide.pdf');
    expect(noToken.status).toBe(403);
    const r = await admin.agent.post('/admin/r/resources/upload-file').set('X-CSRF-Token', admin.csrf).attach('file', Buffer.from('%PDF-1.4 x'), { filename: 'guide.pdf', contentType: 'application/pdf' });
    expect(r.status).toBe(200);
    const m = await models.Media.findByPk(r.body.id);
    expect(m.visibility).toBe('private');
    fs.rmSync(require('../src/services/mediaService').absolutePath(m), { force: true });
  });
});
