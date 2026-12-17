# Testing

## Automated tests (Jest + Supertest)

The suite runs against a **separate MySQL/MariaDB database** (`DB_NAME_TEST`,
default `peajeg_cms_test`). `tests/globalSetup.js` drops every table in that
database, runs all migrations and seeders, and the tests then exercise the real
Express app in-process. Email uses a JSON transport in tests, so nothing is
really sent.

```bash
mysql -u root -e "CREATE DATABASE IF NOT EXISTS peajeg_cms_test CHARACTER SET utf8mb4"
npm test            # = jest --runInBand
```

| File | Covers |
|---|---|
| `auth.test.js` | sign-in required, generic error on bad password, CSRF rejection, lockout after 5 failures, single-use reset tokens, no account enumeration, weak passwords refused, TOTP 2FA login step |
| `authorization.test.js` | Blog Author / Customer Support / Content Editor / Administrator boundaries, Administrator adds a chat widget that appears on the site (audit-logged), removed subscription-plan/chat screens return 404, only Super Admin grants Super Admin, editors cannot add Custom HTML sections, disabled users cannot sign in |
| `pages.test.js` | migrated pages render, create → sections → draft not public → publish, live version kept until republish + restore, scheduled publish, reorder/duplicate/delete sections, unknown section types rejected, menus |
| `media.test.js` | image upload + thumbnails, content/extension mismatch rejected, dangerous types rejected, authors cannot delete media |
| `blog.test.js` | imported drafts not public, publish with category & tags (blog, sitemap, category page), authors cannot publish, scheduled posts hidden |
| `forms.test.js` | contact form → submission, customer, enquiry, emails; field errors; option whitelist; conditional fields; cross-site blocked; honeypot; CRM status/assign/notes/CSV; form builder |
| `newsletter.test.js` | double opt-in (confirm email → confirmed), browser multipart form, invalid/bot/cross-site refused, no duplicates, publishing emails confirmed subscribers once (not pending ones, not again on edit), List-Unsubscribe headers, per-post opt-out, drafts never emailed, scheduled posts emailed by the scheduler, GET-safe unsubscribe + one-click + queued emails cancelled, double opt-in off, admin list/add/CSV/unsubscribe, author has no access |
| `icons.test.js` | icon helper (Font Awesome names, old emoji mapped, unsafe input rejected), flags from country codes, stored-content conversion, no emoji on any public page, admin screen or the page builder, icon/flag assets served locally |
| `payments.test.js` | payments off → 503; fixed fee amount set by the server (sent to Paystack in kobo); custom minimum and email checks; callback verifies with Paystack and marks paid once with one receipt email; amount mismatch → failed; webhook bad signature 401, payload alone never marks paid, re-verified event marks paid, duplicates ignored; payment link from an enquiry (emailed, enquiry → Awaiting Payment → In Progress on payment, cannot be paid twice); expired/cancelled links refused, unknown tokens 404; Customer Support sees payments and sends links but cannot manage fees or settings; admin list, detail, fees, settings and CSV |
| `growth.test.js` | booking slots in the business time zone; free booking → confirmed, CRM enquiry, slot taken, second booking refused, manage page, calendar file, client cancel frees the slot; validation and unknown tokens; paid booking holds the slot, confirmed on payment, unpaid hold released by the scheduler (payment link cancelled); website booking offers the Zcal link as an alternative and site links go to /book; booking off → external link; gated download creates one lead per person, emailed token link, file served `noindex`, expired link 410; open downloads; homepage pathway hero, finder, trust bar, pillars, process (no double-escaped text); 4-step assessment form renders and submits; trip planner and refusal page; WhatsApp page message; Bookings/Downloads permissions; private upload needs CSRF |
| `seo.test.js` | title/description/canonical/OG/JSON-LD, sitemap lists only published items, robots.txt, friendly 404 without stack traces, security headers, healthz |

Current result: **84 tests, all passing.** The payment tests replace the Paystack HTTP call with a fake, so no keys or network are needed.

## Visual / process screenshots

Payment screens: start the app with `PAYSTACK_SECRET_KEY=sk_test_local_mock PAYSTACK_BASE_URL=http://127.0.0.1:3999` (a local stand-in started by the script; no real Paystack account is used) and run `ONLY=payments node scripts/screenshots.js` to capture only them.

Growth features (homepage pathways, finder, multi-step assessment, trip planner, refusal page, booking, free downloads and their admin screens): `ONLY=growth node scripts/screenshots.js` (screenshots 89–116). It creates an example placeholder download, clearly labelled, for the images.

`node scripts/screenshots.js` (requires the app running on `BASE_URL`, default
`http://localhost:3000`, and an admin login in `ADMIN_EMAIL` / `ADMIN_PASSWORD`)
drives Chromium through every public page and every admin module, performs the
real processes (contact form, CRM update, page builder, blog subscription with
the confirmation and new-article emails, unsubscribe, adding a chat widget, 2FA, and online payments: fees, checkout, receipt, receipt email, payment link from an enquiry, admin payments) and saves full-page images to `docs/screenshots/`. Playwright is not a project dependency; install it with `npm i -D playwright && npx playwright install chromium` on the machine that takes the screenshots.

## Manual acceptance checklist

Run these on staging after each deployment.

1. **Edit homepage hero without code** – Pages → Home → Builder → click the hero → change heading/image/button → *Save draft* → *Preview* (banner says draft) → confirm the live site is unchanged → *Update live page* → live site shows the change.
2. **Create a new page with sections** – Pages → New page → add Hero, Text & image, FAQ, Contact form → set SEO title/description → publish → add it to the header menu under Menus → page is reachable and in the sitemap.
3. **Write a blog post** – Blog → New post → featured image, category, tags, SEO → schedule for 5 minutes ahead → it is not visible → after the cron run it appears on /blog and in the sitemap.
4. **Contact form → CRM** – submit the contact form on the site → enquiry appears in CRM as *New* with a reference number → staff notification email logged → change status to *Contacted*, add a call note, set a follow-up → it appears on the dashboard "Follow-ups due".
5. **Change brand colours and logo** – Appearance → Brand/Colours → save → the public site updates without a deploy.
6. **Menu with dropdown** – Menus → drag an item under another → save → desktop dropdown and mobile accordion both work.
7. **Blog subscription** – subscribe on /blog with a real address → confirmation email arrives → click it → you appear as *subscribed* under Blog Subscribers → publish an article with *Email this article* ticked → the article email arrives within a few minutes → click *Unsubscribe* in it → confirm → you are *unsubscribed* and the next article is not sent to you.
8. **Chat widget** – Scripts & Chat Widgets → *+ Tawk.to* (or your provider) → paste the widget code → save → the chat bubble shows on the public site; *Turn off* hides it again.
9. **Roles** – sign in as a Content Editor: cannot see Users or Scripts; Blog Author: own posts only, no subscribers; Customer Support: enquiries and subscribers only.
10. **Security** – 5 wrong passwords lock the account temporarily; enable 2FA in Profile and sign in with an authenticator code; Audit log records publish/settings/script changes; `/admin` pages send `X-Robots-Tag: noindex`; an error page never shows a stack trace when `NODE_ENV=production`.
