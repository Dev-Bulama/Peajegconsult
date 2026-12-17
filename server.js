'use strict';
/**
 * Production entry point (Hostinger hPanel → Node.js app → Entry file: server.js).
 */
const http = require('http');
const config = require('./src/config');
const { sequelize } = require('./src/models');
const scheduler = require('./src/services/scheduler');

/** While the database is unreachable, answer with a plain status page (details go to the log only). */
function fallback(message) {
  const server = http.createServer((req, res) => {
    res.writeHead(503, { 'Content-Type': 'text/html; charset=utf-8', 'Retry-After': '60', 'Cache-Control': 'no-store' });
    res.end(`<!doctype html><meta charset="utf-8"><meta name="robots" content="noindex"><title>Website starting</title><body style="font:16px system-ui;max-width:640px;margin:15vh auto;padding:0 1rem;color:#1c2b3a"><h1>The website is not available yet</h1><p>${message}</p></body>`);
  });
  server.listen(config.port, () => console.log(`[startup] Fallback page on port ${config.port}`));
  // Try again every minute; a restart picks up corrected settings.
  setTimeout(() => process.exit(1), 60000).unref();
}

(async () => {
  try {
    await sequelize.authenticate();
  } catch (e) {
    console.error('[startup] Cannot connect to MySQL. Check the DB_HOST, DB_NAME, DB_USER and DB_PASSWORD environment variables:', e.message);
    return fallback('The database connection is not configured correctly. If you manage this site, check the DB_ environment variables in hPanel and the app log.');
  }
  if (config.autoSetup) {
    try { await require('./src/db/autoSetup').run(); } catch (e) {
      console.error('[startup] Automatic setup failed:', e);
      return fallback('Setting up the database failed. If you manage this site, see the app log in hPanel.');
    }
  }
  const buildApp = require('./src/app');
  const app = buildApp();
  const server = app.listen(config.port, () => console.log(`[startup] PEAJEG CMS listening on port ${config.port} (${config.env})`));
  if (config.enableInternalScheduler) scheduler.start();
  const shutdown = () => { scheduler.stop(); server.close(() => sequelize.close().then(() => process.exit(0))); };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
})();
