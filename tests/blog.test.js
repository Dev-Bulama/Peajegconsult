const { request, getApp, models, createUser, login } = require('./helpers');

afterAll(() => models.sequelize.close());

describe('Blog', () => {
  test('imported draft posts are not public', async () => {
    expect((await request(getApp()).get('/blog/how-to-prepare-for-a-student-visa-interview')).status).toBe(404);
  });

  test('editor publishes a post with category & tags; appears on /blog, sitemap and category page', async () => {
    const { agent, csrf } = await login(await createUser(['content-editor']));
    const cat = await models.BlogCategory.findOne({ where: { slug: 'visa-tips' } });
    const r = await agent.post('/admin/blog/posts').type('form').send({ _csrf: csrf, title: 'Visa Checklist 2027', excerpt: 'Short summary', content: '<h2>Docs</h2><table><tr><td>Passport</td></tr></table><blockquote>Tip</blockquote><script>bad()</script>', category_id: cat.id, tags: 'visa, checklist', status: 'published', seo_title: 'Visa checklist' });
    expect(r.status).toBe(302);
    const post = await request(getApp()).get('/blog/visa-checklist-2027');
    expect(post.status).toBe(200);
    expect(post.text).toContain('<table>');
    expect(post.text).not.toContain('bad()');
    expect(post.text).toContain('"@type":"BlogPosting"');
    expect((await request(getApp()).get('/blog')).text).toContain('Visa Checklist 2027');
    expect((await request(getApp()).get('/blog/category/visa-tips')).text).toContain('Visa Checklist 2027');
    expect((await request(getApp()).get('/blog/tag/checklist')).text).toContain('Visa Checklist 2027');
    expect((await request(getApp()).get('/blog?q=checklist')).text).toContain('Visa Checklist 2027');
    expect((await request(getApp()).get('/sitemap.xml')).text).toContain('/blog/visa-checklist-2027');
  });

  test('blog author cannot publish (post stays draft)', async () => {
    const { agent, csrf } = await login(await createUser(['blog-author']));
    await agent.post('/admin/blog/posts').type('form').send({ _csrf: csrf, title: 'Author Attempt', content: '<p>x</p>', status: 'published' });
    const p = await models.BlogPost.findOne({ where: { title: 'Author Attempt' } });
    expect(p.status).toBe('draft');
    expect((await request(getApp()).get(`/blog/${p.slug}`)).status).toBe(404);
  });

  test('scheduled posts are hidden until their date', async () => {
    await models.BlogPost.create({ title: 'Future Post', slug: 'future-post', content: '<p>x</p>', status: 'scheduled', published_at: new Date(Date.now() + 86400000) });
    expect((await request(getApp()).get('/blog/future-post')).status).toBe(404);
  });
});
