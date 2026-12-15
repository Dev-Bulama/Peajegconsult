'use strict';
const QRCode = require('qrcode');
const models = require('../../models');
const authService = require('../../services/authService');
const audit = require('../../services/auditService');
const mediaService = require('../../services/mediaService');
const settings = require('../../services/settingsService');
const { plain } = require('../../utils/sanitize');
const { uniqueSlug, paginate } = require('../../utils/helpers');
const { NotFoundError, ForbiddenError, ValidationError } = require('../../utils/errors');

const { User, Role, Permission, RolePermission, UserRole, sequelize, Op } = models;

async function index(req, res) {
  const where = {};
  const q = plain(req.query.q || '');
  if (q) where[Op.or] = [{ name: { [Op.like]: `%${q}%` } }, { email: { [Op.like]: `%${q}%` } }];
  const total = await User.count({ where });
  const pg = paginate(req.query.page, 25, total);
  const rows = await User.findAll({ where, include: [{ model: Role, as: 'roles' }], order: [['name', 'ASC']], limit: pg.perPage, offset: pg.offset });
  const roles = await Role.findAll({ include: [{ model: User, as: 'users', attributes: ['id'] }], order: [['id', 'ASC']] });
  res.render('admin/users', { title: 'Users & roles', rows, pg, roles, q, query: req.query });
}

/** Only Super Admins can grant / hold the Super Admin role. */
function assertRoleAssignable(req, roles) {
  if (roles.some((r) => r.slug === 'super-admin') && !req.user.isSuperAdmin) throw new ForbiddenError('Only a Super Administrator can grant that role.');
}

async function form(req, res) {
  const u = req.params.id ? await User.findByPk(req.params.id, { include: [{ model: Role, as: 'roles' }] }) : null;
  if (req.params.id && !u) throw new NotFoundError();
  if (u && !req.user.isSuperAdmin && u.roles.some((r) => r.slug === 'super-admin')) throw new ForbiddenError('Only a Super Administrator can edit that account.');
  const roles = await Role.findAll({ order: [['id', 'ASC']] });
  const values = res.locals.old || (u ? { ...u.toSafeJSON(), roles: u.roles.map((r) => r.id) } : { roles: [] });
  res.render('admin/user-form', { title: u ? `Edit ${u.name}` : 'New user', u, roles: roles.filter((r) => r.slug !== 'super-admin' || req.user.isSuperAdmin), values });
}

async function save(req, res) {
  const u = req.params.id ? await User.findByPk(req.params.id, { include: [{ model: Role, as: 'roles' }] }) : null;
  if (req.params.id && !u) throw new NotFoundError();
  if (u && !req.user.isSuperAdmin && u.roles.some((r) => r.slug === 'super-admin')) throw new ForbiddenError();
  const name = plain(req.body.name);
  const email = plain(req.body.email).toLowerCase();
  const errors = {};
  if (!name) errors.name = 'Required';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) errors.email = 'Enter a valid email';
  else if (await User.findOne({ where: { email, ...(u ? { id: { [Op.ne]: u.id } } : {}) }, paranoid: false })) errors.email = 'Already used by another account';
  const pw = String(req.body.password || '');
  if (!u || pw) { const p = authService.passwordProblems(pw); if (p) errors.password = p; }
  const roleIds = [].concat(req.body.roles || []).map(Number).filter(Boolean);
  const roles = roleIds.length ? await Role.findAll({ where: { id: roleIds } }) : [];
  if (!roles.length) errors.roles = 'Choose at least one role';
  if (Object.keys(errors).length) throw new ValidationError('Please fix the highlighted fields.', errors);
  assertRoleAssignable(req, roles);
  const status = req.body.status === 'disabled' ? 'disabled' : 'active';
  if (u && u.id === req.user.id && status === 'disabled') throw new ValidationError('You cannot disable your own account.');
  if (u && u.roles.some((r) => r.slug === 'super-admin') && !roles.some((r) => r.slug === 'super-admin')) {
    const supers = await UserRole.count({ where: { role_id: u.roles.find((r) => r.slug === 'super-admin').id } });
    if (supers <= 1) throw new ValidationError('There must always be at least one Super Administrator.');
  }
  const data = { name, email, phone: plain(req.body.phone) || null, bio: plain(req.body.bio) || null, status };
  let user;
  await sequelize.transaction(async (t) => {
    if (pw) { data.password_hash = await authService.hashPassword(pw); data.password_changed_at = new Date(); }
    if (u) { user = await u.update(data, { transaction: t }); } else { user = await User.create({ ...data, slug: await uniqueSlug(User, name) }, { transaction: t }); }
    await user.setRoles(roles, { transaction: t });
  });
  await audit.log(req, u ? 'update' : 'create', 'User', user.id, `${u ? 'Updated' : 'Created'} user ${email} with roles: ${roles.map((r) => r.name).join(', ')}${status === 'disabled' ? ' (disabled)' : ''}`);
  req.flash('success', u ? 'User updated.' : 'User created. Share the password with them securely; they can change it under My profile.');
  res.redirect('/admin/users');
}

async function destroy(req, res) {
  const u = await User.findByPk(req.params.id, { include: [{ model: Role, as: 'roles' }] });
  if (!u) throw new NotFoundError();
  if (u.id === req.user.id) throw new ValidationError('You cannot delete your own account.');
  if (u.roles.some((r) => r.slug === 'super-admin') && !req.user.isSuperAdmin) throw new ForbiddenError();
  await u.update({ status: 'disabled' });
  await u.destroy();
  await audit.log(req, 'delete', 'User', u.id, `Deleted user ${u.email}`);
  req.flash('success', 'User removed. Their content is kept.');
  res.redirect('/admin/users');
}

