'use strict';
const crypto = require('crypto');
const config = require('../../config');

/**
 * Paystack gateway adapter. Amounts are passed in MAJOR units (naira) and converted to
 * the smallest unit (kobo) here. The secret key never leaves the server.
 */
const paystack = {
  name: 'paystack',

  /** HTTP call to the Paystack API. Tests replace this function. */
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
      err.status = res.status;
      throw err;
    }
    return json;
  },

  isConfigured() { return /^sk_(test|live)_/.test(config.paystack.secretKey || ''); },
  mode() { return String(config.paystack.secretKey || '').startsWith('sk_live_') ? 'live' : 'test'; },
  toMinor(amount) { return Math.round(Number(amount) * 100); },
  fromMinor(amount) { return Number(amount) / 100; },

  async initialize({ email, amount, currency, reference, callbackUrl, metadata }) {
    const r = await this.http('POST', '/transaction/initialize', {
      email, amount: this.toMinor(amount), currency, reference, callback_url: callbackUrl, metadata,
    });
    if (!r.status || !r.data) throw new Error(r.message || 'Could not start the payment');
    return { authorizationUrl: r.data.authorization_url, accessCode: r.data.access_code, reference: r.data.reference };
  },

  /** Server-to-server verification of a transaction. */
  async verify(reference) {
    const r = await this.http('GET', `/transaction/verify/${encodeURIComponent(reference)}`);
    if (!r.status || !r.data) return { ok: false, status: 'unknown', message: r.message };
    const d = r.data;
    return {
      ok: true, status: d.status, reference: d.reference, amount: this.fromMinor(d.amount), currency: d.currency,
      paidAt: d.paid_at || d.paidAt || null, channel: d.channel || null, gatewayResponse: d.gateway_response || null,
      transactionId: d.id ? String(d.id) : null,
    };
  },

  /** Checks the x-paystack-signature header (HMAC SHA-512 of the raw body with the secret key). */
  verifySignature(rawBody, signature) {
    if (!this.isConfigured() || !signature || !rawBody) return false;
    const expected = crypto.createHmac('sha512', config.paystack.secretKey).update(rawBody).digest('hex');
    const a = Buffer.from(expected);
    const b = Buffer.from(String(signature));
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  },
};

module.exports = paystack;
