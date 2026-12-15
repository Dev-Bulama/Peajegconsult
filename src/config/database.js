'use strict';
const { Sequelize } = require('sequelize');
const config = require('./index');

const sequelize = new Sequelize(config.db.name, config.db.user, config.db.password, {
  host: config.db.host,
  port: config.db.port,
  dialect: 'mysql',
  dialectOptions: { ...(config.db.socketPath ? { socketPath: config.db.socketPath } : {}), charset: 'utf8mb4', dateStrings: false },
  logging: config.db.logging ? console.log : false,
  timezone: '+00:00',
  pool: { max: 10, min: 0, acquire: 30000, idle: 10000 },
  define: { underscored: true, charset: 'utf8mb4', collate: 'utf8mb4_unicode_ci' },
});

module.exports = sequelize;
