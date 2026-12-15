'use strict';
process.env.NODE_ENV = 'test';
const request = require('supertest');
const buildApp = require('../src/app');
const models = require('../src/models');
const auth = require('../src/services/authService');

let app;
function getApp() { if (!app) app = buildApp(); return app; }

let n = 0;
/** Create a staff user with the given role slug(s). Password is always "Password12345". */
async function createUser(roles = ['super-admin'], extra = {}) {
  n += 1;
  const email = `user${Date.now()}${n}@test.local`;
  const user = await models.User.create({ name: `Test ${n}`, email, slug: `test-${Date.now()}-${n}`, password_hash: await auth.hashPassword('Password12345'), status: 'active', ...extra });
  await user.setRoles(await models.Role.findAll({ where: { slug: [].concat(roles) } }));
  return user;
}

const csrfFrom = (html) => { const m = /name="csrf-token" content="([^"]+)"|name="_csrf" value="([^"]+)"/.exec(html); return m ? (m[1] || m[2]) : null; };

/** Returns a supertest agent signed in as `user`, plus its CSRF token. */
async function login(user, password = 'Password12345') {
  const agent = request.agent(getApp());
  const page = await agent.get('/admin/login');
  const token = csrfFrom(page.text);
  const res = await agent.post('/admin/login').type('form').send({ _csrf: token, email: user.email, password });
  if (res.status !== 302 || !String(res.headers.location).startsWith('/admin')) throw new Error(`login failed: ${res.status} ${res.headers.location}`);
  const dash = await agent.get('/admin/profile');
  return { agent, csrf: csrfFrom(dash.text) };
}

const ORIGIN = 'http://127.0.0.1';
module.exports = { request, getApp, models, createUser, login, csrfFrom, ORIGIN };
