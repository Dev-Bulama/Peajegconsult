const { request, getApp, models, createUser, login } = require('./helpers');
const icons = require('../src/utils/icons');

afterAll(() => models.sequelize.close());

const EMOJI = new RegExp(icons.EMOJI_RE.source, 'u');
const firstEmoji = (html) => { const m = html.match(EMOJI); return m ? html.slice(Math.max(0, m.index - 60), m.index + 20) : null; };

describe('Icons', () => {
  test('icon helper renders Font Awesome and maps old emoji', () => {
    expect(icons.icon('graduation-cap')).toBe('<i class="fa-solid fa-graduation-cap" aria-hidden="true"></i>');
    expect(icons.icon('fa-brands fa-whatsapp')).toContain('fa-brands fa-whatsapp');
    expect(icons.icon('🛂')).toContain('fa-passport');
    expect(icons.icon('"><script>')).toBe('');
    expect(icons.iconText('🛡️ SCUML Certified')).toBe('<i class="fa-solid fa-shield-halved" aria-hidden="true"></i> <span>SCUML Certified</span>');
    expect(icons.iconText('<b>x</b>', 'check')).toContain('&lt;b&gt;');
    expect(icons.flag('cz')).toContain('fi fi-cz');
    expect(icons.flag('x"y')).toBe('');
  });

  test('stored content converts emoji into icon fields', () => {
    const out = icons.convertData({ slides: [{ label: '🎓 Educational Consulting', button_label: '📅 Book a Call' }], badges: [{ text: '✅ CAC Registered' }], visual_icon: '🌍' });
    expect(out.slides[0]).toMatchObject({ label: 'Educational Consulting', label_icon: 'graduation-cap', button_label: 'Book a Call', button_icon: 'calendar-check' });
    expect(out.badges[0]).toEqual({ text: 'CAC Registered', icon: 'circle-check' });
    expect(out.visual_icon).toBe('earth-africa');
  });

  test('public pages show Font Awesome icons and no emoji', async () => {
    for (const url of ['/', '/about', '/services', '/services/study-abroad', '/destinations', '/contact', '/blog', '/testimonials']) {
      const r = await request(getApp()).get(url);
      expect(r.status).toBe(200);
      expect(r.text).toContain('/vendor/fontawesome/css/all.min.css');
      expect({ url, emoji: firstEmoji(r.text) }).toEqual({ url, emoji: null });
    }
    const home = await request(getApp()).get('/');
    expect(home.text).toContain('fa-graduation-cap');
  });

  test('icon and flag assets are served locally', async () => {
    const css = await request(getApp()).get('/vendor/fontawesome/css/all.min.css');
    expect(css.status).toBe(200);
    const font = await request(getApp()).get('/vendor/fontawesome/webfonts/fa-solid-900.woff2');
    expect(font.status).toBe(200);
    const flag = await request(getApp()).get('/vendor/flags/flags/4x3/ca.svg');
    expect(flag.status).toBe(200);
  });

  test('admin screens show no emoji', async () => {
    const { agent } = await login(await createUser(['super-admin']));
    for (const url of ['/admin', '/admin/pages', '/admin/blog/posts', '/admin/subscribers', '/admin/media', '/admin/menus', '/admin/r/services', '/admin/r/destinations',
      '/admin/r/testimonials', '/admin/enquiries', '/admin/forms', '/admin/settings', '/admin/scripts', '/admin/users', '/admin/analytics', '/admin/notifications', '/admin/payments', '/admin/payments/links', '/admin/r/fees', '/admin/settings/payments']) {
      const r = await agent.get(url);
      expect({ url, status: r.status }).toEqual({ url, status: 200 });
      expect({ url, emoji: firstEmoji(r.text) }).toEqual({ url, emoji: null });
    }
    const page = await models.Page.findOne({ where: { slug: 'home' } }) || await models.Page.findOne({ where: { is_homepage: true } });
    const builder = await agent.get(`/admin/pages/${page.id}/edit`);
    expect({ emoji: firstEmoji(builder.text) }).toEqual({ emoji: null });
  });
});
