'use strict';
const path = require('path');
const { Umzug, SequelizeStorage } = require('umzug');
const { Sequelize } = require('sequelize');
const sequelize = require('../config/database');

function migrator(logger = console) {
  return new Umzug({
    migrations: {
      glob: ['migrations/*.js', { cwd: __dirname }],
      resolve: ({ name, path: p, context }) => {
        const m = require(p);
        return { name, up: () => m.up(context, Sequelize), down: () => m.down(context, Sequelize) };
      },
    },
    context: sequelize.getQueryInterface(),
    storage: new SequelizeStorage({ sequelize, tableName: 'schema_migrations' }),
    logger,
  });
}

function seeder(logger = console) {
  return new Umzug({
    migrations: {
      glob: ['seeders/*.js', { cwd: __dirname }],
      resolve: ({ name, path: p, context }) => {
        const m = require(p);
        return { name, up: () => m.up(context), down: () => (m.down ? m.down(context) : Promise.resolve()) };
      },
    },
    context: { sequelize, queryInterface: sequelize.getQueryInterface() },
    storage: new SequelizeStorage({ sequelize, tableName: 'schema_seeders' }),
    logger,
  });
}

module.exports = { migrator, seeder, path };
