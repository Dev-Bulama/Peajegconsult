'use strict';
const schema = require('../schema-v1');

module.exports = {
  async up(qi, Sequelize) {
    const tables = schema(Sequelize.DataTypes);
    for (const [name, attrs, opts = {}] of tables) {
      await qi.createTable(name, attrs, { charset: 'utf8mb4', collate: 'utf8mb4_unicode_ci', engine: 'InnoDB' });
      for (const idx of opts.indexes || []) {
        await qi.addIndex(name, idx.fields, { unique: !!idx.unique });
      }
    }
    // Circular references are added once both tables exist.
    await qi.addConstraint('users', {
      fields: ['avatar_media_id'], type: 'foreign key', name: 'fk_users_avatar_media',
      references: { table: 'media', field: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE',
    });
    await qi.addConstraint('pages', {
      fields: ['published_version_id'], type: 'foreign key', name: 'fk_pages_published_version',
      references: { table: 'page_versions', field: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE',
    });
  },
  async down(qi, Sequelize) {
    await qi.removeConstraint('pages', 'fk_pages_published_version').catch(() => {});
    await qi.removeConstraint('users', 'fk_users_avatar_media').catch(() => {});
    const tables = schema(Sequelize.DataTypes).map((t) => t[0]).reverse();
    for (const name of tables) await qi.dropTable(name);
  },
};
