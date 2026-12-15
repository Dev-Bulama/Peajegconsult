'use strict';
const express = require('express');
const subs = require('../services/subscriptionService');

const router = express.Router();
router.post('/paystack', express.raw({ type: '*/*', limit: '1mb' }), async (req, res) => {
  try {
    const result = await subs.handleWebhook(req.body, req.get('x-paystack-signature'));
    if (result.rejected) return res.status(401).json({ ok: false });
    return res.status(200).json({ ok: true });
  } catch (e) {
    console.error('[webhook] processing failed', e.message);
    return res.status(500).json({ ok: false }); // Paystack retries on non-200
  }
});
module.exports = router;
