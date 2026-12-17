#!/usr/bin/env node
'use strict';
/**
 * Captures screenshots of every public page, every admin screen and the main workflows.
 * Development helper — needs Playwright (`npm i -D playwright` + a Chromium) and a running local server
 * with seeded data. Usage:
 *   BASE_URL=http://localhost:3000 ADMIN_EMAIL=… ADMIN_PASSWORD=… node scripts/screenshots.js
 * Output: docs/screenshots/*.jpg
 *
 * Payment screenshots: start the app with a dummy test key and the local Paystack stand-in below,
 *   PAYSTACK_SECRET_KEY=sk_test_local_mock PAYSTACK_BASE_URL=http://127.0.0.1:3999 node server.js
 * The stand-in only answers initialize/verify on this machine; no real Paystack account is used.
 * ONLY=payments captures just the payment screens, numbered after the existing files.
 * ONLY=growth captures the website growth features (pathway homepage, finder, multi-step forms,
 * visa refusal page, booking, free downloads and their admin screens), numbered after the existing files.
 */
const path = require('path');
const fs = require('fs');
const { chromium, devices } = require('playwright');

const BASE = process.env.BASE_URL || 'http://localhost:3000';
const OUT = path.join(__dirname, '..', 'docs', 'screenshots');
const EMAIL = process.env.ADMIN_EMAIL; const PASSWORD = process.env.ADMIN_PASSWORD;
fs.mkdirSync(OUT, { recursive: true });

