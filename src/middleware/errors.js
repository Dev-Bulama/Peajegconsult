'use strict';
const config = require('../config');

function wantsJson(req) {
  return req.xhr || req.path.startsWith('/api') || req.originalUrl.includes('/api/') || (req.get('accept') || '').includes('application/json') || (req.get('content-type') || '').includes('application/json');
}

function notFound(req, res) {
  res.status(404);
  if (wantsJson(req)) return res.json({ ok: false, error: 'Not found' });
  if (req.originalUrl.startsWith('/admin')) return res.render('admin/error', { title: 'Not found', status: 404, message: 'The page you were looking for does not exist.', layoutBare: !req.user });
  return res.render('public/error', { status: 404, title: 'Page not found', message: 'Sorry, the page you were looking for could not be found.' });
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  const status = err.status || err.statusCode || 500;
  if (err.code === 'LIMIT_FILE_SIZE') { err.expose = true; err.message = `File is too large (max ${config.uploads.maxSizeMb} MB).`; }
  const expose = err.expose || status < 500;
  if (status >= 500 && !config.isTest) console.error('[error]', req.method, req.originalUrl, err);
  const message = expose ? err.message : 'Something went wrong on our side. Please try again later.';
  res.status(status === 413 ? 413 : (err.code === 'LIMIT_FILE_SIZE' ? 413 : status));
  if (wantsJson(req)) return res.json({ ok: false, error: message, details: err.details || undefined });
  // Classic form posts: bounce back with a flash where possible
  if (req.method === 'POST' && expose && req.flash && req.get('referer') && status !== 403) {
    req.flash('error', message);
    if (err.details) req.session.formErrors = err.details;
    if (req.body) { const { _csrf, password, ...rest } = req.body; req.session.oldInput = rest; }
    return res.redirect(req.get('referer'));
  }
  if (req.originalUrl.startsWith('/admin')) return res.render('admin/error', { title: 'Error', status, message, layoutBare: !req.user });
  return res.render('public/error', { status, title: status === 404 ? 'Page not found' : 'Error', message });
}

module.exports = { notFound, errorHandler, wantsJson };
