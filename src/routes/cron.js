'use strict';
const express = require('express');
const crypto = require('crypto');
const config = require('../config');
const scheduler = require('../services/scheduler');

const router = express.Router();
router.get('/run', async (req, res) => {
  const t = String(req.query.token || '');
  if (!config.cronToken || t.length !== config.cronToken.length || !crypto.timingSafeEqual(Buffer.from(t), Buffer.from(config.cronToken))) return res.status(403).json({ ok: false });
  res.json({ ok: true, result: await scheduler.runAll() });
});
module.exports = router;
