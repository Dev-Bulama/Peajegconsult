const { request, getApp, models, createUser, login, ORIGIN } = require('./helpers');
const settings = require('../src/services/settingsService');

afterAll(() => models.sequelize.close());

describe('Native live chat', () => {
  beforeAll(async () => { await settings.setMany({ 'chat.mode': 'native', 'chat.hours': { days: [0, 1, 2, 3, 4, 5, 6], start: '00:00', end: '23:59', timezone: 'UTC' } }); });

  test('visitor starts a chat, staff replies, visitor polls the reply', async () => {
    const visitor = request.agent(getApp());
    const start = await visitor.post('/chat/start').set('Origin', ORIGIN).set('Host', '127.0.0.1').send({ name: 'Visitor', email: 'v@example.com', message: 'Hello, do you help with Malta visas?' });
    expect(start.status).toBe(200);
    expect(start.body.messages.some((m) => m.sender === 'visitor')).toBe(true);
    const conv = await models.ChatConversation.findOne({ where: { visitor_email: 'v@example.com' } });
    expect(conv.unread_admin).toBeGreaterThan(0);

    const staff = await login(await createUser(['customer-support']));
    expect((await staff.agent.get(`/admin/chat/${conv.id}`)).status).toBe(200);
    const reply = await staff.agent.post(`/admin/chat/${conv.id}/reply`).set('X-CSRF-Token', staff.csrf).set('Accept', 'application/json').send({ body: 'Yes we do! 🇲🇹' });
    expect(reply.status).toBe(200);

    const poll = await visitor.get('/chat/poll?after=0');
    expect(poll.body.messages.some((m) => m.sender === 'staff' && m.body.includes('Yes we do'))).toBe(true);
  });

  test('a visitor without the chat cookie cannot read conversations', async () => {
    const r = await request(getApp()).get('/chat/poll?after=0');
    expect(r.body.messages || []).toHaveLength(0);
  });

  test('chat endpoints are disabled when chat mode is not native', async () => {
    await settings.setMany({ 'chat.mode': 'none' });
    const r = await request(getApp()).post('/chat/start').set('Origin', ORIGIN).set('Host', '127.0.0.1').send({ name: 'x', email: 'x@example.com', message: 'hi' });
    expect(r.status).toBe(404);
  });
});
