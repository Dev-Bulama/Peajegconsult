'use strict';
const express = require('express');
const { rateLimit } = require('express-rate-limit');
const payments = require('../services/paymentService');

/**
 * Paystack webhook (set in Paystack → Settings → API Keys & Webhooks):
 *   https://<your-domain>/webhooks/paystack
 * Needs the RAW body to check the signature, so it is mounted before the body parsers.
 */
const router = express.Router();
router.post('/paystack', rateLimit({ windowMs: 60000, limit: 120, standardHeaders: true, legacyHeaders: false }), express.raw({ type: '*/*', limit: '1mb' }), async (req, res) => {
  try {
    const { status } = await payments.handleWebhook(req.body, req.get('x-paystack-signature'));
    res.status(status).json({ ok: status === 200 });
  } catch (e) {
    console.error('[webhook] processing failed', e.message);
    res.status(500).json({ ok: false }); // Paystack retries on non-200
  }
});
module.exports = router;
