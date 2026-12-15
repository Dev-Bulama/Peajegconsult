'use strict';
const crypto = require('crypto');
const config = require('../../config');

/**
 * Paystack gateway adapter. Implements the gateway interface used by subscriptionService:
 *   isConfigured(), initialize(), verify(reference), verifySignature(rawBody, sig), disableSubscription(), refund()
 * Amounts are passed in MAJOR units (naira) and converted to kobo here.
 */
const gateway = {
  name: 'paystack',
  // Injectable HTTP function (tests replace this). Signature: (method, path, body) => parsed JSON
  async http(method, path, body) {
    const res = await fetch(`${config.paystack.baseUrl}${path}`, {
      method,
      headers: { Authorization: `Bearer ${config.paystack.secretKey}`, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(20000),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok && !json.status) {
      const err = new Error(json.message || `Paystack request failed (${res.status})`);
      err.status = res.status; throw err;
    }
    return json;
  },
  isConfigured() { return !!config.paystack.secretKey; },
  toMinor(amount) { return Math.round(Number(amount) * 100); },
  fromMinor(amount) { return Number(amount) / 100; },

  async initialize({ email, amount, currency, reference, callbackUrl, metadata, planCode }) {
    const body = { email, amount: this.toMinor(amount), currency, reference, callback_url: callbackUrl, metadata };
    if (planCode) body.plan = planCode; // Paystack creates the recurring subscription after the first successful charge
    const r = await this.http('POST', '/transaction/initialize', body);
    if (!r.status) throw new Error(r.message || 'Could not initialise payment');
    return { authorizationUrl: r.data.authorization_url, accessCode: r.data.access_code, reference: r.data.reference };
  },

  /** Server-to-server verification. Returns a normalised result. */
  async verify(reference) {
    const r = await this.http('GET', `/transaction/verify/${encodeURIComponent(reference)}`);
    if (!r.status || !r.data) return { ok: false, status: 'unknown', message: r.message };
    const d = r.data;
    return {
      ok: true, status: d.status, reference: d.reference, amount: this.fromMinor(d.amount), currency: d.currency,
      paidAt: d.paid_at || d.paidAt, channel: d.channel, gatewayResponse: d.gateway_response, transactionId: d.id ? String(d.id) : null,
      customerCode: d.customer ? d.customer.customer_code : null, customerEmail: d.customer ? d.customer.email : null,
      planCode: d.plan && typeof d.plan === 'object' ? d.plan.plan_code : (d.plan || null), raw: d,
    };
  },

  verifySignature(rawBody, signature) {
    if (!config.paystack.secretKey || !signature || !rawBody) return false;
    const expected = crypto.createHmac('sha512', config.paystack.secretKey).update(rawBody).digest('hex');
    const a = Buffer.from(expected); const b = Buffer.from(String(signature));
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  },

  async disableSubscription(code, token) {
    return this.http('POST', '/subscription/disable', { code, token });
  },

  async refund(transactionId, amount) {
    const body = { transaction: transactionId };
    if (amount) body.amount = this.toMinor(amount);
    return this.http('POST', '/refund', body);
  },
};

module.exports = gateway;
