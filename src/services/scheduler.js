'use strict';
/**
 * Lightweight in-process scheduler (no Redis/queues needed on shared hosting).
 * The same tasks are exposed at /cron/run?token=... so an hPanel cron job can trigger them
 * if the Node process is idle/suspended.
 */
const newsletter = require('./newsletterService');
const mail = require('./mailService');
const payments = require('./paymentService');
const models = require('../models');

let timer = null; let running = false;

async function runAll() {
  if (running) return { skipped: true };
  running = true;
  try {
    const queuedPosts = await newsletter.queueDuePosts(); // scheduled posts that just went live
    const newsletterSent = await newsletter.sendQueued();
    const retried = await mail.retryFailed();
    const paymentsChecked = await payments.reconcilePending(); // pending Paystack payments with no callback/webhook
    const bookings = await require('./bookingService').housekeeping(); // release unpaid holds, send reminders
    // Housekeeping: drop expired password reset tokens and analytics older than 2 years.
    await models.PasswordReset.destroy({ where: { expires_at: { [models.Op.lt]: new Date(Date.now() - 7 * 86400000) } } });
    await models.AnalyticsEvent.destroy({ where: { created_at: { [models.Op.lt]: new Date(Date.now() - 730 * 86400000) } } });
    return { queuedPosts, newsletterSent, retried, paymentsChecked, bookings };
  } finally { running = false; }
}

function start(intervalMs = 5 * 60000) {
  if (timer) return;
  timer = setInterval(() => runAll().catch((e) => console.error('[scheduler]', e.message)), intervalMs);
  timer.unref();
  setTimeout(() => runAll().catch((e) => console.error('[scheduler]', e.message)), 15000).unref();
}
function stop() { if (timer) clearInterval(timer); timer = null; }

module.exports = { start, stop, runAll };
