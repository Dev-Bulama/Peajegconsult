const crypto = require('crypto');
const { request, getApp, models, ORIGIN } = require('./helpers');
const config = require('../src/config');
const paystack = require('../src/services/payments/paystack');
const subs = require('../src/services/subscriptionService');

const SECRET = 'sk_test_unit_secret';
let calls = [];
let verifyResponse;
const realHttp = paystack.http;

beforeAll(async () => {
  config.paystack.secretKey = SECRET;
  config.paystack.publicKey = 'pk_test_x';
  paystack.http = async (method, path, body) => {
    calls.push({ method, path, body });
    if (path === '/transaction/initialize') return { status: true, data: { authorization_url: 'https://checkout.paystack.test/abc', access_code: 'abc', reference: body.reference } };
    if (path.startsWith('/transaction/verify/')) return verifyResponse(decodeURIComponent(path.split('/').pop()));
    if (path === '/subscription/disable') return { status: true };
    return { status: false, message: 'unexpected' };
  };
  await models.SubscriptionPlan.bulkCreate([
    { name: 'Visa Support Monthly', slug: 'visa-monthly', price: 25000, currency: 'NGN', billing_interval: 'monthly', is_active: true },
    { name: 'Free Newsletter Plus', slug: 'free-plus', price: 0, currency: 'NGN', billing_interval: 'monthly', is_active: true },
    { name: 'Trial Plan', slug: 'trial-plan', price: 5000, currency: 'NGN', billing_interval: 'monthly', trial_days: 7, is_active: true },
  ]);
});
afterAll(async () => { paystack.http = realHttp; await models.sequelize.close(); });

const checkout = (slug, body) => request(getApp()).post(`/plans/${slug}/checkout`).set('Origin', ORIGIN).set('Host', '127.0.0.1').type('form').send(body);
const okVerify = (amountKobo, currency = 'NGN') => (ref) => ({ status: true, data: { status: 'success', reference: ref, amount: amountKobo, currency, paid_at: new Date().toISOString(), channel: 'card', gateway_response: 'Successful', id: 987654, customer: { customer_code: 'CUS_x', email: 'buyer@example.com' } } });
const sign = (raw) => crypto.createHmac('sha512', SECRET).update(raw).digest('hex');

