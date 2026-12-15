const { request, getApp, models, createUser, login, csrfFrom } = require('./helpers');
const authService = require('../src/services/authService');
const mail = require('../src/services/mailService');

afterAll(() => models.sequelize.close());

describe('Authentication', () => {
  test('login page renders and admin requires sign-in', async () => {
    const app = getApp();
    expect((await request(app).get('/admin/login')).status).toBe(200);
    const r = await request(app).get('/admin');
    expect(r.status).toBe(302);
    expect(r.headers.location).toBe('/admin/login');
  });

  test('valid credentials sign in; wrong password is rejected with a generic message', async () => {
    const user = await createUser(['administrator']);
    const { agent } = await login(user);
    expect((await agent.get('/admin')).status).toBe(200);
    const a2 = request.agent(getApp());
    const t = csrfFrom((await a2.get('/admin/login')).text);
    const bad = await a2.post('/admin/login').type('form').send({ _csrf: t, email: user.email, password: 'nope-nope-123' });
    expect(bad.status).toBe(401);
    expect((await a2.get('/admin')).headers.location).toBe('/admin/login');
  });

  test('POST without CSRF token is rejected', async () => {
    const user = await createUser();
    const r = await request(getApp()).post('/admin/login').type('form').send({ email: user.email, password: 'Password12345' });
    expect([302, 403]).toContain(r.status);
    if (r.status === 302) expect(r.headers.location).not.toBe('/admin');
  });

  test('account locks after 5 failed attempts', async () => {
    const user = await createUser();
    for (let i = 0; i < 5; i++) await expect(authService.verifyCredentials(user.email, 'wrongwrong1')).rejects.toThrow();
    await expect(authService.verifyCredentials(user.email, 'Password12345')).rejects.toThrow(/Too many failed attempts/);
  });

  test('password reset issues a single-use token and changes the password', async () => {
    const user = await createUser();
    const token = await authService.requestReset(user.email);
    expect(mail.lastMessage).toBeTruthy();
    await authService.resetPassword(token, 'BrandNewPass99');
    await expect(authService.resetPassword(token, 'AnotherPass99')).rejects.toThrow(/invalid or has expired/);
    await expect(authService.verifyCredentials(user.email, 'BrandNewPass99')).resolves.toBeTruthy();
  });

  test('unknown email reset request does not reveal account existence', async () => {
    await expect(authService.requestReset('nobody@nowhere.test')).resolves.toBeUndefined();
  });

  test('weak passwords are refused', () => {
    expect(authService.passwordProblems('short1')).toBeTruthy();
    expect(authService.passwordProblems('onlyletterslong')).toBeTruthy();
    expect(authService.passwordProblems('GoodPassword1')).toBeNull();
  });

  test('two-factor login requires a valid TOTP code', async () => {
    const secret = authService.newTotpSecret();
    const user = await createUser(['administrator'], { two_factor_enabled: true, two_factor_secret: secret });
    const agent = request.agent(getApp());
    const t = csrfFrom((await agent.get('/admin/login')).text);
    await agent.post('/admin/login').type('form').send({ _csrf: t, email: user.email, password: 'Password12345' });
    expect((await agent.get('/admin')).status).toBe(302); // not signed in yet
    const page = await agent.get('/admin/login');
    expect(page.text).toMatch(/authentication code|6-digit/i);
    const bad = await agent.post('/admin/login/2fa').type('form').send({ _csrf: csrfFrom(page.text), code: '000000' });
    expect(bad.status).toBe(401);
    const totp = require('../src/utils/totp');
    const ok = await agent.post('/admin/login/2fa').type('form').send({ _csrf: csrfFrom((await agent.get('/admin/login')).text), code: totp.generate(secret) });
    expect(ok.headers.location).toMatch(/^\/admin/);
    expect((await agent.get('/admin')).status).toBe(200);
  });
});
