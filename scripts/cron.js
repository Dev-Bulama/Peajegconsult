#!/usr/bin/env node
'use strict';
/** One-off run of scheduled jobs (scheduled blog emails to subscribers, email retries, housekeeping). For hPanel Cron Jobs. */
const sequelize = require('../src/config/database');

(async () => {
  try { const r = await require('../src/services/scheduler').runAll(); console.log(JSON.stringify(r)); } catch (e) { console.error('Cron failed:', e.message); process.exitCode = 1; }
  await sequelize.close();
})();
