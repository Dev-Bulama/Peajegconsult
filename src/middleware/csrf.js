'use strict';
const crypto = require('crypto');
const { AppError } = require('../utils/errors');

/** Synchronizer-token CSRF protection (token in session; sent as form field `_csrf` or header `X-CSRF-Token`). */
function csrf(req, res, next) {
  if (!req.session) return next();
  if (!req.session.csrfToken) req.session.csrfToken = crypto.randomBytes(24).toString('hex');
  res.locals.csrfToken = req.session.csrfToken;
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const sent = (req.body && req.body._csrf) || req.get('x-csrf-token') || (req.query && req.query._csrf);
  const a = Buffer.from(String(sent || ''));
  const b = Buffer.from(req.session.csrfToken);
  if (a.length === b.length && crypto.timingSafeEqual(a, b)) return next();
  return next(new AppError('Your form expired. Please refresh the page and try again.', 403));
}

module.exports = csrf;
