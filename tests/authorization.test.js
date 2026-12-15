const { models, createUser, login } = require('./helpers');

afterAll(() => models.sequelize.close());

describe('Role-based access control', () => {
  test('Blog Author cannot open pages, users, settings or scripts', async () => {
    const { agent } = await login(await createUser(['blog-author']));
    for (const url of ['/admin/pages', '/admin/users', '/admin/settings', '/admin/scripts', '/admin/subscribers', '/admin/enquiries']) {
      expect((await agent.get(url)).status).toBe(403);
    }
    expect((await agent.get('/admin/blog/posts')).status).toBe(200);
  });

  test('Customer Support sees enquiries and subscribers but not content or scripts', async () => {
    const { agent } = await login(await createUser(['customer-support']));
    expect((await agent.get('/admin/enquiries')).status).toBe(200);
    expect((await agent.get('/admin/subscribers')).status).toBe(200);
    expect((await agent.get('/admin/scripts')).status).toBe(403);
    expect((await agent.get('/admin/r/services')).status).toBe(403);
  });

  test('payment and built-in chat screens no longer exist', async () => {
    const { agent } = await login(await createUser(['super-admin']));
    for (const url of ['/admin/payments', '/admin/subscriptions', '/admin/chat', '/admin/r/plans']) {
      expect((await agent.get(url)).status).toBe(404);
    }
    expect(await models.Role.findOne({ where: { slug: 'finance-manager' } })).toBeNull();
  });

  test('Content Editor cannot add scripts; Administrator can add a chat widget', async () => {
    const editor = await login(await createUser(['content-editor']));
    expect((await editor.agent.get('/admin/scripts')).status).toBe(403);
    const r = await editor.agent.post('/admin/scripts').type('form').send({ _csrf: editor.csrf, name: 'x', code: '<script>alert(1)</script>' });
    expect(r.status).toBe(403);
    const admin = await login(await createUser(['administrator']));
    expect((await admin.agent.get('/admin/scripts')).status).toBe(200);
    const ok = await admin.agent.post('/admin/scripts').type('form').send({ _csrf: admin.csrf, provider: 'tawk', name: 'Tawk.to chat', placement: 'body_end', is_enabled: '1', code: '<script src="https://embed.tawk.to/abc/default" async></script>' });
    expect(ok.status).toBe(302);
    const row = await models.ScriptIntegration.findOne({ where: { name: 'Tawk.to chat' } });
    expect(row.provider).toBe('tawk');
    expect((await admin.agent.get('/')).text).toContain('embed.tawk.to/abc/default');
    expect(await models.AuditLog.count({ where: { entity_type: 'ScriptIntegration', entity_id: String(row.id) } })).toBeGreaterThan(0);
    await row.destroy();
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
