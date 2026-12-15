#!/usr/bin/env node
'use strict';
/**
 * Captures screenshots of every public page, every admin screen and the main workflows.
 * Development helper — needs Playwright (`npm i -D playwright` + a Chromium) and a running local server
 * with seeded data. Usage:
 *   BASE_URL=http://localhost:3000 ADMIN_EMAIL=… ADMIN_PASSWORD=… node scripts/screenshots.js
 * Output: docs/screenshots/*.jpg
 */
const path = require('path');
const fs = require('fs');
const { chromium, devices } = require('playwright');

const BASE = process.env.BASE_URL || 'http://localhost:3000';
const OUT = path.join(__dirname, '..', 'docs', 'screenshots');
const EMAIL = process.env.ADMIN_EMAIL; const PASSWORD = process.env.ADMIN_PASSWORD;
fs.mkdirSync(OUT, { recursive: true });

let n = 0;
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
  console.log('📸', path.basename(file));
}
async function go(page, url) { await page.goto(BASE + url, { waitUntil: 'networkidle' }).catch(() => page.waitForLoadState('domcontentloaded')); }

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  // Third-party widgets are blocked so screenshots are deterministic.
  await ctx.route(/skillychat|tawk\.to|googletagmanager/, (r) => r.abort());
  const page = await ctx.newPage();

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
  await page.screenshot({ path: path.join(OUT, `${String(++n).padStart(2, '0')}-process-contact-form-filled.jpg`), type: 'jpeg', quality: 78 }); console.log('📸 contact filled');
  await f.locator('[name=consent]').check();
  await f.locator('button[type=submit]').click();
  await page.waitForSelector('.form-msg.ok', { timeout: 8000 }).catch(() => {});
  await page.evaluate(() => { const m = document.querySelector('.form-msg.ok'); if (m) window.scrollBy(0, m.getBoundingClientRect().top - 220); });
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(OUT, `${String(++n).padStart(2, '0')}-process-contact-form-success.jpg`), type: 'jpeg', quality: 78 }); console.log('📸 contact success');
  await go(page, '/contact');
  await page.locator('form button[type=submit]').first().click(); // empty submit → validation
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(OUT, `${String(++n).padStart(2, '0')}-process-contact-form-validation.jpg`), type: 'jpeg', quality: 78 }); console.log('📸 validation');

  /* ---------- Admin ---------- */
  await go(page, '/admin/login'); await shot(page, 'admin-login', { full: false });
  if (!EMAIL || !PASSWORD) { console.log('Set ADMIN_EMAIL / ADMIN_PASSWORD to capture the admin.'); await browser.close(); return; }
  await page.fill('[name=email]', EMAIL); await page.fill('[name=password]', PASSWORD);
  await Promise.all([page.waitForNavigation(), page.click('button:has-text("Sign in")')]);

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
    ['/admin/forms/1/submissions', 'admin-form-submissions'], ['/admin/newsletter', 'admin-newsletter'],
    ['/admin/appearance', 'admin-appearance-brand'], ['/admin/appearance/colours', 'admin-appearance-colours'], ['/admin/appearance/footer', 'admin-appearance-footer'],
    ['/admin/menus', 'admin-menus'], ['/admin/settings', 'admin-settings-general'], ['/admin/settings/contact', 'admin-settings-contact'],
    ['/admin/settings/seo', 'admin-settings-seo'], ['/admin/settings/payments', 'admin-settings-payments'], ['/admin/settings/email', 'admin-settings-email'],
    ['/admin/scripts', 'admin-scripts'], ['/admin/r/email-templates', 'admin-email-templates'], ['/admin/r/email-templates/1/edit', 'admin-email-template-edit'],
    ['/admin/r/plans', 'admin-plans'], ['/admin/subscriptions', 'admin-subscriptions'], ['/admin/payments', 'admin-payments'],
    ['/admin/users', 'admin-users-roles'], ['/admin/roles/3/edit', 'admin-role-permissions'], ['/admin/users/new', 'admin-user-new'],
    ['/admin/notifications', 'admin-notifications'], ['/admin/notifications?tab=email', 'admin-email-log'], ['/admin/analytics', 'admin-analytics'],
    ['/admin/audit', 'admin-audit-log'], ['/admin/search?q=amaka', 'admin-global-search'],
  ];
  for (const [url, name] of rest) { await go(page, url); await shot(page, name); }

  /* ---------- Process: create a subscription plan → pricing → checkout ---------- */
  await go(page, '/admin/r/plans/new');
  await page.fill('[name=name]', 'Example Plan (demo data)');
  await page.fill('[name=price]', '15000');
  await page.locator('[name=description]').fill('Demo plan created for screenshots only — replace with real plans before launch.').catch(() => {});
  await shot(page, 'process-plan-create');
  await Promise.all([page.waitForNavigation(), page.locator('form button.btn-primary').first().click()]);
  const slug = await page.evaluate(() => { const a = [...document.querySelectorAll('a[href^="/plans/"]')][0]; return a ? a.getAttribute('href') : null; });
  await go(page, slug || '/plans/example-plan-demo-data/checkout'); await shot(page, 'process-plan-checkout');

  /* ---------- Process: 2FA setup ---------- */
  await go(page, '/admin/profile'); await shot(page, 'admin-profile');
  await Promise.all([page.waitForNavigation(), page.click('form[action="/admin/profile/2fa/start"] button')]);
  await shot(page, 'process-2fa-setup-qr');

  /* ---------- Process: native chat ---------- */
  await go(page, '/admin/settings/chat');
  await page.selectOption('select[name="chat.mode"]', 'native');
  await shot(page, 'process-chat-enable');
  await Promise.all([page.waitForNavigation(), page.locator('form button.btn-primary').last().click()]);
  const visitor = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  await visitor.route(/skillychat|tawk\.to/, (r) => r.abort());
  const vp = await visitor.newPage();
  await go(vp, '/');
  await vp.click('.chat-launcher').catch(() => {});
  await vp.waitForTimeout(500);
  await vp.fill('.chat-intro [name=name]', 'Tunde Visitor').catch(() => {});
  await vp.fill('.chat-intro [name=email]', 'tunde@example.com').catch(() => {});
  await vp.fill('.chat-intro [name=message]', 'Hi! Can you help me with a Malta tourist visa?').catch(() => {});
  await vp.screenshot({ path: path.join(OUT, `${String(++n).padStart(2, '0')}-process-chat-visitor-start.jpg`), type: 'jpeg', quality: 78 }); console.log('📸 chat start');
  await vp.click('.chat-intro button[type=submit]').catch(() => {});
  await vp.waitForTimeout(1500);
  await go(page, '/admin/chat');
  await page.click('ul a[href^="/admin/chat/"]').catch(() => {});
  await page.waitForTimeout(1500);
  await page.fill('textarea[x-model=body]', 'Hello Tunde! Yes — we handle Malta visas. Could you share your travel dates?').catch(() => {});
  await page.click('button:has-text("Send")').catch(() => {});
  await page.waitForTimeout(1500); await shot(page, 'process-chat-admin-inbox', { scroll: false });
  await vp.waitForTimeout(6500);
  await vp.screenshot({ path: path.join(OUT, `${String(++n).padStart(2, '0')}-process-chat-visitor-receives-reply.jpg`), type: 'jpeg', quality: 78 }); console.log('📸 chat reply');
  await go(page, '/admin/settings/chat'); await page.selectOption('select[name="chat.mode"]', 'none');
  await Promise.all([page.waitForNavigation(), page.locator('form button.btn-primary').last().click()]);
  await visitor.close();
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