describe('Subscriptions & Paystack payments', () => {
  test('pricing page shows active plans', async () => {
    const r = await request(getApp()).get('/plans/visa-monthly/checkout');
    expect(r.status).toBe(200);
    expect(r.text).toContain('Visa Support Monthly');
  });

  test('paid checkout creates PENDING records and redirects to Paystack; callback alone does not activate', async () => {
    calls = [];
    const r = await checkout('visa-monthly', { name: 'Buyer', email: 'buyer@example.com', phone: '0801' });
    expect(r.status).toBe(303);
    expect(r.headers.location).toBe('https://checkout.paystack.test/abc');
    const init = calls.find((c) => c.path === '/transaction/initialize');
    expect(init.body.amount).toBe(2500000); // kobo
    const payment = await models.Payment.findOne({ where: { reference: init.body.reference }, include: [{ model: models.Subscription, as: 'subscription' }] });
    expect(payment.status).toBe('pending');
    expect(payment.subscription.status).toBe('pending');

    // Gateway says the transaction failed → visiting the callback must NOT activate anything.
    verifyResponse = (ref) => ({ status: true, data: { status: 'failed', reference: ref, amount: 2500000, currency: 'NGN', gateway_response: 'Declined' } });
    await request(getApp()).get(`/payments/callback?reference=${payment.reference}`);
    await payment.reload(); await payment.subscription.reload();
    expect(payment.status).toBe('failed');
    expect(payment.subscription.status).toBe('failed');
  });

  test('successful server-side verification activates the subscription (idempotent)', async () => {
    calls = [];
    await checkout('visa-monthly', { name: 'Buyer', email: 'buyer@example.com' });
    const ref = calls.find((c) => c.path === '/transaction/initialize').body.reference;
    verifyResponse = okVerify(2500000);
    const cb = await request(getApp()).get(`/payments/callback?reference=${ref}`);
    expect(cb.status).toBe(200);
    const p = await models.Payment.findOne({ where: { reference: ref }, include: [{ model: models.Subscription, as: 'subscription' }] });
    expect(p.status).toBe('success');
    expect(p.verified_at).toBeTruthy();
    expect(p.subscription.status).toBe('active');
    expect(new Date(p.subscription.current_period_end) > new Date()).toBe(true);
    const end = p.subscription.current_period_end;
    await request(getApp()).get(`/payments/callback?reference=${ref}`); // replay
    await p.subscription.reload();
    expect(String(p.subscription.current_period_end)).toBe(String(end));
  });

  test('amount mismatch from the gateway is NOT accepted', async () => {
    calls = [];
    await checkout('visa-monthly', { name: 'Cheat', email: 'cheat@example.com' });
    const ref = calls.find((c) => c.path === '/transaction/initialize').body.reference;
    verifyResponse = okVerify(100); // ₦1 instead of ₦25,000
    await request(getApp()).get(`/payments/callback?reference=${ref}`);
    const p = await models.Payment.findOne({ where: { reference: ref } });
    expect(p.status).not.toBe('success');
  });

  test('webhook with invalid signature is rejected and never processed', async () => {
    const raw = JSON.stringify({ event: 'charge.success', data: { reference: 'whatever', amount: 1 } });
    const r = await request(getApp()).post('/webhooks/paystack').set('Content-Type', 'application/json').set('x-paystack-signature', 'bad').send(raw);
    expect(r.status).toBe(401);
    const log = await models.PaymentWebhook.findOne({ where: { status: 'rejected' } });
    expect(log.signature_valid).toBe(false);
  });

  test('signed charge.success webhook activates a pending payment after re-verifying; duplicates are ignored', async () => {
    calls = [];
    await checkout('visa-monthly', { name: 'Hook', email: 'hook@example.com' });
    const ref = calls.find((c) => c.path === '/transaction/initialize').body.reference;
    verifyResponse = okVerify(2500000);
    const raw = JSON.stringify({ event: 'charge.success', data: { reference: ref, amount: 2500000, currency: 'NGN', status: 'success' } });
    const r = await request(getApp()).post('/webhooks/paystack').set('Content-Type', 'application/json').set('x-paystack-signature', sign(raw)).send(raw);
    expect(r.status).toBe(200);
    expect(calls.some((c) => c.path === `/transaction/verify/${ref}`)).toBe(true);
    const p = await models.Payment.findOne({ where: { reference: ref } });
    expect(p.status).toBe('success');
    const again = await request(getApp()).post('/webhooks/paystack').set('Content-Type', 'application/json').set('x-paystack-signature', sign(raw)).send(raw);
    expect(again.status).toBe(200);
    expect(await models.PaymentWebhook.count({ where: { reference: ref } })).toBe(1);
  });

  test('free plan activates without payment; trial plan starts trialing', async () => {
    await checkout('free-plus', { name: 'Free', email: 'free@example.com' });
    const free = await models.Subscription.findOne({ include: [{ model: models.Customer, as: 'customer', where: { email: 'free@example.com' } }] });
    expect(free.status).toBe('active');
    await checkout('trial-plan', { name: 'Trial', email: 'trial@example.com' });
    const trial = await models.Subscription.findOne({ include: [{ model: models.Customer, as: 'customer', where: { email: 'trial@example.com' } }] });
    expect(trial.status).toBe('trialing');
    expect(trial.trial_ends_at).toBeTruthy();
  });

  test('maintenance expires lapsed subscriptions', async () => {
    const plan = await models.SubscriptionPlan.findOne({ where: { slug: 'visa-monthly' } });
    const s = await models.Subscription.create({ reference: `SUB_old_${Date.now()}`, plan_id: plan.id, status: 'active', current_period_end: new Date(Date.now() - 10 * 86400000) });
    await subs.runMaintenance();
    await s.reload();
    expect(s.status).toBe('expired');
  });

  test('checkout is refused when the gateway is not configured', async () => {
    config.paystack.secretKey = '';
    const r = await checkout('visa-monthly', { name: 'X', email: 'x@example.com' });
    expect(r.status).toBeGreaterThanOrEqual(400);
    config.paystack.secretKey = SECRET;
  });
});
