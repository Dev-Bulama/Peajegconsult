'use strict';
/** Rebuilds the TEST database (DB_NAME_TEST) from scratch: drop tables → migrations → seeders. */
module.exports = async () => {
  process.env.NODE_ENV = 'test';
  const sequelize = require('../src/config/database');
  const { migrator, seeder } = require('../src/db/migrator');
  const quiet = { info() {}, warn() {}, error: console.error, debug() {} };
  const [tables] = await sequelize.query('SHOW TABLES');
  await sequelize.query('SET FOREIGN_KEY_CHECKS = 0');
  for (const t of tables) await sequelize.query(`DROP TABLE IF EXISTS \`${Object.values(t)[0]}\``);
  await sequelize.query('SET FOREIGN_KEY_CHECKS = 1');
  await migrator(quiet).up();
  await seeder(quiet).up();
  await sequelize.close();
};
