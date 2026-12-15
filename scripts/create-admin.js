#!/usr/bin/env node
'use strict';
/**
 * Create (or reset) a Super Administrator.
 *   node scripts/create-admin.js --email you@example.com --name "Your Name" [--password "…"]
 * Without --password a strong random password is generated and printed once.
 */
const crypto = require('crypto');
const sequelize = require('../src/config/database');

function arg(name) { const i = process.argv.indexOf(`--${name}`); return i > -1 ? process.argv[i + 1] : process.env[`ADMIN_${name.toUpperCase()}`]; }

(async () => {
  const { User, Role } = require('../src/models');
  const auth = require('../src/services/authService');
  const email = String(arg('email') || '').trim().toLowerCase();
  const name = arg('name') || 'Site Administrator';
  let password = arg('password');
  const generated = !password;
  if (generated) password = `${crypto.randomBytes(9).toString('base64url')}7a`;
  try {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw new Error('Pass a valid --email');
    const problem = auth.passwordProblems(password);
    if (problem) throw new Error(problem);
    const role = await Role.findOne({ where: { slug: 'super-admin' } });
    if (!role) throw new Error('Run "npm run setup" (migrations + seeders) first.');
    let user = await User.findOne({ where: { email }, paranoid: false });
    const hash = await auth.hashPassword(password);
    if (user) { if (user.deleted_at) await user.restore(); await user.update({ name, password_hash: hash, status: 'active', failed_login_count: 0, locked_until: null, password_changed_at: new Date() }); }
    else user = await User.create({ name, email, password_hash: hash, slug: `${email.split('@')[0].replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString(36)}`, status: 'active' });
    await user.addRole(role);
    console.log(`Super Administrator ready: ${email}`);
    if (generated) console.log(`Temporary password (shown once): ${password}\nSign in at /admin/login and change it under My profile.`);
  } catch (e) { console.error('Could not create admin:', e.message); process.exitCode = 1; }
  await sequelize.close();
})();
