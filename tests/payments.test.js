const crypto = require('crypto');
const { request, getApp, models, createUser, login, ORIGIN } = require('./helpers');
const config = require('../src/config');
const settings = require('../src/services/settingsService');
const payments = require('../src/services/paymentService');
const paystack = require('../src/services/payments/paystack');
const mail = require('../src/services/mailService');

const SECRET = 'sk_test_unit_only_not_a_real_key';
const realHttp = paystack.http;
const originalKey = config.paystack.secretKey;

/** Fake Paystack: remembers initialised transactions and answers verify calls from `gateway`. */
const gateway = { calls: [], verify: {} };
function fakeHttp(method, path, body) {
  gateway.calls.push({ method, path, body });
  if (path === '/transaction/initialize') {
    return Promise.resolve({ status: true, data: { authorization_url: `https://checkout.paystack.test/${body.reference}`, access_code: 'ac', reference: body.reference } });
  }
  const m = /^\/transaction\/verify\/(.+)$/.exec(path);
  if (m) {
    const ref = decodeURIComponent(m[1]);
    const v = gateway.verify[ref];
    return Promise.resolve(v ? { status: true, data: { reference: ref, ...v } } : { status: false, message: 'Transaction reference not found' });
  }
  return Promise.reject(new Error(`unexpected ${method} ${path}`));
}

const post = (url, body) => request(getApp()).post(url).set('Origin', ORIGIN).set('Host', '127.0.0.1').type('form').send(body);
const refFrom = (location) => /PJP-[A-F0-9]{20}/.exec(location)[0];
const sign = (raw) => crypto.createHmac('sha512', SECRET).update(raw).digest('hex');
const payer = { name: 'Ada Test', email: 'ada.payer@test.local', phone: '+2348000000000' };

let fixed; let custom;
beforeAll(async () => {
  config.paystack.secretKey = SECRET;
  paystack.http = fakeHttp;
  await settings.setMany({ 'payments.enabled': true, 'payments.terms': '' });
  const tag = Date.now();
  fixed = await models.PaymentItem.create({ name: 'Test consultation fee', slug: `test-consult-${tag}`, amount_type: 'fixed', amount: 15000, currency: 'NGN', is_active: true });
  custom = await models.PaymentItem.create({ name: 'Test visa assistance', slug: `test-visa-${tag}`, amount_type: 'custom', min_amount: 5000, currency: 'NGN', is_active: true });
});
afterAll(async () => {
  paystack.http = realHttp;
  config.paystack.secretKey = originalKey;
  await settings.setMany({ 'payments.enabled': false });
  await models.sequelize.close();
});

