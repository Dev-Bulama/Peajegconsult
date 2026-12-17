'use strict';
/**
 * Runs at start-up (AUTO_SETUP=true, the default outside tests) so the site can be installed
 * without SSH: pending migrations, then pending seeders (the original site's content, roles,
 * settings, email templates). Umzug records each step, so nothing runs twice.
 * Then, only while no Super Administrator exists, creates one from INITIAL_ADMIN_EMAIL and
 * INITIAL_ADMIN_PASSWORD. An existing account is never changed, unless ADMIN_PASSWORD_RESET=true:
 * then INITIAL_ADMIN_EMAIL's account is (re)activated, unlocked, made a Super Administrator and
 * given INITIAL_ADMIN_PASSWORD on every start until the flag is removed (account recovery without SSH).
 */
const config = require('../config');
const { migrator, seeder } = require('./migrator');

const quiet = { info: (e) => console.log(`[setup] ${e.event}: ${e.name}`), warn: console.warn, error: console.error, debug: () => {} };

async function ensureInitialAdmin() {
  const { email, password, name, reset } = config.initialAdmin;
  const { User, Role } = require('../models');
  const role = await Role.findOne({ where: { slug: 'super-admin' } });
  if (!role) return;
  const existing = await role.countUsers({ where: { status: 'active' } });
  if (existing > 0 && !reset) return;
  if (!email || !password) {
    console.warn(reset
      ? '[setup] ADMIN_PASSWORD_RESET is set but INITIAL_ADMIN_EMAIL or INITIAL_ADMIN_PASSWORD is empty: nothing was changed.'
      : '[setup] No Super Administrator yet. Set INITIAL_ADMIN_EMAIL and INITIAL_ADMIN_PASSWORD and restart to create one.');
    return;
  }
  const auth = require('../services/authService');
  const problem = auth.passwordProblems(password);
  if (problem || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    console.error(`[setup] INITIAL_ADMIN_* not used: ${problem || 'invalid email'}`);
    return;
  }
  let user = await User.findOne({ where: { email }, paranoid: false });
  const hash = await auth.hashPassword(password);
  if (user) {
    if (user.deleted_at) await user.restore();
    await user.update({ name: user.name || name, password_hash: hash, status: 'active', failed_login_count: 0, locked_until: null });
  } else {
    user = await User.create({ name, email, password_hash: hash, slug: `${email.split('@')[0].replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString(36)}`, status: 'active' });
  }
  await user.addRole(role);
  if (reset) console.warn(`[setup] ADMIN_PASSWORD_RESET: password for ${email} set from INITIAL_ADMIN_PASSWORD and the account unlocked. Remove ADMIN_PASSWORD_RESET and INITIAL_ADMIN_PASSWORD now and redeploy.`);
  else console.log(`[setup] Super Administrator created: ${email}. Sign in at /admin/login, change the password, then remove INITIAL_ADMIN_PASSWORD.`);
}

async function run() {
  const m = await migrator(quiet).up();
  const s = await seeder(quiet).up();
  if (m.length || s.length) console.log(`[setup] Applied ${m.length} migration(s) and ${s.length} seeder(s).`);
  await ensureInitialAdmin();
}

module.exports = { run, ensureInitialAdmin };
