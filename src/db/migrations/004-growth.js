'use strict';
/**
 * 004: website growth features (checklist downloads, consultation bookings, destination
 * guide fields, video testimonials). Safe on fresh and existing databases.
 */
const schema = require('../schema-004-growth');

module.exports = {
  async up(qi, Sequelize) {
    const { tables, columns } = schema(Sequelize.DataTypes);
    const existing = (await qi.showAllTables()).map((t) => (typeof t === 'string' ? t : t.tableName));
    for (const [table, cols] of Object.entries(columns)) {
      const have = await qi.describeTable(table);
      for (const [name, def] of Object.entries(cols)) if (!have[name]) await qi.addColumn(table, name, def);
    }
    for (const [name, attrs, opts = {}] of tables) {
      if (existing.includes(name)) continue;
      await qi.createTable(name, attrs, { charset: 'utf8mb4', collate: 'utf8mb4_unicode_ci', engine: 'InnoDB' });
      for (const idx of opts.indexes || []) await qi.addIndex(name, idx.fields, { unique: !!idx.unique });
    }
  },
  async down(qi, Sequelize) {
    const { tables, columns } = schema(Sequelize.DataTypes);
    for (const [name] of [...tables].reverse()) await qi.dropTable(name).catch(() => {});
    for (const [table, cols] of Object.entries(columns)) for (const name of Object.keys(cols)) await qi.removeColumn(table, name).catch(() => {});
  },
};