describe('Paystack payments', () => {
  test('payments page is unavailable (503) when switched off', async () => {
    await settings.setMany({ 'payments.enabled': false });
    const r = await request(getApp()).get('/pay');
    await settings.setMany({ 'payments.enabled': true });
    expect(r.status).toBe(503);
    expect((await request(getApp()).get('/pay')).status).toBe(200);
  });

  test('fixed fee: the server sets the amount (in kobo) whatever the form says', async () => {
    const r = await post(`/pay/${fixed.slug}`, { ...payer, amount: '1' });
    expect(r.status).toBe(303);
    expect(r.headers.location).toMatch(/^https:\/\/checkout\.paystack\.test\/PJP-/);
    const init = gateway.calls.filter((c) => c.path === '/transaction/initialize').pop();
    expect(init.body.amount).toBe(1500000);
    expect(init.body.currency).toBe('NGN');
    const p = await models.Payment.findOne({ where: { reference: refFrom(r.headers.location) } });
    expect(p.status).toBe('pending');
    expect(Number(p.amount)).toBe(15000);
  });

  test('custom amount below the minimum is refused; invalid email is refused', async () => {
    const low = await post(`/pay/${custom.slug}`, { ...payer, amount: '100' });
    expect(low.status).toBe(422);
    const badEmail = await post(`/pay/${custom.slug}`, { ...payer, email: 'not-an-email', amount: '6000' });
    expect(badEmail.status).toBe(422);
  });

  test('callback verifies with Paystack, marks paid once and emails one receipt', async () => {
    const r = await post(`/pay/${custom.slug}`, { ...payer, amount: '7500' });
    const ref = refFrom(r.headers.location);
    gateway.verify[ref] = { status: 'success', amount: 750000, currency: 'NGN', channel: 'card', gateway_response: 'Approved', id: 999, paid_at: new Date().toISOString() };
    const sent = [];
    const orig = mail.sendTemplate;
    mail.sendTemplate = async (key, to, vars) => { sent.push(key); return orig.call(mail, key, to, vars); };
    try {
      const cb = await request(getApp()).get(`/payments/callback?reference=${ref}&trxref=${ref}`);
      expect(cb.status).toBe(303);
      expect(cb.headers.location).toBe(`/payments/receipt/${ref}`);
      await request(getApp()).get(`/payments/callback?reference=${ref}`); // a second visit must not repeat side effects
    } finally { mail.sendTemplate = orig; }
    const p = await models.Payment.findOne({ where: { reference: ref } });
    expect(p.status).toBe('success');
    expect(p.channel).toBe('card');
    expect(sent.filter((k) => k === 'payment.receipt')).toHaveLength(1);
    const receipt = await request(getApp()).get(`/payments/receipt/${ref}`);
    expect(receipt.status).toBe(200);
    expect(receipt.text).toContain(ref);
    expect(receipt.headers['x-robots-tag'] || receipt.text).toMatch(/noindex/);
  });

  test('a verified amount that does not match is marked failed, never paid', async () => {
    const r = await post(`/pay/${fixed.slug}`, payer);
    const ref = refFrom(r.headers.location);
    gateway.verify[ref] = { status: 'success', amount: 100, currency: 'NGN' }; // ₦1 instead of ₦15,000
    await request(getApp()).get(`/payments/callback?reference=${ref}`);
    const p = await models.Payment.findOne({ where: { reference: ref } });
    expect(p.status).toBe('failed');
    expect(p.paid_at).toBeNull();
  });

  test('webhook: bad signature 401; signed event re-verifies; duplicates are ignored', async () => {
    const r = await post(`/pay/${fixed.slug}`, payer);
    const ref = refFrom(r.headers.location);
    const raw = JSON.stringify({ event: 'charge.success', data: { reference: ref, amount: 1500000, currency: 'NGN' } });
    const bad = await request(getApp()).post('/webhooks/paystack').set('Content-Type', 'application/json').set('x-paystack-signature', 'f'.repeat(128)).send(raw);
    expect(bad.status).toBe(401);
    // Signed, but Paystack's API has not confirmed it yet: the payload alone must not mark it paid.
    const early = await request(getApp()).post('/webhooks/paystack').set('Content-Type', 'application/json').set('x-paystack-signature', sign(raw)).send(raw);
    expect(early.status).toBe(200);
    expect((await models.Payment.findOne({ where: { reference: ref } })).status).toBe('pending');

    gateway.verify[ref] = { status: 'success', amount: 1500000, currency: 'NGN', channel: 'bank_transfer' };
    const raw2 = JSON.stringify({ event: 'charge.success', data: { reference: ref, id: 1 } });
    const ok = await request(getApp()).post('/webhooks/paystack').set('Content-Type', 'application/json').set('x-paystack-signature', sign(raw2)).send(raw2);
    expect(ok.status).toBe(200);
    expect((await models.Payment.findOne({ where: { reference: ref } })).status).toBe('success');
    const again = await request(getApp()).post('/webhooks/paystack').set('Content-Type', 'application/json').set('x-paystack-signature', sign(raw2)).send(raw2);
    expect(again.status).toBe(200);
    const logs = await models.PaymentWebhook.findAll({ where: { reference: ref } });
    expect(logs.map((l) => l.result)).toEqual(expect.arrayContaining(['rejected: bad signature', 'duplicate', 'payment success']));
  });

  test('payment link: staff send it from an enquiry; paying moves the enquiry on', async () => {
    const customer = await models.Customer.create({ name: 'Link Client', email: `link${Date.now()}@test.local` });
    const enquiry = await models.Enquiry.create({ reference: `ENQ-T${Date.now().toString().slice(-6)}`, customer_id: customer.id, status: 'contacted', message: 'Need help with a visa' });
    const support = await createUser(['customer-support']);
    const { agent, csrf } = await login(support);
    const page = await agent.get(`/admin/enquiries/${enquiry.id}`);
    expect(page.text).toContain('Request payment');
    const res = await agent.post('/admin/payments/links').type('form').send({ _csrf: csrf, enquiry_id: enquiry.id, description: 'Visa assistance — first instalment', amount: '25000', name: customer.name, email: customer.email, send_email: '1' });
    expect(res.status).toBe(302);
    expect(res.headers.location).toBe(`/admin/enquiries/${enquiry.id}`);
    const link = await models.PaymentRequest.findOne({ where: { enquiry_id: enquiry.id } });
    expect(link.token).toMatch(/^[a-f0-9]{48}$/);
    expect(mail.lastMessage && JSON.stringify(mail.lastMessage)).toContain(link.token);
    await enquiry.reload();
    expect(enquiry.status).toBe('awaiting_payment');

    expect((await request(getApp()).get(`/pay/r/${link.token}`)).status).toBe(200);
    const start = await post(`/pay/r/${link.token}`, { name: customer.name, email: customer.email, amount: '1' });
    expect(start.status).toBe(303);
    const ref = refFrom(start.headers.location);
    gateway.verify[ref] = { status: 'success', amount: 2500000, currency: 'NGN' };
    await payments.confirm(ref);
    await link.reload(); await enquiry.reload();
    expect(link.status).toBe('paid');
    expect(enquiry.status).toBe('in_progress');
    const p = await models.Payment.findOne({ where: { reference: ref } });
    expect(p.enquiry_id).toBe(enquiry.id);
    // A paid link cannot be paid again.
    const twice = await post(`/pay/r/${link.token}`, { name: customer.name, email: customer.email });
    expect(twice.status).not.toBe(303);
  });

  test('expired and cancelled links are refused; unknown tokens are 404', async () => {
    const mk = (extra) => models.PaymentRequest.create({ token: crypto.randomBytes(24).toString('hex'), description: 'Test', amount: 1000, currency: 'NGN', name: 'X', email: 'x@test.local', status: 'open', ...extra });
    const expired = await mk({ expires_at: new Date(Date.now() - 86400000) });
    const cancelled = await mk({ status: 'cancelled' });
    for (const l of [expired, cancelled]) {
      const r = await post(`/pay/r/${l.token}`, { name: 'X', email: 'x@test.local' });
      expect(r.status).not.toBe(303);
    }
    expect((await request(getApp()).get(`/pay/r/${'0'.repeat(48)}`)).status).toBe(404);
    expect((await request(getApp()).get('/payments/receipt/PJP-NOTREAL')).status).toBe(404);
  });

  test('RBAC: customer support can view payments and send links but not manage fees or settings', async () => {
    const support = await createUser(['customer-support']);
    const { agent } = await login(support);
    expect((await agent.get('/admin/payments')).status).toBe(200);
    expect((await agent.get('/admin/payments/links')).status).toBe(200);
    expect((await agent.get('/admin/r/fees')).status).toBe(403);
    expect((await agent.get('/admin/settings/payments')).status).toBe(403);
    const editor = await createUser(['content-editor']);
    const e = await login(editor);
    expect((await e.agent.get('/admin/payments')).status).toBe(403);
  });

  test('admin payments list and detail render for administrators', async () => {
    const admin = await createUser(['administrator']);
    const { agent } = await login(admin);
    const list = await agent.get('/admin/payments');
    expect(list.status).toBe(200);
    const p = await models.Payment.findOne({ where: { status: 'success' } });
    const show = await agent.get(`/admin/payments/${p.id}`);
    expect(show.status).toBe(200);
    expect(show.text).toContain(p.reference);
    expect((await agent.get('/admin/r/fees')).status).toBe(200);
    expect((await agent.get('/admin/settings/payments')).status).toBe(200);
    const csv = await agent.get('/admin/payments?format=csv');
    expect(csv.headers['content-type']).toMatch(/csv/);
  });
});