const ONLY_GROWTH = process.env.ONLY === 'growth';
const ONLY_PAYMENTS = process.env.ONLY === 'payments' || ONLY_GROWTH;
const GROWTH_RE = /growth|booking|book-|download|assessment|trip|appeal|pathway|finder|pillars|builder-steps/;
if (ONLY_GROWTH) for (const f of fs.readdirSync(OUT)) if (/^\d+-/.test(f) && GROWTH_RE.test(f)) fs.unlinkSync(path.join(OUT, f));
let n = ONLY_PAYMENTS ? fs.readdirSync(OUT).filter((f) => /^\d+-/.test(f) && (ONLY_GROWTH || !/-pay|payment|fees/.test(f))).length : 0;
async function settle(page) {
  for (let y = 0; y < 12000; y += 500) { await page.mouse.wheel(0, 500); await page.waitForTimeout(40); }
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(800);
}
async function shot(page, name, { full = true, scroll = true } = {}) {
  if (scroll) await settle(page);
  n += 1;
  const file = path.join(OUT, `${String(n).padStart(2, '0')}-${name}.jpg`);
  await page.screenshot({ path: file, fullPage: full, type: 'jpeg', quality: 78 });
  console.log('shot:', path.basename(file));
}
async function go(page, url) { await page.goto(BASE + url, { waitUntil: 'networkidle' }).catch(() => page.waitForLoadState('domcontentloaded')); }

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  // Third-party widgets are blocked so screenshots are deterministic.
  await ctx.route(/skillychat|tawk\.to|googletagmanager/, (r) => r.abort());
  const page = await ctx.newPage();

  if (!ONLY_PAYMENTS) {
  /* ---------- Public website ---------- */
  for (const [url, name] of [['/', 'public-home'], ['/about', 'public-about'], ['/services', 'public-services'], ['/services/visa-assistance', 'public-service-detail'],
    ['/testimonials', 'public-testimonials'], ['/contact', 'public-contact'], ['/blog', 'public-blog'], ['/destinations', 'public-destinations'],
    ['/destinations/czech-republic', 'public-destination-detail'], ['/privacy-policy', 'public-privacy-policy'], ['/this-page-does-not-exist', 'public-404']]) {
    await go(page, url); await shot(page, name);
  }
  const mobile = await browser.newContext({ ...devices['iPhone 13'] });
  await mobile.route(/skillychat|tawk\.to/, (r) => r.abort());
  const mp = await mobile.newPage();
  await go(mp, '/'); await shot(mp, 'public-home-mobile');
  await mp.click('[data-menu-toggle], .nav-toggle, button[aria-label*="menu" i]').catch(() => {});
  await mp.waitForTimeout(500); await shot(mp, 'public-mobile-menu', { full: false, scroll: false });
  await mobile.close();

  /* ---------- Process: visitor submits the contact form ---------- */
  await go(page, '/contact');
  const f = page.locator('form[data-ajax-form], form.cms-form').first();
  await f.locator('[name=full_name]').fill('Amaka Test');
  await f.locator('[name=mobile]').fill('+234 801 000 0000');
  await f.locator('[name=email]').fill('amaka.test@example.com');
  await f.locator('[name=country]').selectOption('Czech Republic');
  await f.locator('[name=purpose]').selectOption('Study Abroad');
  await f.locator('[name=message]').fill('Hello, I would like to study in Prague next September. What are the requirements?');
  await f.scrollIntoViewIfNeeded();
  await page.screenshot({ path: path.join(OUT, `${String(++n).padStart(2, '0')}-process-contact-form-filled.jpg`), type: 'jpeg', quality: 78 }); console.log('shot: contact filled');
  await f.locator('[name=consent]').check();
  await f.locator('button[type=submit]').click();
  await page.waitForSelector('.form-msg.ok', { timeout: 8000 }).catch(() => {});
  await page.evaluate(() => { const m = document.querySelector('.form-msg.ok'); if (m) window.scrollBy(0, m.getBoundingClientRect().top - 220); });
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(OUT, `${String(++n).padStart(2, '0')}-process-contact-form-success.jpg`), type: 'jpeg', quality: 78 }); console.log('shot: contact success');
  await go(page, '/contact');
  await page.locator('form button[type=submit]').first().click(); // empty submit → validation
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(OUT, `${String(++n).padStart(2, '0')}-process-contact-form-validation.jpg`), type: 'jpeg', quality: 78 }); console.log('shot: validation');

  }
  /* ---------- Admin ---------- */
  await go(page, '/admin/login'); if (!ONLY_PAYMENTS) await shot(page, 'admin-login', { full: false });
  if (!EMAIL || !PASSWORD) { console.log('Set ADMIN_EMAIL / ADMIN_PASSWORD to capture the admin.'); await browser.close(); return; }
  await page.fill('[name=email]', EMAIL); await page.fill('[name=password]', PASSWORD);
  await Promise.all([page.waitForNavigation(), page.click('button:has-text("Sign in")')]);

  if (!ONLY_PAYMENTS) {
  const admin = [
    ['/admin', 'admin-dashboard'], ['/admin/enquiries', 'admin-crm-enquiries'],
  ];
  for (const [url, name] of admin) { await go(page, url); await shot(page, name); }
  await page.click('table a[href^="/admin/enquiries/"]');
  await page.waitForLoadState('networkidle'); await shot(page, 'admin-crm-enquiry-detail');
  await page.selectOption('select[name=status]', 'contacted');
  await Promise.all([page.waitForNavigation(), page.click('form[action$="' + page.url().split('/').pop() + '"] button.btn-primary')]);
  await page.fill('textarea[name=body]', 'Called Amaka — sending the Czech student visa checklist by email.');
  await page.selectOption('select[name=type]', 'call');
  await Promise.all([page.waitForNavigation(), page.click('#notes button.btn-primary, form[action$="/notes"] button')]);
  await shot(page, 'process-crm-status-and-note');

  await go(page, '/admin/pages'); await shot(page, 'admin-pages');
  await go(page, '/admin/pages?new=1'); await shot(page, 'admin-pages-new-dialog', { full: false });
  await go(page, '/admin/pages/1/builder'); await page.waitForTimeout(1500); await shot(page, 'admin-page-builder', { full: false, scroll: false });
  await page.locator('[\\@click="select(s.uid)"]').nth(2).click().catch(() => {});
  await page.waitForTimeout(800); await shot(page, 'admin-page-builder-edit-section', { full: false, scroll: false });
  await page.locator('[\\@click="tab=\'style\'"]').first().click().catch(() => {});
  await page.waitForTimeout(500); await shot(page, 'admin-page-builder-style-settings', { full: false, scroll: false });
  await page.locator('[\\@click="openLibrary(sections.length)"]').first().click().catch(() => {});
  await page.waitForTimeout(600); await shot(page, 'admin-page-builder-section-library', { full: false, scroll: false });
  await page.keyboard.press('Escape');
  await page.locator('[\\@click="panel=\'history\'"]').first().click().catch(() => {});
  await page.waitForTimeout(500); await shot(page, 'admin-page-builder-versions', { full: false, scroll: false });

  const rest = [
    ['/admin/media', 'admin-media-library'], ['/admin/blog/posts', 'admin-blog-posts'], ['/admin/blog/posts/1/edit', 'admin-blog-editor'],
    ['/admin/r/services', 'admin-services'], ['/admin/r/services/2/edit', 'admin-service-edit'], ['/admin/r/destinations', 'admin-destinations'],
    ['/admin/r/testimonials', 'admin-testimonials'], ['/admin/forms', 'admin-forms'], ['/admin/forms/1/edit', 'admin-form-builder'],
    ['/admin/forms/1/submissions', 'admin-form-submissions'],
    ['/admin/appearance', 'admin-appearance-brand'], ['/admin/appearance/colours', 'admin-appearance-colours'], ['/admin/appearance/footer', 'admin-appearance-footer'],
    ['/admin/menus', 'admin-menus'], ['/admin/settings', 'admin-settings-general'], ['/admin/settings/contact', 'admin-settings-contact'],
    ['/admin/settings/seo', 'admin-settings-seo'], ['/admin/settings/newsletter', 'admin-settings-blog-subscriptions'], ['/admin/settings/email', 'admin-settings-email'],
    ['/admin/scripts', 'admin-scripts'], ['/admin/r/email-templates', 'admin-email-templates'], ['/admin/r/email-templates/1/edit', 'admin-email-template-edit'],
    ['/admin/users', 'admin-users-roles'], ['/admin/roles/3/edit', 'admin-role-permissions'], ['/admin/users/new', 'admin-user-new'],
    ['/admin/notifications', 'admin-notifications'], ['/admin/notifications?tab=email', 'admin-email-log'], ['/admin/analytics', 'admin-analytics'],
    ['/admin/audit', 'admin-audit-log'], ['/admin/search?q=amaka', 'admin-global-search'],
  ];
  for (const [url, name] of rest) { await go(page, url); await shot(page, name); }

  /* ---------- Process: blog email subscription ---------- */
  const models = require('../src/models');
  const mail = require('../src/services/mailService');
  // Renders a queued/sent email exactly as subscribers receive it.
  const emailShot = async (where, name) => {
    const row = await models.Notification.findOne({ where, order: [['id', 'DESC']] });
    if (!row) { console.log('no email for', name); return; }
    const p = await ctx.newPage();
    await p.setViewportSize({ width: 760, height: 900 });
    await p.setContent(`<div style="font:13px Arial;padding:10px 16px;background:#eef1f5;color:#334"><b>To:</b> ${row.recipient}<br><b>Subject:</b> ${row.subject}</div>${await mail.layout(row.body)}`, { waitUntil: 'networkidle' }).catch(() => {});
    n += 1; await p.screenshot({ path: path.join(OUT, `${String(n).padStart(2, '0')}-${name}.jpg`), fullPage: true, type: 'jpeg', quality: 80 }); console.log('shot:', name);
    await p.close();
  };
  const reader = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  await reader.route(/skillychat|tawk\.to/, (r) => r.abort());
  const rp = await reader.newPage();
  await go(rp, '/blog');
  const box = rp.locator('.subscribe-box form').first();
  await box.locator('[name=email]').fill('chioma.reader@example.com');
  await box.scrollIntoViewIfNeeded();
  await box.locator('button[type=submit]').click();
  await rp.waitForSelector('.subscribe-box .form-msg.ok', { timeout: 8000 }).catch(() => {});
  await rp.evaluate(() => { const m = document.querySelector('.subscribe-box .form-msg.ok'); if (m) window.scrollBy(0, m.getBoundingClientRect().top - 520); });
  await rp.waitForTimeout(400);
  await rp.screenshot({ path: path.join(OUT, `${String(++n).padStart(2, '0')}-process-subscribe-check-inbox.jpg`), type: 'jpeg', quality: 78 }); console.log('shot: subscribe');
  await emailShot({ type: 'newsletter.confirm', recipient: 'chioma.reader@example.com' }, 'process-subscribe-confirmation-email');
  const pending = await models.NewsletterSubscriber.findOne({ where: { email: 'chioma.reader@example.com' } });
  await go(rp, `/newsletter/confirm/${pending.confirm_token}`); await shot(rp, 'process-subscribe-confirmed', { full: false, scroll: false });
  await go(page, '/admin/subscribers'); await shot(page, 'admin-blog-subscribers');

  await go(page, '/admin/blog/posts/new');
  await page.fill('[name=title]', 'Demo article: 5 documents every student visa needs');
  await page.fill('[name=excerpt]', 'Demo post created for screenshots only. Delete it before launch.').catch(() => {});
  await page.selectOption('select[name=status]', 'published');
  await shot(page, 'process-publish-post-email-subscribers', { full: false, scroll: false });
  await Promise.all([page.waitForNavigation(), page.locator('form button.btn-primary').first().click()]);
  await shot(page, 'process-post-published-and-emailed', { full: false, scroll: false });
  await require('../src/services/newsletterService').sendQueued(500);
  await emailShot({ type: 'blog.new_post', recipient: 'chioma.reader@example.com' }, 'process-new-article-email');
  await go(page, '/admin/subscribers'); await shot(page, 'admin-blog-subscribers-after-send');
  const sub = await models.NewsletterSubscriber.findOne({ where: { email: 'chioma.reader@example.com' } });
  await go(rp, `/newsletter/unsubscribe/${sub.token}`); await shot(rp, 'process-unsubscribe-confirm', { full: false, scroll: false });
  await Promise.all([rp.waitForNavigation(), rp.click('button:has-text("Yes, unsubscribe me")')]);
  await shot(rp, 'process-unsubscribed', { full: false, scroll: false });
  await reader.close();

  /* ---------- Process: add a live-chat widget (script) ---------- */
  await go(page, '/admin/scripts?provider=tawk');
  await page.locator('textarea[name=code]').fill('<!--Start of Tawk.to Script-->\n<script type="text/javascript">\nvar Tawk_API=Tawk_API||{}, Tawk_LoadStart=new Date();\n(function(){ var s1=document.createElement("script"); s1.async=true;\ns1.src=\'https://embed.tawk.to/YOUR_PROPERTY_ID/default\'; s1.charset=\'UTF-8\';\ns1.setAttribute(\'crossorigin\',\'*\'); document.body.appendChild(s1); })();\n</script>\n<!--End of Tawk.to Script-->');
  await shot(page, 'process-add-chat-widget');

  /* ---------- Process: 2FA setup ---------- */
  await go(page, '/admin/profile'); await shot(page, 'admin-profile');
  await Promise.all([page.waitForNavigation(), page.click('form[action="/admin/profile/2fa/start"] button')]);
  await shot(page, 'process-2fa-setup-qr');
  }

  if (ONLY_GROWTH) await growthShots(browser, ctx, page); else await paymentShots(browser, ctx, page);

  await browser.close();
  await require('../src/models').sequelize.close();
})().catch((e) => { console.error(e); process.exit(1); });

