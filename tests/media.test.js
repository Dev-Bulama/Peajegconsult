const path = require('path');
const fs = require('fs');
const { models, createUser, login } = require('./helpers');

afterAll(() => models.sequelize.close());
const PNG = fs.readFileSync(path.join(__dirname, '..', 'public', 'images', 'peajeg-logo.png'));

describe('Media library', () => {
  let s;
  beforeAll(async () => { s = await login(await createUser(['content-editor'])); });
  const up = (buf, name) => s.agent.post('/admin/media/upload').set('X-CSRF-Token', s.csrf).set('Accept', 'application/json').attach('file', buf, name);

  test('uploads an image and creates thumbnails', async () => {
    const r = await up(PNG, 'logo.png');
    expect(r.status).toBe(200);
    const m = await models.Media.findByPk(r.body.media.id);
    expect(m.kind).toBe('image');
    expect(m.width).toBeGreaterThan(0);
    const list = await s.agent.get('/admin/media/api?kind=image').set('Accept', 'application/json');
    expect(list.body.items.some((x) => x.id === m.id)).toBe(true);
  });

  test('rejects files whose content does not match the extension', async () => {
    const r = await up(Buffer.from('<?php echo 1; ?>'), 'shell.png');
    expect(r.status).toBe(422);
  });

  test('rejects dangerous file types', async () => {
    expect((await up(Buffer.from('<svg onload=alert(1)>'), 'x.html')).status).toBe(422);
    expect((await up(Buffer.from('MZ....'), 'x.exe')).status).toBe(422);
  });

  test('blog authors cannot delete media', async () => {
    const author = await login(await createUser(['blog-author']));
    const m = await models.Media.findOne();
    const r = await author.agent.post(`/admin/media/${m.id}/delete`).type('form').send({ _csrf: author.csrf });
    expect(r.status).toBe(403);
  });
});
