const { request, getApp, models, createUser, login, ORIGIN } = require('./helpers');
const newsletter = require('../src/services/newsletterService');
const settings = require('../src/services/settingsService');

afterAll(() => models.sequelize.close());

const subscribe = (email, extra = {}) => request(getApp()).post('/newsletter/subscribe')
  .set('Origin', ORIGIN).set('Host', '127.0.0.1').set('Accept', 'application/json').type('form').send({ email, ...extra });

const emailsTo = (recipient, type) => models.Notification.findAll({ where: { channel: 'email', recipient, ...(type ? { type } : {}) }, order: [['id', 'ASC']] });
const tokenFrom = (html, path) => new RegExp(`${path}/([a-f0-9]+)`).exec(html)[1];

async function confirmedSubscriber(email) {
  await subscribe(email);
  const [mail] = await emailsTo(email, 'newsletter.confirm');
  await request(getApp()).get(`/newsletter/confirm/${tokenFrom(mail.body, '/newsletter/confirm')}`);
  return models.NewsletterSubscriber.findOne({ where: { email } });
}

describe('Blog email subscriptions', () => {
  test('subscribing sends a confirmation email; nothing is sent until the link is clicked (double opt-in)', async () => {
    const r = await subscribe('reader1@example.com', { name: 'Ada' });
    expect(r.status).toBe(200);
    expect(r.body.status).toBe('pending');
    expect(r.body.message).toMatch(/check your inbox/i);
    const sub = await models.NewsletterSubscriber.findOne({ where: { email: 'reader1@example.com' } });
    expect(sub.status).toBe('pending');
    expect(sub.consent_at).toBeTruthy();
    const [confirmMail] = await emailsTo('reader1@example.com', 'newsletter.confirm');
    expect(confirmMail.subject).toMatch(/confirm/i);

    const page = await request(getApp()).get(`/newsletter/confirm/${tokenFrom(confirmMail.body, '/newsletter/confirm')}`);
    expect(page.status).toBe(200);
    expect(page.text).toContain('You are subscribed');
    await sub.reload();
    expect(sub.status).toBe('subscribed');
    expect(sub.confirmed_at).toBeTruthy();
    expect((await emailsTo('reader1@example.com', 'newsletter.welcome')).length).toBe(1);
  });

  test('the browser form (multipart FormData, as sent by site.js) works', async () => {
    const r = await request(getApp()).post('/newsletter/subscribe').set('Origin', ORIGIN).set('Host', '127.0.0.1').set('Accept', 'application/json')
      .field('email', 'multipart@example.com').field('_hp', '').field('_page', '/blog');
    expect(r.status).toBe(200);
    expect(r.body.status).toBe('pending');
    expect((await models.NewsletterSubscriber.findOne({ where: { email: 'multipart@example.com' } })).source).toBe('/blog');
  });

  test('invalid emails, bots and cross-site posts are refused', async () => {
    expect((await subscribe('not-an-email')).status).toBe(422);
    await subscribe('bot@example.com', { _hp: 'filled' });
    expect(await models.NewsletterSubscriber.findOne({ where: { email: 'bot@example.com' } })).toBeNull();
    const cross = await request(getApp()).post('/newsletter/subscribe').set('Origin', 'https://evil.example').set('Host', '127.0.0.1').type('form').send({ email: 'x@example.com' });
    expect(cross.status).toBe(403);
    expect((await request(getApp()).get('/newsletter/confirm/badtokenbadtokenbadtoken')).text).toContain('no longer valid');
  });

  test('subscribing twice does not create duplicates', async () => {
    await confirmedSubscriber('twice@example.com');
    const again = await subscribe('twice@example.com');
    expect(again.body.status).toBe('already');
    expect(await models.NewsletterSubscriber.count({ where: { email: 'twice@example.com' } })).toBe(1);
  });

  test('publishing a post emails confirmed subscribers once, with an unsubscribe link and headers', async () => {
    await confirmedSubscriber('reader2@example.com');
    await subscribe('pending-only@example.com'); // never confirms
    const { agent, csrf } = await login(await createUser(['content-editor']));
    const res = await agent.post('/admin/blog/posts').type('form').send({ _csrf: csrf, title: 'Canada Study Permit Update', excerpt: 'What changed this year.', content: '<p>Details</p>', status: 'published', _notify_field: '1', notify_subscribers: '1' });
    expect(res.status).toBe(302);
    const post = await models.BlogPost.findOne({ where: { title: 'Canada Study Permit Update' } });
    expect(post.subscribers_notified_at).toBeTruthy();

    const queued = await emailsTo('reader2@example.com', 'blog.new_post');
    expect(queued.length).toBe(1);
    expect(queued[0].status).toBe('queued');
    expect(queued[0].subject).toContain('Canada Study Permit Update');
    expect(queued[0].body).toContain(`/blog/${post.slug}`);
    expect(queued[0].body).toContain('/newsletter/unsubscribe/');
    expect((await emailsTo('pending-only@example.com', 'blog.new_post')).length).toBe(0);

    await newsletter.sendQueued(1000);
    await queued[0].reload();
    expect(queued[0].status).toBe('sent');
    const sent = require('../src/services/mailService').lastMessage;
    expect(sent).toBeTruthy();

    // Updating the post later does not email anyone again.
    await agent.post(`/admin/blog/posts/${post.id}`).type('form').send({ _csrf: csrf, title: 'Canada Study Permit Update', content: '<p>Details, updated</p>', status: 'published' });
    expect((await emailsTo('reader2@example.com', 'blog.new_post')).length).toBe(1);
  });

  test('List-Unsubscribe headers are added to article emails', async () => {
    const sub = await confirmedSubscriber('headers@example.com');
    const post = await models.BlogPost.create({ title: 'Header Test', slug: 'header-test', content: '<p>x</p>', status: 'published', published_at: new Date() });
    await newsletter.queuePost(post);
    await newsletter.sendQueued(1000);
    const [n] = await emailsTo('headers@example.com', 'blog.new_post');
    expect(n.status).toBe('sent');
    const msg = require('../src/services/mailService').lastMessage;
    const all = JSON.stringify(msg);
    expect(all).toContain(`/newsletter/unsubscribe/${sub.token}`);
    expect(all).toContain('List-Unsubscribe=One-Click');
  });

  test('the per-post switch lets editors publish without emailing', async () => {
    await confirmedSubscriber('reader3@example.com');
    const { agent, csrf } = await login(await createUser(['content-editor']));
    await agent.post('/admin/blog/posts').type('form').send({ _csrf: csrf, title: 'Quiet Post', content: '<p>x</p>', status: 'published', _notify_field: '1' });
    const post = await models.BlogPost.findOne({ where: { title: 'Quiet Post' } });
    expect(post.notify_subscribers).toBe(false);
    expect(post.subscribers_notified_at).toBeNull();
    expect(await models.Notification.count({ where: { type: 'blog.new_post', link: `/admin/blog/posts/${post.id}/edit` } })).toBe(0);
  });

  test('drafts do not email; scheduled posts are emailed by the scheduler once they go live', async () => {
    await confirmedSubscriber('reader4@example.com');
    const draft = await models.BlogPost.create({ title: 'Draft Only', slug: 'draft-only', content: '<p>x</p>', status: 'draft' });
    expect(await newsletter.queuePost(draft)).toBe(0);
    const future = await models.BlogPost.create({ title: 'Scheduled Tips', slug: 'scheduled-tips', content: '<p>x</p>', status: 'scheduled', published_at: new Date(Date.now() + 3600000) });
    await require('../src/services/scheduler').runAll();
    expect(await models.Notification.count({ where: { type: 'blog.new_post', link: `/admin/blog/posts/${future.id}/edit` } })).toBe(0);
    await future.update({ published_at: new Date(Date.now() - 60000) });
    await require('../src/services/scheduler').runAll();
    const n = await models.Notification.findOne({ where: { type: 'blog.new_post', recipient: 'reader4@example.com', link: `/admin/blog/posts/${future.id}/edit` } });
    expect(n).toBeTruthy();
    expect(n.status).toBe('sent');
  });

  test('unsubscribe: GET only asks, POST unsubscribes, one-click works and queued emails are cancelled', async () => {
    const sub = await confirmedSubscriber('leaver@example.com');
    const ask = await request(getApp()).get(`/newsletter/unsubscribe/${sub.token}`);
    expect(ask.status).toBe(200);
    expect(ask.text).toContain('Yes, unsubscribe me');
    await sub.reload();
    expect(sub.status).toBe('subscribed'); // a link scanner opening the URL must not unsubscribe anyone

    const post = await models.BlogPost.create({ title: 'Queued Then Left', slug: 'queued-then-left', content: '<p>x</p>', status: 'published', published_at: new Date() });
    await newsletter.queuePost(post);
    // One-click unsubscribe as sent by Gmail (cross-origin, form-encoded)
    const one = await request(getApp()).post(`/newsletter/unsubscribe/${sub.token}`).set('Origin', 'https://mail.google.com').type('form').send({ 'List-Unsubscribe': 'One-Click' });
    expect(one.status).toBe(200);
    await sub.reload();
    expect(sub.status).toBe('unsubscribed');
    const [pendingMail] = await emailsTo('leaver@example.com', 'blog.new_post');
    expect(pendingMail.status).toBe('cancelled');
    expect((await request(getApp()).post('/newsletter/unsubscribe/nope-nope-nope-nope')).status).toBe(404);
  });

  test('with double opt-in off, subscribers are added immediately', async () => {
    await settings.setMany({ 'newsletter.double_opt_in': false });
    const r = await subscribe('instant@example.com');
    expect(r.body.status).toBe('subscribed');
    expect((await emailsTo('instant@example.com', 'newsletter.welcome')).length).toBe(1);
    await settings.setMany({ 'newsletter.double_opt_in': true });
  });

  test('blog shows the subscribe box; admin can list, add, export and unsubscribe subscribers', async () => {
    const blog = await request(getApp()).get('/blog');
    expect(blog.text).toContain('action="/newsletter/subscribe"');
    const { agent, csrf } = await login(await createUser(['administrator']));
    const list = await agent.get('/admin/subscribers');
    expect(list.status).toBe(200);
    expect(list.text).toContain('reader1@example.com');
    await agent.post('/admin/subscribers').type('form').send({ _csrf: csrf, email: 'event@example.com', name: 'Event Visitor', consent_confirmed: '1' });
    const added = await models.NewsletterSubscriber.findOne({ where: { email: 'event@example.com' } });
    expect(added.status).toBe('subscribed');
    await agent.post('/admin/subscribers').type('form').send({ _csrf: csrf, email: 'asked@example.com' });
    expect((await models.NewsletterSubscriber.findOne({ where: { email: 'asked@example.com' } })).status).toBe('pending');
    const csv = await agent.get('/admin/subscribers?format=csv');
    expect(csv.headers['content-type']).toMatch(/text\/csv/);
    expect(csv.text).toContain('event@example.com');
    await agent.post(`/admin/subscribers/${added.id}/unsubscribe`).type('form').send({ _csrf: csrf });
    await added.reload();
    expect(added.status).toBe('unsubscribed');
    const blogAuthor = await login(await createUser(['blog-author']));
    expect((await blogAuthor.agent.get('/admin/subscribers')).status).toBe(403);
  });
});