async function roleForm(req, res) {
  const role = req.params.id ? await Role.findByPk(req.params.id, { include: [{ model: Permission, as: 'permissions' }] }) : null;
  if (req.params.id && !role) throw new NotFoundError();
  const perms = await Permission.findAll({ order: [['group', 'ASC'], ['id', 'ASC']] });
  const groups = {};
  for (const p of perms) (groups[p.group] = groups[p.group] || []).push(p);
  res.render('admin/role-form', { title: role ? `Role: ${role.name}` : 'New role', role, groups, granted: new Set(role ? role.permissions.map((p) => p.id) : []) });
}

async function roleSave(req, res) {
  let role = req.params.id ? await Role.findByPk(req.params.id) : null;
  if (req.params.id && !role) throw new NotFoundError();
  if (role && role.slug === 'super-admin') throw new ValidationError('The Super Administrator role always has every permission and cannot be edited.');
  const name = plain(req.body.name);
  if (!name) throw new ValidationError('Role name is required.', { name: 'Required' });
  const permIds = [].concat(req.body.permissions || []).map(Number).filter(Boolean);
  const perms = permIds.length ? await Permission.findAll({ where: { id: permIds } }) : [];
  await sequelize.transaction(async (t) => {
    if (role) await role.update({ name, description: plain(req.body.description) }, { transaction: t });
    else role = await Role.create({ name, slug: await uniqueSlug(Role, name), description: plain(req.body.description), is_system: false }, { transaction: t });
    await role.setPermissions(perms, { transaction: t });
  });
  await audit.log(req, req.params.id ? 'update' : 'create', 'Role', role.id, `Saved role "${name}" with ${perms.length} permission(s)`);
  req.flash('success', 'Role saved. Users with this role get the new permissions on their next page load.');
  res.redirect('/admin/users');
}

async function roleDelete(req, res) {
  const role = await Role.findByPk(req.params.id);
  if (!role) throw new NotFoundError();
  if (role.is_system) throw new ValidationError('Built-in roles cannot be deleted.');
  if (await UserRole.count({ where: { role_id: role.id } })) throw new ValidationError('Remove this role from all users first.');
  await role.destroy();
  await audit.log(req, 'delete', 'Role', role.id, `Deleted role "${role.name}"`);
  req.flash('success', 'Role deleted.');
  res.redirect('/admin/users');
}

/* Profile (every signed-in user) */
async function profile(req, res) {
  let qr = null;
  if (req.session.pendingTotp) {
    const s = await settings.all();
    qr = await QRCode.toDataURL(authService.totpUri(req.session.pendingTotp, req.user.email, s['site.name']));
  }
  const avatar = req.user.avatar ? { id: req.user.avatar.id, url: mediaService.url(req.user.avatar, 'thumb'), name: req.user.avatar.original_name } : null;
  res.render('admin/profile', { title: 'My profile', qr, secret: req.session.pendingTotp || null, avatar });
}
async function profileSave(req, res) {
  const name = plain(req.body.name);
  if (!name) throw new ValidationError('Name is required.', { name: 'Required' });
  await User.update({ name, phone: plain(req.body.phone) || null, bio: plain(req.body.bio) || null, avatar_media_id: parseInt(req.body.avatar_media_id, 10) || null }, { where: { id: req.user.id } });
  req.flash('success', 'Profile updated.');
  res.redirect('/admin/profile');
}
async function passwordSave(req, res) {
  const user = await User.findByPk(req.user.id);
  const ok = await require('bcryptjs').compare(String(req.body.current_password || ''), user.password_hash);
  if (!ok) throw new ValidationError('Your current password is incorrect.', { current_password: 'Incorrect' });
  const p = authService.passwordProblems(req.body.new_password);
  if (p) throw new ValidationError(p, { new_password: p });
  if (req.body.new_password !== req.body.confirm_password) throw new ValidationError('Passwords do not match.', { confirm_password: 'Does not match' });
  await user.update({ password_hash: await authService.hashPassword(req.body.new_password), password_changed_at: new Date() });
  req.session.loginAt = Date.now() + 2000; // keep this session; others are invalidated
  await audit.log(req, 'password_change', 'User', user.id, 'Changed own password');
  req.flash('success', 'Password changed. Other sessions have been signed out.');
  res.redirect('/admin/profile');
}
async function twoFactorStart(req, res) {
  req.session.pendingTotp = authService.newTotpSecret();
  res.redirect('/admin/profile#security');
}
async function twoFactorConfirm(req, res) {
  const secret = req.session.pendingTotp;
  if (!secret || !authService.verifyTotp(secret, req.body.code)) throw new ValidationError('That code is not valid. Check your authenticator app and try again.', { code: 'Invalid code' });
  await User.update({ two_factor_secret: secret, two_factor_enabled: true }, { where: { id: req.user.id } });
  delete req.session.pendingTotp;
  await audit.log(req, '2fa_enable', 'User', req.user.id, 'Enabled two-factor authentication');
  req.flash('success', 'Two-factor authentication is now on.');
  res.redirect('/admin/profile');
}
async function twoFactorDisable(req, res) {
  const user = await User.findByPk(req.user.id);
  const ok = await require('bcryptjs').compare(String(req.body.current_password || ''), user.password_hash);
  if (!ok) throw new ValidationError('Your current password is incorrect.', { current_password: 'Incorrect' });
  await user.update({ two_factor_secret: null, two_factor_enabled: false });
  await audit.log(req, '2fa_disable', 'User', user.id, 'Disabled two-factor authentication');
  req.flash('success', 'Two-factor authentication turned off.');
  res.redirect('/admin/profile');
}

module.exports = { index, form, save, destroy, roleForm, roleSave, roleDelete, profile, profileSave, passwordSave, twoFactorStart, twoFactorConfirm, twoFactorDisable };
