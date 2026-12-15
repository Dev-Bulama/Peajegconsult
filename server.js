'use strict';
/**
 * Production entry point (Hostinger hPanel → Node.js app → Entry file: server.js).
 */
const config = require('./src/config');
const buildApp = require('./src/app');
const { sequelize } = require('./src/models');
const scheduler = require('./src/services/scheduler');

(async () => {
  try {
    await sequelize.authenticate();
  } catch (e) {
    console.error('[startup] Cannot connect to MySQL. Check DB_* values in .env:', e.message);
    process.exit(1);
  }
  const app = buildApp();
  const server = app.listen(config.port, () => console.log(`[startup] PEAJEG CMS listening on port ${config.port} (${config.env})`));
  if (config.enableInternalScheduler) scheduler.start();
  const shutdown = () => { scheduler.stop(); server.close(() => sequelize.close().then(() => process.exit(0))); };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
})();
