# Testing

## Automated tests (Jest + Supertest)

The suite runs against a **separate MySQL/MariaDB database** (`DB_NAME_TEST`,
default `peajeg_cms_test`). `tests/globalSetup.js` drops every table in that
database, runs all migrations and seeders, and the tests then exercise the real
Express app in-process. Paystack HTTP calls are mocked through the adapter's
injectable `http()` function, so no real network or money is involved.

```bash
mysql -u root -e "CREATE DATABASE IF NOT EXISTS peajeg_cms_test CHARACTER SET utf8mb4"
npm test            # = jest --runInBand
```

| File | Covers |
|---|---|
| `auth.test.js` | sign-in required, generic error on bad password, CSRF rejection, lockout after 5 failures, single-use reset tokens, no account enumeration, weak passwords refused, TOTP 2FA login step |
| `authorization.test.js` | Blog Author / Customer Support / Finance Manager / Administrator boundaries, scripts limited to Super Admin, only Super Admin grants Super Admin, editors cannot add Custom HTML sections, disabled users cannot sign in |
| `pages.test.js` | migrated pages render, create → sections → draft not public → publish, live version kept until republish + restore, scheduled publish, reorder/duplicate/delete sections, unknown section types rejected, menus |
| `media.test.js` | image upload + thumbnails, content/extension mismatch rejected, dangerous types rejected, authors cannot delete media |
| `blog.test.js` | imported drafts not public, publish with category & tags (blog, sitemap, category page), authors cannot publish, scheduled posts hidden |
| `forms.test.js` | contact form → submission, customer, enquiry, emails; field errors; option whitelist; conditional fields; cross-site blocked; honeypot; CRM status/assign/notes/CSV; form builder; newsletter |
| `payments.test.js` | pricing page, checkout creates PENDING records and the callback alone does not activate, server-side verification (idempotent), amount mismatch refused, invalid webhook signature refused, signed webhook re-verifies and ignores duplicates, free/trial plans, expiry job, gateway not configured |
| `chat.test.js` | visitor ↔ staff conversation, cookie isolation, endpoints disabled when chat mode is not native |
| `seo.test.js` | title/description/canonical/OG/JSON-LD, sitemap lists only published items, robots.txt, friendly 404 without stack traces, security headers, healthz |

Current result: **57 tests, all passing.**

## Visual / process screenshots

`node scripts/screenshots.js` (requires the app running on `BASE_URL`, default
`http://localhost:3000`, and an admin login in `ADMIN_EMAIL` / `ADMIN_PASSWORD`)
drives Chromium through every public page and every admin module, performs the
real processes (contact form, CRM update, page builder, plan checkout, 2FA,
live chat) and saves full-page images to `docs/screenshots/`. Playwright is not a project dependency; install it with `npm i -D playwright && npx playwright install chromium` on the machine that takes the screenshots.

## Manual acceptance checklist

Run these on staging after each deployment.

1. **Edit homepage hero without code** – Pages → Home → Builder → click the hero → change heading/image/button → *Save draft* → *Preview* (banner says draft) → confirm the live site is unchanged → *Update live page* → live site shows the change.
2. **Create a new page with sections** – Pages → New page → add Hero, Text & image, FAQ, Contact form → set SEO title/description → publish → add it to the header menu under Menus → page is reachable and in the sitemap.
3. **Write a blog post** – Blog → New post → featured image, category, tags, SEO → schedule for 5 minutes ahead → it is not visible → after the cron run it appears on /blog and in the sitemap.
4. **Contact form → CRM** – submit the contact form on the site → enquiry appears in CRM as *New* with a reference number → staff notification email logged → change status to *Contacted*, add a call note, set a follow-up → it appears on the dashboard "Follow-ups due".
5. **Change brand colours and logo** – Appearance → Brand/Colours → save → the public site updates without a deploy.
6. **Menu with dropdown** – Menus → drag an item under another → save → desktop dropdown and mobile accordion both work.
7. **Paystack subscription (test keys)** – create a plan → open its checkout → pay with a Paystack test card → callback verifies the transaction server-side → subscription becomes *Active*, payment *Success* → webhook log shows a valid signature. Close the Paystack tab before paying and confirm nothing is marked paid.
8. **Live chat** – enable native chat in Settings → Chat → start a chat as a visitor → reply from Chat Inbox → visitor sees the reply.
9. **Roles** – sign in as a Content Editor: cannot see Payments, Users or Scripts; Finance Manager: cannot edit pages; Customer Support: enquiries and chat only.
10. **Security** – 5 wrong passwords lock the account temporarily; enable 2FA in Profile and sign in with an authenticator code; Audit log records publish/settings/script changes; `/admin` pages send `X-Robots-Tag: noindex`; an error page never shows a stack trace when `NODE_ENV=production`.
