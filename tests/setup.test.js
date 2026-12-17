const bcrypt = require('bcryptjs');
const { models, createUser } = require('./helpers');
const config = require('../src/config');
const { ensureInitialAdmin } = require('../src/db/autoSetup');

const original = { ...config.initialAdmin };
afterEach(() => { config.initialAdmin = { ...original }; });
afterAll(() => models.sequelize.close());

const silence = () => {
  jest.spyOn(console, 'log').mockImplementation(() => {});
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  jest.spyOn(console, 'error').mockImplementation(() => {});
};

describe('Initial admin and password reset from env', () => {
  test('an existing account is left alone without ADMIN_PASSWORD_RESET', async () => {
    silence();
    const user = await createUser(['super-admin']);
    config.initialAdmin = { ...original, email: user.email, password: 'NewPassword2026', reset: false };
    await ensureInitialAdmin();
    await user.reload();
    expect(await bcrypt.compare('Password12345', user.password_hash)).toBe(true);
  });

  test('ADMIN_PASSWORD_RESET sets the password, unlocks and restores super-admin', async () => {
    silence();
    const user = await createUser(['content-editor'], { failed_login_count: 7, locked_until: new Date(Date.now() + 3600e3) });
    config.initialAdmin = { ...original, email: user.email, password: 'NewPassword2026', reset: true };
    await ensureInitialAdmin();
    await user.reload({ include: [{ model: models.Role, as: 'roles' }] });
    expect(await bcrypt.compare('NewPassword2026', user.password_hash)).toBe(true);
    expect(user.locked_until).toBeNull();
    expect(user.failed_login_count).toBe(0);
    expect(user.roles.map((r) => r.slug)).toContain('super-admin');
  });

  test('a weak reset password is refused and nothing changes', async () => {
    silence();
    const user = await createUser(['super-admin']);
    config.initialAdmin = { ...original, email: user.email, password: 'short', reset: true };
    await ensureInitialAdmin();
    await user.reload();
    expect(await bcrypt.compare('Password12345', user.password_hash)).toBe(true);
  });
});
