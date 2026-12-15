'use strict';
const bcrypt = require('bcryptjs');
const otplib = require('otplib');
const models = require('../models');
const mail = require('./mailService');
const config = require('../config');
const { randomToken, sha256 } = require('../utils/helpers');
const { AppError } = require('../utils/errors');

const { User, Role, Permission, PasswordReset, Op } = models;
const MAX_ATTEMPTS = 5;
const LOCK_MINUTES = 15;

async function hashPassword(pw) { return bcrypt.hash(pw, 12); }

function passwordProblems(pw) {
  const p = String(pw || '');
  if (p.length < 10) return 'Password must be at least 10 characters.';
  if (!/[a-z]/i.test(p) || !/\d/.test(p)) return 'Password must contain letters and numbers.';
  return null;
}

/** Load the user with roles and a flattened permission set. */
async function loadUser(id) {
  const user = await User.findOne({ where: { id, status: 'active' }, include: [{ model: Role, as: 'roles', include: [{ model: Permission, as: 'permissions' }] }, { model: models.Media, as: 'avatar' }] });
  if (!user) return null;
  const perms = new Set();
  let superAdmin = false;
  for (const r of user.roles) {
    if (r.slug === 'super-admin') superAdmin = true;
    for (const p of r.permissions) perms.add(p.key);
  }
  user.permissionSet = perms;
  user.isSuperAdmin = superAdmin;
  user.can = (perm) => superAdmin || perms.has(perm);
  return user;
}

/** Step 1 of login: verify credentials with lockout protection. */
async function verifyCredentials(email, password) {
  const generic = new AppError('Invalid email or password.', 401);
  const user = await User.findOne({ where: { email: String(email || '').trim().toLowerCase() } });
  if (!user) { await bcrypt.compare(String(password || ''), '$2a$12$C6UzMDM.H6dfI/f/IKcEeO7l6Y6gJb/0Nw9xVQPVSvfCXL5H9F9Ga'); throw generic; }
  if (user.status !== 'active') throw new AppError('This account has been disabled.', 403);
  if (user.locked_until && new Date(user.locked_until) > new Date()) {
    const mins = Math.ceil((new Date(user.locked_until) - Date.now()) / 60000);
    throw new AppError(`Too many failed attempts. Try again in ${mins} minute(s).`, 429);
  }
  const ok = await bcrypt.compare(String(password || ''), user.password_hash);
  if (!ok) {
    const count = user.failed_login_count + 1;
    await user.update({ failed_login_count: count >= MAX_ATTEMPTS ? 0 : count, locked_until: count >= MAX_ATTEMPTS ? new Date(Date.now() + LOCK_MINUTES * 60000) : null });
    throw generic;
  }
  return user;
}

async function recordLogin(user, ip) {
  await user.update({ failed_login_count: 0, locked_until: null, last_login_at: new Date(), last_login_ip: String(ip || '').slice(0, 64) });
}

function verifyTotp(secret, token) {
  if (!secret || !/^\d{6}$/.test(String(token || '').trim())) return false;
  try { return otplib.verifySync({ secret, token: String(token).trim(), epochTolerance: 30 }).valid; } catch { return false; }
}
function newTotpSecret() { return otplib.generateSecret(); }
function totpUri(secret, email, issuer) { return otplib.generateURI({ secret, label: email, issuer }); }

async function requestReset(email) {
  const user = await User.findOne({ where: { email: String(email || '').trim().toLowerCase(), status: 'active' } });
  if (!user) return; // do not reveal whether the account exists
  const token = randomToken(32);
  await PasswordReset.create({ user_id: user.id, token_hash: sha256(token), expires_at: new Date(Date.now() + 60 * 60000) });
  await mail.sendTemplate('auth.password_reset', user.email, { name: user.name, reset_url: `${config.appUrl}/admin/reset-password/${token}` });
  return token;
}

async function findReset(token) {
  return PasswordReset.findOne({ where: { token_hash: sha256(token || ''), used_at: null, expires_at: { [Op.gt]: new Date() } } });
}

async function resetPassword(token, password) {
  const r = await findReset(token);
  if (!r) throw new AppError('This reset link is invalid or has expired.', 422);
  const problem = passwordProblems(password);
  if (problem) throw new AppError(problem, 422);
  const user = await User.findByPk(r.user_id);
  await user.update({ password_hash: await hashPassword(password), password_changed_at: new Date(), failed_login_count: 0, locked_until: null });
  await r.update({ used_at: new Date() });
  await models.Session.destroy({ where: { data: { [Op.like]: `%"userId":${user.id},%` } } }).catch(() => {});
  return user;
}

module.exports = { hashPassword, passwordProblems, loadUser, verifyCredentials, recordLogin, verifyTotp, newTotpSecret, totpUri, requestReset, findReset, resetPassword };
