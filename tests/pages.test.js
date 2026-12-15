const { request, getApp, models, createUser, login } = require('./helpers');

afterAll(() => models.sequelize.close());

describe('Pages & page builder', () => {
  let s;
  beforeAll(async () => { s = await login(await createUser(['content-editor'])); });
  const json = (req) => req.set('X-CSRF-Token', s.csrf).set('Accept', 'application/json');

  test('seeded homepage and pages render with migrated content', async () => {
    const home = await request(getApp()).get('/');
    expect(home.status).toBe(200);
    expect(home.text).toContain('Study Abroad');
    expect(home.text).toContain('RC: 7380488');
    const about = await request(getApp()).get('/about');
    expect(about.text).toContain('Our Core Values');
  });

  test('create page → add sections → draft is not public → publish → public', async () => {
    const r = await s.agent.post('/admin/pages').type('form').send({ _csrf: s.csrf, title: 'Germany Study Guide', starter: 'blank' });
    expect(r.status).toBe(302);
    const page = await models.Page.findOne({ where: { slug: 'germany-study-guide' } });
    expect(page).toBeTruthy();
    const sections = [
      { type: 'page_header', data: { heading: 'Study in Germany' }, settings: {} },
      { type: 'rich_text', data: { body: '<p>Draft content here</p><script>alert(1)</script>' }, settings: { background: 'light' } },
      { type: 'cta', data: { heading: 'Talk to us', button_label: 'Contact', button_url: 'javascript:alert(1)' }, settings: {}, is_hidden: true },
    ];
    expect((await json(s.agent.put(`/admin/pages/${page.id}/sections`)).send({ sections })).status).toBe(200);
    expect((await request(getApp()).get('/germany-study-guide')).status).toBe(404); // drafts are private
    const pub = await json(s.agent.post(`/admin/pages/${page.id}/publish`)).send({});
    expect(pub.body.status).toBe('published');
    const live = await request(getApp()).get('/germany-study-guide');
    expect(live.status).toBe(200);
    expect(live.text).toContain('Study in Germany');
    expect(live.text).toContain('Draft content here');
    expect(live.text).not.toContain('<script>alert(1)</script>'); // sanitised
    expect(live.text).not.toContain('Talk to us'); // hidden section not rendered
    expect(live.text).not.toContain('javascript:alert');
  });

  test('editing after publish keeps the live version until republished; restore works', async () => {
    const page = await models.Page.findOne({ where: { slug: 'germany-study-guide' } });
    await json(s.agent.put(`/admin/pages/${page.id}/sections`)).send({ sections: [{ type: 'page_header', data: { heading: 'Changed heading' }, settings: {} }] });
    let live = await request(getApp()).get('/germany-study-guide');
    expect(live.text).toContain('Study in Germany');
    expect(live.text).not.toContain('Changed heading');
    const preview = await s.agent.get(`/admin/pages/${page.id}/preview`);
    expect(preview.text).toContain('Changed heading');
    await json(s.agent.post(`/admin/pages/${page.id}/publish`)).send({});
    live = await request(getApp()).get('/germany-study-guide');
    expect(live.text).toContain('Changed heading');
    const v1 = await models.PageVersion.findOne({ where: { page_id: page.id, version_number: 1 } });
    expect((await json(s.agent.post(`/admin/pages/${page.id}/versions/${v1.id}/restore`)).send({})).status).toBe(200);
    const draft = await models.PageSection.findAll({ where: { page_id: page.id } });
    expect(draft.some((x) => x.data.heading === 'Study in Germany')).toBe(true);
  });

  test('scheduled publishing hides the page until its date', async () => {
    const page = await models.Page.create({ title: 'Future', slug: `future-${Date.now()}`, status: 'draft' });
    await models.PageSection.create({ page_id: page.id, type: 'rich_text', data: { body: '<p>Soon</p>' }, settings: {}, sort_order: 0 });
    const r = await json(s.agent.post(`/admin/pages/${page.id}/publish`)).send({ publish_at: new Date(Date.now() + 86400000).toISOString() });
    expect(r.body.status).toBe('scheduled');
    expect((await request(getApp()).get(`/${page.slug}`)).status).toBe(404);
  });

  test('reorder, duplicate and delete sections via save', async () => {
    const page = await models.Page.findOne({ where: { slug: 'germany-study-guide' } });
    const a = { type: 'spacer', data: { size: 'sm' }, settings: {} };
    const b = { type: 'rich_text', data: { body: '<p>B</p>' }, settings: {} };
    await json(s.agent.put(`/admin/pages/${page.id}/sections`)).send({ sections: [b, a, b] });
    const rows = await models.PageSection.findAll({ where: { page_id: page.id }, order: [['sort_order', 'ASC']] });
    expect(rows.map((x) => x.type)).toEqual(['rich_text', 'spacer', 'rich_text']);
  });

  test('unknown section types are rejected', async () => {
    const page = await models.Page.findOne({ where: { slug: 'germany-study-guide' } });
    const r = await json(s.agent.put(`/admin/pages/${page.id}/sections`)).send({ sections: [{ type: 'evil', data: {} }] });
    expect(r.status).toBeGreaterThanOrEqual(400);
  });

  test('menus can be edited and appear in the header', async () => {
    const admin = await login(await createUser(['administrator']));
    const menu = await models.Menu.findOne({ where: { location: 'header' } });
    const items = [{ label: 'Home', url: '/', children: [] }, { label: 'Destinations', url: '/destinations', children: [{ label: 'Czech Republic', url: '/destinations/czech-republic' }] }];
    const r = await admin.agent.post(`/admin/menus/${menu.id}`).set('X-CSRF-Token', admin.csrf).set('Accept', 'application/json').send({ items });
    expect(r.status).toBe(200);
    const home = await request(getApp()).get('/');
    expect(home.text).toContain('/destinations/czech-republic');
  });
});
