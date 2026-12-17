'use strict';
const path = require('path');
const express = require('express');
const helmet = require('helmet');
const compression = require('compression');
const morgan = require('morgan');
const session = require('express-session');
const SequelizeStore = require('connect-session-sequelize')(session.Store);
const config = require('./config');
const { sequelize } = require('./models');
const { loadSessionUser } = require('./middleware/auth');
const flash = require('./middleware/flash');
const { notFound, errorHandler } = require('./middleware/errors');
const h = require('./utils/viewHelpers');

/** Fingerprint of the site's own CSS/JS, used as ?v= so browsers and CDNs fetch fresh files after every deploy. */
function computeAssetVersion() {
  const crypto = require('crypto');
  const fs = require('fs');
  const hash = crypto.createHash('sha1');
  for (const f of ['css/site.css', 'css/admin.css', 'js/site.js', 'js/admin/admin.js', 'js/admin/builder.js']) {
    try { hash.update(fs.readFileSync(path.join(config.root, 'public', f))); } catch { /* missing file: skip */ }
  }
  return hash.digest('hex').slice(0, 10);
}

function buildApp() {
  const app = express();
  app.disable('x-powered-by');
  app.locals.assetVersion = computeAssetVersion();
  app.set('trust proxy', /^\d+$/.test(config.trustProxy) ? Number(config.trustProxy) : config.trustProxy);
  app.set('view engine', 'ejs');
  app.set('views', path.join(__dirname, 'views'));
  if (config.isProd) app.set('view cache', true);

  // Security headers. Public pages allow admin-approved third-party scripts (analytics, chat widgets) over HTTPS.
  app.use((req, res, next) => {
    const isAdmin = req.path.startsWith('/admin');
    helmet({
      contentSecurityPolicy: {
        useDefaults: false,
        directives: {
          'default-src': ["'self'"],
          'script-src': isAdmin ? ["'self'", "'unsafe-inline'", "'unsafe-eval'"] : ["'self'", "'unsafe-inline'", 'https:'],
          'style-src': ["'self'", "'unsafe-inline'", 'https:'],
          'img-src': ["'self'", 'data:', 'blob:', 'https:'],
          'font-src': ["'self'", 'data:', 'https:'],
          'connect-src': isAdmin ? ["'self'"] : ["'self'", 'https:', 'wss:'],
          'frame-src': ["'self'", 'https:'],
          'media-src': ["'self'", 'https:', 'blob:'],
          'object-src': ["'none'"],
          'base-uri': ["'self'"],
          'form-action': ["'self'", 'https:'],
          'frame-ancestors': ["'self'"],
          ...(config.isProd ? { 'upgrade-insecure-requests': [] } : {}),
        },
      },
      crossOriginEmbedderPolicy: false,
      crossOriginResourcePolicy: { policy: 'same-site' },
      hsts: config.isProd ? { maxAge: 15552000, includeSubDomains: true } : false,
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    })(req, res, next);
  });
  app.use(compression());
  if (!config.isTest) app.use(morgan(config.isProd ? 'combined' : 'dev', { skip: (req) => /^\/(css|js|images|vendor|uploads)\//.test(req.path) }));

  // Static assets
  const staticOpts = { maxAge: config.isProd ? '7d' : 0, index: false };
  app.use(express.static(path.join(config.root, 'public'), staticOpts));
  app.use('/uploads', express.static(config.uploads.publicDir, { ...staticOpts, maxAge: config.isProd ? '30d' : 0, dotfiles: 'deny' }));
  const nm = (p) => path.join(config.root, 'node_modules', p);
  app.use('/vendor/alpine', express.static(nm('alpinejs/dist'), staticOpts));
  app.use('/vendor/sortable', express.static(nm('sortablejs'), staticOpts));
  app.use('/vendor/tinymce', express.static(nm('tinymce'), staticOpts));
  app.use('/vendor/chartjs', express.static(nm('chart.js/dist'), staticOpts));
  app.use('/vendor/fontawesome', express.static(nm('@fortawesome/fontawesome-free'), staticOpts));
  app.use('/vendor/flags', express.static(nm('flag-icons'), staticOpts));


  // Payment webhooks need the RAW body for signature checks: mounted before the body parsers and sessions.
  app.use('/webhooks', require('./routes/webhooks'));

  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true, limit: '2mb' }));

  const store = new SequelizeStore({ db: sequelize, table: 'Session', checkExpirationInterval: 15 * 60000, expiration: config.sessionIdleMinutes * 60000 });
  app.use(session({
    name: 'peajeg.sid',
    secret: config.sessionSecret,
    store,
    resave: false,
    saveUninitialized: false,
    rolling: true,
    cookie: { httpOnly: true, sameSite: 'lax', secure: config.secureCookies, maxAge: config.sessionIdleMinutes * 60000 },
  }));
  app.locals.sessionStore = store;

  app.use(flash);
  app.use((req, res, next) => {
    res.locals.h = h;
    res.locals.appUrl = config.appUrl;
    res.locals.currentPath = req.path;
    res.locals.query = req.query;
    res.locals.formErrors = (req.session && req.session.formErrors) || {};
    res.locals.old = (req.session && req.session.oldInput) || {};
    if (req.session) { delete req.session.formErrors; delete req.session.oldInput; }
    res.locals.can = () => false;
    next();
  });
  app.use(loadSessionUser);

  app.get('/healthz', (req, res) => res.json({ ok: true }));
  app.use('/cron', require('./routes/cron'));
  app.use('/admin', require('./routes/admin'));
  app.use('/', require('./routes/public'));

  app.use(notFound);
  app.use(errorHandler);
  return app;
}

module.exports = buildApp;
