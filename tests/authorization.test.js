const { models, createUser, login } = require('./helpers');

afterAll(() => models.sequelize.close());

describe('Role-based access control', () => {
  test('Blog Author cannot open pages, users, settings or scripts', async () => {
    const { agent } = await login(await createUser(['blog-author']));
    for (const url of ['/admin/pages', '/admin/users', '/admin/settings', '/admin/scripts', '/admin/payments', '/admin/enquiries']) {
      expect((await agent.get(url)).status).toBe(403);
    }
    expect((await agent.get('/admin/blog/posts')).status).toBe(200);
  });

  test('Customer Support sees enquiries and chat but not payments', async () => {
    const { agent } = await login(await createUser(['customer-support']));
    expect((await agent.get('/admin/enquiries')).status).toBe(200);
    expect((await agent.get('/admin/chat')).status).toBe(200);
    expect((await agent.get('/admin/payments')).status).toBe(403);
    expect((await agent.get('/admin/r/services')).status).toBe(403);
  });

  test('Finance Manager sees payments but not the page builder', async () => {
    const { agent } = await login(await createUser(['finance-manager']));
    expect((await agent.get('/admin/payments')).status).toBe(200);
    expect((await agent.get('/admin/subscriptions')).status).toBe(200);
    expect((await agent.get('/admin/pages')).status).toBe(403);
  });

  test('Administrator cannot manage scripts; Super Admin can', async () => {
    const admin = await login(await createUser(['administrator']));
    expect((await admin.agent.get('/admin/scripts')).status).toBe(403);
    const r = await admin.agent.post('/admin/scripts').type('form').send({ _csrf: admin.csrf, name: 'x', code: '<script>alert(1)</script>' });
    expect(r.status).toBe(403);
    const sup = await login(await createUser(['super-admin']));
    expect((await sup.agent.get('/admin/scripts')).status).toBe(200);
  });

  test('Administrator cannot grant the Super Administrator role', async () => {
    const { agent, csrf } = await login(await createUser(['administrator']));
    const superRole = await models.Role.findOne({ where: { slug: 'super-admin' } });
    const r = await agent.post('/admin/users').type('form').send({ _csrf: csrf, name: 'Evil', email: `evil${Date.now()}@t.local`, password: 'Password12345', roles: String(superRole.id), status: 'active' });
    expect(r.status).not.toBe(200);
    expect(await models.User.findOne({ where: { name: 'Evil' } })).toBeNull();
  });

  test('Content editor cannot add a Custom HTML section', async () => {
    const { agent, csrf } = await login(await createUser(['content-editor']));
    const page = await models.Page.findOne({ where: { slug: 'about' } });
    const r = await agent.put(`/admin/pages/${page.id}/sections`).set('X-CSRF-Token', csrf).set('Accept', 'application/json').send({ sections: [{ type: 'html', data: { html: '<script>x</script>' }, settings: {} }] });
    expect(r.status).toBe(403);
  });

  test('disabled users cannot sign in', async () => {
    const u = await createUser(['administrator'], { status: 'disabled' });
    await expect(login(u)).rejects.toThrow(/login failed/);
  });
});