/* ---------- Process: online payments (Paystack) ---------- */
async function paymentShots(browser, ctx, page) {
  const http = require('http');
  const models = require('../src/models');
  const mail = require('../src/services/mailService');
  // Local stand-in for the Paystack API: remembers amounts and approves every transaction.
  const seen = {};
  const mock = http.createServer((req, res) => {
    let body = ''; req.on('data', (c) => { body += c; });
    req.on('end', () => {
      const send = (o) => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(o)); };
      if (req.url === '/transaction/initialize') {
        const b = JSON.parse(body); seen[b.reference] = b;
        return send({ status: true, data: { authorization_url: `${BASE}/payments/callback?reference=${b.reference}` /* real Paystack checkout page skipped; CSP allows only https or self */, access_code: 'local', reference: b.reference } });
      }
      let m = /^\/transaction\/verify\/(.+)$/.exec(req.url);
      if (m && seen[m[1]]) return send({ status: true, data: { reference: m[1], status: 'success', amount: seen[m[1]].amount, currency: seen[m[1]].currency, channel: 'card', gateway_response: 'Approved', id: Date.now(), paid_at: new Date().toISOString() } });
      m = /^\/checkout\/(.+)$/.exec(req.url); // the real Paystack page is not shown: go straight back
      if (m) { res.statusCode = 302; res.setHeader('Location', `${BASE}/payments/callback?reference=${m[1]}`); return res.end(); }
      return send({ status: false, message: 'not found' });
    });
  });
  await new Promise((r) => mock.listen(3999, '127.0.0.1', r));

  // Turn payments on through the admin, as an owner would.
  await go(page, '/admin/settings/payments');
  const on = page.locator('input[name="payments.enabled"]');
  if ((await on.inputValue()) !== '1') await page.click('label:has-text("Accept online payments with Paystack")');
  await shot(page, 'admin-settings-online-payments');
  await Promise.all([page.waitForNavigation(), page.locator('form button.btn-primary').first().click()]);

  // Example fees (amounts are placeholders for the screenshots; the owner sets real ones).
  const visa = await models.Service.findOne({ where: { slug: 'visa-assistance' } });
  const [consult] = await models.PaymentItem.findOrCreate({ where: { slug: 'example-consultation-fee' }, defaults: { name: 'Example: consultation fee', description: 'Placeholder fee for screenshots. Replace with your own before launch.', amount_type: 'fixed', amount: 10000, currency: 'NGN', service_id: visa ? visa.id : null, is_active: true, sort_order: 1 } });
  await models.PaymentItem.findOrCreate({ where: { slug: 'example-visa-assistance-payment' }, defaults: { name: 'Example: visa assistance payment', description: 'Pay an amount agreed with your consultant. Placeholder for screenshots.', amount_type: 'custom', min_amount: 5000, currency: 'NGN', service_id: visa ? visa.id : null, is_active: true, sort_order: 2 } });
  await go(page, '/admin/r/fees'); await shot(page, 'admin-fees');
  await go(page, `/admin/r/fees/${consult.id}/edit`); await shot(page, 'admin-fee-edit');

  const client = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  await client.route(/skillychat|tawk\.to/, (r) => r.abort());
  const cp = await client.newPage();
  await go(cp, '/pay'); await shot(cp, 'public-pay-fees');
  await go(cp, '/services/visa-assistance');
  const card = cp.locator('.aside-card:has-text("Pay online")').first();
  await card.scrollIntoViewIfNeeded().catch(() => {});
  await cp.waitForTimeout(400); await shot(cp, 'public-service-pay-online', { full: false, scroll: false });
  await go(cp, '/pay/example-visa-assistance-payment');
  await cp.fill('[name=name]', 'Amaka Test'); await cp.fill('[name=email]', 'amaka.test@example.com'); await cp.fill('[name=phone]', '+234 801 000 0000');
  await cp.fill('[name=amount]', '75000'); await cp.fill('[name=note]', 'Czech student visa, first instalment').catch(() => {});
  await shot(cp, 'process-pay-checkout-filled');
  await Promise.all([cp.waitForURL(/\/payments\/receipt\//, { timeout: 20000 }), cp.click('button:has-text("Continue to secure payment")')]);
  await cp.waitForLoadState('networkidle'); await shot(cp, 'process-pay-receipt');

  const emailShot = async (where, name) => {
    const row = await models.Notification.findOne({ where, order: [['id', 'DESC']] });
    if (!row) { console.log('no email for', name); return; }
    const p = await ctx.newPage(); await p.setViewportSize({ width: 760, height: 900 });
    await p.setContent(`<div style="font:13px Arial;padding:10px 16px;background:#eef1f5;color:#334"><b>To:</b> ${row.recipient}<br><b>Subject:</b> ${row.subject}</div>${await mail.layout(row.body)}`, { waitUntil: 'networkidle' }).catch(() => {});
    n += 1; await p.screenshot({ path: path.join(OUT, `${String(n).padStart(2, '0')}-${name}.jpg`), fullPage: true, type: 'jpeg', quality: 80 }); console.log('shot:', name);
    await p.close();
  };
  await emailShot({ type: 'payment.receipt' }, 'process-pay-receipt-email');

  // Staff send a payment link from an enquiry; the client pays it.
  const enq = await models.Enquiry.findOne({ include: [{ model: models.Customer, as: 'customer', required: true }], order: [['id', 'DESC']] });
  await go(page, `/admin/enquiries/${enq.id}`);
  await page.click('button:has-text("Request payment")');
  await page.selectOption('#pl-item', String(consult.id)).catch(() => {});
  await page.waitForTimeout(400); await shot(page, 'process-enquiry-request-payment');
  await Promise.all([page.waitForNavigation(), page.click('button:has-text("Create payment link")')]);
  await shot(page, 'process-enquiry-awaiting-payment');
  await emailShot({ type: 'payment.request' }, 'process-payment-link-email');
  const link = await models.PaymentRequest.findOne({ where: { enquiry_id: enq.id }, order: [['id', 'DESC']] });
  await go(cp, `/pay/r/${link.token}`); await shot(cp, 'process-payment-link-checkout');
  await Promise.all([cp.waitForURL(/\/payments\/receipt\//, { timeout: 20000 }), cp.click('button:has-text("Continue to secure payment")')]);
  await go(page, `/admin/enquiries/${enq.id}`); await shot(page, 'process-enquiry-paid-in-progress');
  await client.close();

  await go(page, '/admin/payments'); await shot(page, 'admin-payments');
  const paid = await models.Payment.findOne({ where: { status: 'success' }, order: [['id', 'DESC']] });
  await go(page, `/admin/payments/${paid.id}`); await shot(page, 'admin-payment-detail');
  await go(page, '/admin/payments/links'); await shot(page, 'admin-payment-links');
  await go(page, '/admin'); await shot(page, 'admin-dashboard-with-payments', { full: false });
  mock.close();
}

/* ---------- Website growth features ---------- */
async function growthShots(browser, ctx, page) {
  const models = require('../src/models');
  const settings = require('../src/services/settingsService');
  const client = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  await client.route(/skillychat|tawk\.to|googletagmanager/, (r) => r.abort());
  const cp = await client.newPage();
  const view = async (p, sel, name) => { const el = p.locator(sel).first(); await el.scrollIntoViewIfNeeded().catch(() => {}); await p.waitForTimeout(500); await shot(p, name, { full: false, scroll: false }); };

  // Homepage: split pathways, finder, trust bar, pillars, destinations, process
  await go(cp, '/'); await shot(cp, 'public-home-growth');
  await shot(cp, 'public-home-pathway-hero', { full: false, scroll: false });
  await cp.click('[data-tab$="-2"]'); await cp.waitForTimeout(300);
  await shot(cp, 'public-home-finder-travel-tab', { full: false, scroll: false });
  await cp.click('[data-tab$="-1"]');
  await cp.locator('.finder-panel select[name=destination]').first().selectOption('Malta');
  await cp.locator('.finder-panel select[name=study_level]').first().selectOption({ index: 2 });
  await cp.locator('.finder-panel select[name=start_timeline]').first().selectOption({ index: 3 });
  await shot(cp, 'process-finder-check-eligibility', { full: false, scroll: false });
  await cp.locator('.pillar').first().hover(); await view(cp, '.pillars', 'public-home-pillars-hover');

  // Multi-step assessment, started from the finder (answers carried over)
  await Promise.all([cp.waitForURL(/\/assessment/), cp.locator('.finder-panel button[type=submit]').first().click()]);
  await cp.waitForLoadState('networkidle');
  await view(cp, '.cms-form', 'process-assessment-step-1-prefilled');
  const form = cp.locator('form.is-multistep').first();
  await form.locator('label.choice:has-text("Study abroad")').click();
  await form.locator('[data-next]:visible').click(); await cp.waitForTimeout(300);
  await form.locator('[name=course]').fill('MSc Data Science');
  await form.locator('[name=qualification]').selectOption({ index: 3 });
  await form.locator('[name=funding]').selectOption({ index: 1 });
  await view(cp, '.cms-form', 'process-assessment-step-2');
  await form.locator('[data-next]:visible').click(); await cp.waitForTimeout(300);
  await form.locator('label.choice:has-text("Yes") input[name=passport]').check();
  await form.locator('input[name=previous_refusal][value=Yes]').check();
  await form.locator('[name=refusal_details]').fill('Czech Republic, 2025: proof of funds was not accepted.');
  await view(cp, '.cms-form', 'process-assessment-step-3-conditional');
  await form.locator('[data-next]:visible').click(); await cp.waitForTimeout(300);
  await form.locator('[name=full_name]').fill('Amaka Test'); await form.locator('[name=mobile]').fill('+234 801 000 0000');
  await form.locator('[name=email]').fill('amaka.test@example.com'); await form.locator('[name=consent]').check();
  await view(cp, '.cms-form', 'process-assessment-step-4-details');
  await form.locator('button[type=submit]').click();
  await cp.waitForSelector('.form-msg.ok', { timeout: 8000 }).catch(() => {});
  await view(cp, '.form-msg', 'process-assessment-submitted');

  await go(cp, '/plan-your-trip?travel_service=Family+trip+%2F+graduation+visit'); await shot(cp, 'public-plan-your-trip');
  await go(cp, '/visa-refusal-appeal'); await shot(cp, 'public-visa-refusal-appeal');

  // Booking: turn it on through the admin, then a client books
  await go(page, '/admin/settings/booking');
  const on = page.locator('input[name="booking.enabled"]');
  if ((await on.inputValue().catch(() => '1')) !== '1') await page.locator('label:has-text("Take consultation bookings")').first().click().catch(() => {});
  await shot(page, 'admin-settings-consultation-booking');
  await Promise.all([page.waitForNavigation(), page.locator('form button.btn-primary').first().click()]);
  await settings.setMany({ 'booking.enabled': true });
  await go(cp, '/book'); await shot(cp, 'public-book-consultation');
  await cp.locator('.day-pill').nth(1).click(); await cp.locator('.slot-panel:not([hidden]) .slot').nth(2).click();
  await cp.fill('#bk-name', 'Amaka Test'); await cp.fill('#bk-email', 'amaka.test@example.com'); await cp.fill('#bk-phone', '+234 801 000 0000');
  await cp.fill('#bk-notes', 'Master\'s in Malta, September intake.');
  await shot(cp, 'process-book-filled');
  await Promise.all([cp.waitForURL(/\/book\/manage\//), cp.click('button:has-text("Confirm my booking")')]);
  await cp.waitForLoadState('networkidle'); await shot(cp, 'process-book-confirmed');

  // Free downloads: an example guide (placeholder PDF, for screenshots only)
  const mediaService = require('../src/services/mediaService');
  const config = require('../src/config');
  let guide = await models.Resource.findOne({ where: { slug: 'example-visa-document-checklist' } });
  if (!guide) {
    const name = `example-checklist-${Date.now()}.pdf`;
    fs.mkdirSync(config.uploads.privateDir, { recursive: true });
    fs.writeFileSync(path.join(config.uploads.privateDir, name), '%PDF-1.4\n% placeholder for screenshots\n');
    const file = await models.Media.create({ filename: name, original_name: 'example-checklist.pdf', title: 'Example checklist', mime_type: 'application/pdf', extension: 'pdf', kind: 'document', size: 40, path: name, visibility: 'private' });
    const cz = await models.Destination.findOne({ where: { slug: 'czech-republic' } });
    guide = await models.Resource.create({ title: 'Example: student visa document checklist', slug: 'example-visa-document-checklist', summary: 'Placeholder guide for screenshots. Upload your own checklist before launch.', file_id: file.id, destination_id: cz ? cz.id : null, is_gated: true, button_label: 'Email me the checklist', status: 'published' });
  }
  void mediaService;
  await go(cp, '/resources'); await shot(cp, 'public-free-downloads');
  await go(cp, `/resources/${guide.slug}`);
  await cp.fill('.resource-form [name=name]', 'Amaka Test'); await cp.fill('.resource-form [name=email]', 'amaka.test@example.com'); await cp.fill('.resource-form [name=phone]', '+234 801 000 0000');
  await shot(cp, 'process-download-lead-form');
  await cp.click('.resource-form button[type=submit]');
  await cp.waitForSelector('.form-msg.ok', { timeout: 8000 }).catch(() => {});
  await view(cp, '.resource-form', 'process-download-link-sent');
  await go(cp, '/destinations/czech-republic'); await shot(cp, 'public-destination-guide-growth');
  await client.close();

  // Admin
  await go(page, '/admin/appointments'); await shot(page, 'admin-bookings');
  const appt = await models.Appointment.findOne({ order: [['id', 'DESC']] });
  if (appt) { await go(page, `/admin/appointments/${appt.id}`); await shot(page, 'admin-booking-detail'); }
  await go(page, '/admin/downloads'); await shot(page, 'admin-download-leads');
  await go(page, '/admin/r/resources'); await shot(page, 'admin-free-downloads');
  await go(page, `/admin/r/resources/${guide.id}/edit`); await shot(page, 'admin-free-download-edit');
  const form2 = await models.Form.findOne({ where: { slug: 'study-visa-assessment' } });
  if (form2) { await go(page, `/admin/forms/${form2.id}/edit`); await shot(page, 'admin-form-builder-steps'); }
  const home = await models.Page.findOne({ where: { is_homepage: true } });
  await go(page, `/admin/pages/${home.id}/builder`); await shot(page, 'admin-builder-pathway-hero', { full: false });
  await go(page, '/admin/settings/resources'); await shot(page, 'admin-settings-free-downloads');
}
