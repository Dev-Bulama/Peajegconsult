'use strict';
const authService = require('../../services/authService');
const audit = require('../../services/auditService');

function loginPage(req, res) {
  if (req.user) return res.redirect('/admin');
  res.render('admin/login', { title: 'Sign in', step: req.session.pending2fa ? '2fa' : 'login', email: '' });
}

async function establish(req, user) {
  const returnTo = req.session.returnTo;
  await new Promise((resolve, reject) => req.session.regenerate((e) => (e ? reject(e) : resolve()))); // prevent session fixation
  req.session.userId = user.id;
  req.session.loginAt = Date.now();
  req.session.lastSeen = Date.now();
  await authService.recordLogin(user, req.ip);
  req.user = user;
  await audit.log(req, 'login', 'user', user.id, `${user.email} signed in`);
  return returnTo && returnTo.startsWith('/admin') ? returnTo : '/admin';
}

async function login(req, res) {
  try {
    const user = await authService.verifyCredentials(req.body.email, req.body.password);
    if (user.two_factor_enabled) {
      req.session.pending2fa = { userId: user.id, at: Date.now() };
      return res.redirect('/admin/login');
    }
    return res.redirect(await establish(req, user));
  } catch (e) {
    await audit.log(req, 'login_failed', 'user', null, `Failed sign-in for ${String(req.body.email || '').slice(0, 100)}`);
    res.status(e.status || 401);
    return res.render('admin/login', { title: 'Sign in', step: 'login', error: e.expose ? e.message : 'Sign-in failed.', email: req.body.email || '' });
  }
}

async function verify2fa(req, res) {
  const p = req.session.pending2fa;
  if (!p || Date.now() - p.at > 5 * 60000) { delete req.session.pending2fa; req.flash('error', 'Please sign in again.'); return res.redirect('/admin/login'); }
  const { User } = require('../../models');
  const user = await User.findByPk(p.userId);
  if (!user || !authService.verifyTotp(user.two_factor_secret, req.body.code)) {
    p.attempts = (p.attempts || 0) + 1;
    if (p.attempts >= 5) { delete req.session.pending2fa; req.flash('error', 'Too many invalid codes. Please sign in again.'); return res.redirect('/admin/login'); }
    return res.status(401).render('admin/login', { title: 'Two-factor authentication', step: '2fa', error: 'That code is not valid. Try again.' });
  }
  delete req.session.pending2fa;
  return res.redirect(await establish(req, user));
}

async function logout(req, res) {
  if (req.user) await audit.log(req, 'logout', 'user', req.user.id, `${req.user.email} signed out`);
  req.session.destroy(() => { res.clearCookie('peajeg.sid'); res.redirect('/admin/login'); });
}

function forgotPage(req, res) { res.render('admin/forgot', { title: 'Reset password', sent: false }); }
async function forgot(req, res) {
  await authService.requestReset(req.body.email);
  res.render('admin/forgot', { title: 'Reset password', sent: true });
}
async function resetPage(req, res) {
  const r = await authService.findReset(req.params.token);
  res.render('admin/reset', { title: 'Choose a new password', valid: !!r, token: req.params.token });
}
async function reset(req, res) {
  try {
    if (req.body.password !== req.body.password_confirm) throw Object.assign(new Error('Passwords do not match.'), { status: 422 });
    await authService.resetPassword(req.params.token, req.body.password);
    req.flash('success', 'Password updated. You can now sign in.');
    return res.redirect('/admin/login');
  } catch (e) {
    return res.status(422).render('admin/reset', { title: 'Choose a new password', valid: true, token: req.params.token, error: e.message });
  }
}

module.exports = { loginPage, login, verify2fa, logout, forgotPage, forgot, resetPage, reset };
