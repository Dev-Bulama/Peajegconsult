'use strict';
const authService = require('../services/authService');
const { ForbiddenError } = require('../utils/errors');
const config = require('../config');

/** Attach req.user (with permissions) when a staff session exists; enforce idle/absolute expiry. */
async function loadSessionUser(req, res, next) {
  res.locals.user = null;
  if (!req.session || !req.session.userId) return next();
  const now = Date.now();
  const idleMs = config.sessionIdleMinutes * 60000;
  if (req.session.lastSeen && now - req.session.lastSeen > idleMs) {
    return req.session.regenerate(() => { req.session.flash = { warning: 'Your session expired. Please sign in again.' }; next(); });
  }
  req.session.lastSeen = now;
  const user = await authService.loadUser(req.session.userId);
  if (!user || (user.password_changed_at && req.session.loginAt && new Date(user.password_changed_at).getTime() > req.session.loginAt + 1000)) {
    delete req.session.userId;
    return next();
  }
  req.user = user;
  res.locals.user = user;
  res.locals.can = user.can;
  return next();
}

function requireAuth(req, res, next) {
  if (req.user) return next();
  if (req.xhr || req.path.startsWith('/api') || (req.get('accept') || '').includes('application/json')) return res.status(401).json({ ok: false, error: 'Please sign in.' });
  req.session.returnTo = req.originalUrl;
  return res.redirect('/admin/login');
}

/** Require ANY of the listed permissions. */
const can = (...perms) => (req, res, next) => {
  if (!req.user) return requireAuth(req, res, next);
  if (perms.some((p) => req.user.can(p))) return next();
  return next(new ForbiddenError());
};

module.exports = { loadSessionUser, requireAuth, can };
