#!/usr/bin/env node
'use strict';
/** Usage: node scripts/migrate.js [up|down|status]   (npm run migrate / migrate:down / migrate:status) */
const { migrator } = require('../src/db/migrator');
const sequelize = require('../src/config/database');

(async () => {
  const cmd = process.argv[2] || 'up';
  const m = migrator({ info: (e) => console.log(`  ${e.event}: ${e.name}`), warn: console.warn, error: console.error, debug: () => {} });
  try {
    if (cmd === 'up') { const done = await m.up(); console.log(done.length ? `Applied ${done.length} migration(s).` : 'Database is up to date.'); }
    else if (cmd === 'down') { await m.down(); console.log('Reverted the last migration.'); }
    else if (cmd === 'status') {
      console.log('Executed:', (await m.executed()).map((x) => x.name).join(', ') || '(none)');
      console.log('Pending :', (await m.pending()).map((x) => x.name).join(', ') || '(none)');
    } else throw new Error(`Unknown command "${cmd}"`);
  } catch (e) { console.error('Migration failed:', e.message); process.exitCode = 1; }
  await sequelize.close();
})();
