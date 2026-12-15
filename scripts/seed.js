#!/usr/bin/env node
'use strict';
/** Runs pending seeders (each runs once; tracked in schema_seeders). Safe to re-run. */
const { seeder } = require('../src/db/migrator');
const sequelize = require('../src/config/database');

(async () => {
  try {
    const done = await seeder({ info: (e) => console.log(`  ${e.event}: ${e.name}`), warn: console.warn, error: console.error, debug: () => {} }).up();
    console.log(done.length ? `Ran ${done.length} seeder(s).` : 'Nothing to seed.');
  } catch (e) { console.error('Seeding failed:', e.message); process.exitCode = 1; }
  await sequelize.close();
})();
