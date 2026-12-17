const { request, getApp, models } = require('./helpers');
const mediaService = require('../src/services/mediaService');
const heroSeeder = require('../src/db/seeders/009-hero-slideshow');

const heroMedia = () => models.Media.findAll({ where: { original_name: heroSeeder.PHOTOS.map(([f]) => `hero-${f}`) } });

afterAll(async () => {
  // the seeder writes real image files: remove the test copies
  for (const m of await heroMedia()) await mediaService.remove(m).catch(() => {});
  await models.sequelize.close();
});

describe('Homepage hero slideshow', () => {
  test('seeded photos are in the media library with alt text', async () => {
    const media = await heroMedia();
    expect(media).toHaveLength(heroSeeder.PHOTOS.length);
    for (const m of media) {
      expect(m.alt_text).toBeTruthy();
      expect(m.visibility).toBe('public');
    }
  });

  test('homepage renders the slideshow with controls and mixed effects', async () => {
    const r = await request(getApp()).get('/');
    expect(r.status).toBe(200);
    expect(r.text).toContain('data-hero-slides');
    expect((r.text.match(/class="hs-slide /g) || []).length).toBe(heroSeeder.PHOTOS.length);
    for (const fx of ['fx-zoom', 'fx-slide', 'fx-fade', 'fx-rise']) expect(r.text).toContain(fx);
    expect((r.text.match(/class="hs-dot/g) || []).length).toBe(heroSeeder.PHOTOS.length);
    expect(r.text).toContain('data-pause');
    expect(r.text).toContain('alt="A smiling graduate in cap and gown"');
  });

  test('stylesheet and script links carry a content fingerprint, not a fixed version', async () => {
    const r = await request(getApp()).get('/');
    expect(r.text).toMatch(/\/css\/site\.css\?v=[0-9a-f]{10}"/);
    expect(r.text).toMatch(/\/js\/site\.js\?v=[0-9a-f]{10}"/);
    expect(r.text).toContain('.hs-slide{position:absolute');
  });

  test('running the seeder again changes nothing', async () => {
    const before = await models.Media.count();
    await heroSeeder.up();
    expect(await models.Media.count()).toBe(before);
  });
});
