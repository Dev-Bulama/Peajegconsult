'use strict';
/**
 * 003: online payments with Paystack (fees, payment links, transactions, webhook log).
 * Creates each table only if it is missing, so it is safe on fresh and existing databases.
 */
const schema = require('../schema-003-payments');

module.exports = {
  async up(qi, Sequelize) {
    const existing = (await qi.showAllTables()).map((t) => (typeof t === 'string' ? t : t.tableName));
    for (const [name, attrs, opts = {}] of schema(Sequelize.DataTypes)) {
      if (existing.includes(name)) continue;
      await qi.createTable(name, attrs, { charset: 'utf8mb4', collate: 'utf8mb4_unicode_ci', engine: 'InnoDB' });
      for (const idx of opts.indexes || []) await qi.addIndex(name, idx.fields, { unique: !!idx.unique });
    }
  },
  async down(qi, Sequelize) {
    for (const [name] of schema(Sequelize.DataTypes).reverse()) await qi.dropTable(name).catch(() => {});
  },
};
