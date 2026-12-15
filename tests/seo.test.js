const { request, getApp, models } = require('./helpers');

afterAll(() => models.sequelize.close());

describe('SEO', () => {
  test('pages have title, description, canonical, OG tags and structured data', async () => {
    const r = await request(getApp()).get('/about');
    expect(r.text).toMatch(/<title>About Us – PEAJEG Consults<\/title>/);
    expect(r.text).toMatch(/<meta name="description" content="[^"]+"/);
    expect(r.text).toMatch(/<link rel="canonical" href="[^"]+\/about"/);
    expect(r.text).toContain('property="og:title"');
    expect(r.text).toContain('application/ld+json');
    expect(r.text).toContain('BreadcrumbList');
  });

  test('sitemap.xml lists published pages and services only', async () => {
    const r = await request(getApp()).get('/sitemap.xml');
    expect(r.headers['content-type']).toMatch(/xml/);
    expect(r.text).toContain('/about</loc>');
    expect(r.text).toContain('/services/study-abroad</loc>');
    expect(r.text).not.toContain('/terms</loc>'); // draft
  });

  test('robots.txt points to the sitemap and blocks the admin', async () => {
    const r = await request(getApp()).get('/robots.txt');
    expect(r.text).toContain('Sitemap:');
    expect(r.text).toContain('Disallow: /admin');
  });

  test('404 page is friendly and does not leak stack traces', async () => {
    const r = await request(getApp()).get('/definitely-not-here');
    expect(r.status).toBe(404);
    expect(r.text).not.toMatch(/at .*\.js:\d+/);
  });

  test('security headers are set', async () => {
    const r = await request(getApp()).get('/');
    expect(r.headers['x-content-type-options']).toBe('nosniff');
    expect(r.headers['content-security-policy']).toBeTruthy();
    expect(r.headers['x-powered-by']).toBeUndefined();
  });

  test('healthz responds', async () => {
    expect((await request(getApp()).get('/healthz')).status).toBe(200);
  });
});
