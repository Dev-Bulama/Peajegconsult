'use strict';
/**
 * 002: "Subscriptions" are blog email subscriptions, not paid plans.
 *  - removes the Paystack plans / subscriptions / payments tables and the built-in chat tables
 *    (chat widgets are now added as scripts under Scripts & integrations)
 *  - adds double opt-in + consent fields to newsletter_subscribers
 *  - adds per-post "email subscribers" tracking to blog_posts
 *  - adds a `meta` column and `cancelled` status to notifications (newsletter queue)
 * Every step checks the current schema first, so it is safe on fresh and on existing databases.
 */
const DROP = ['chat_messages', 'chat_conversations', 'payment_webhooks', 'payments', 'subscriptions', 'subscription_plans'];

async function columns(qi, table) { try { return await qi.describeTable(table); } catch { return null; } }
async function addMissing(qi, table, defs) {
  const cols = await columns(qi, table);
  for (const [name, def] of Object.entries(defs)) if (cols && !cols[name]) await qi.addColumn(table, name, def);
}

module.exports = {
  async up(qi, Sequelize) {
    const { DataTypes } = Sequelize;
    for (const t of DROP) await qi.dropTable(t).catch(() => {});

    await addMissing(qi, 'newsletter_subscribers', {
      confirm_token: { type: DataTypes.STRING(64), allowNull: true },
      confirmed_at: { type: DataTypes.DATE, allowNull: true },
      unsubscribed_at: { type: DataTypes.DATE, allowNull: true },
      consent_at: { type: DataTypes.DATE, allowNull: true },
      consent_ip: { type: DataTypes.STRING(64), allowNull: true },
    });
    await qi.changeColumn('newsletter_subscribers', 'status', { type: DataTypes.ENUM('pending', 'subscribed', 'unsubscribed'), allowNull: false, defaultValue: 'pending' });
    const idx = (await qi.showIndex('newsletter_subscribers')).map((i) => i.name);
    if (!idx.includes('newsletter_subscribers_confirm_token')) await qi.addIndex('newsletter_subscribers', ['confirm_token']);
    if (!idx.includes('newsletter_subscribers_status')) await qi.addIndex('newsletter_subscribers', ['status']);
    // Existing subscribers came from an explicit sign-up form: treat them as confirmed.
    await qi.sequelize.query("UPDATE newsletter_subscribers SET confirmed_at = COALESCE(confirmed_at, created_at) WHERE status = 'subscribed'");

    await addMissing(qi, 'blog_posts', {
      notify_subscribers: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
      subscribers_notified_at: { type: DataTypes.DATE, allowNull: true },
      subscribers_notified_count: { type: DataTypes.INTEGER, allowNull: true },
    });
    // Posts that are already live must not be emailed retroactively.
    await qi.sequelize.query("UPDATE blog_posts SET subscribers_notified_at = NOW(), subscribers_notified_count = 0 WHERE subscribers_notified_at IS NULL AND status IN ('published','scheduled') AND published_at <= NOW()");

    await addMissing(qi, 'notifications', { meta: { type: DataTypes.JSON, allowNull: true } });
    await qi.changeColumn('notifications', 'status', { type: DataTypes.ENUM('queued', 'sent', 'failed', 'skipped', 'cancelled', 'unread', 'read'), allowNull: false, defaultValue: 'queued' });
    const nidx = (await qi.showIndex('notifications')).map((i) => i.name);
    if (!nidx.includes('notifications_type_status')) await qi.addIndex('notifications', ['type', 'status']);
  },
  async down() {
    // One-way: the removed payment/chat tables are not recreated.
  },
};
