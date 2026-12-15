'use strict';
const config = require('../config');

/**
 * CSRF defence for PUBLIC endpoints (no session required): the request must come from our own origin.
 * Browsers always send Origin on cross-site POSTs, so a forged cross-site request is rejected.
 */
module.exports = function sameOrigin(req, res, next) {
  const origin = req.get('origin') || req.get('referer');
  if (!origin) return config.isProd ? res.status(403).json({ ok: false, error: 'Missing origin' }) : next();
  try {
    const host = new URL(origin).host;
    const allowed = [req.get('host'), new URL(config.appUrl).host];
    if (allowed.includes(host)) return next();
  } catch { /* fallthrough */ }
  return res.status(403).json({ ok: false, error: 'Cross-site request blocked' });
};
