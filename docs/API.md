# Routes & API reference

All admin routes live under `/admin`, require a signed-in staff session, and are
protected by CSRF (form field `_csrf` or header `X-CSRF-Token`). Every admin
route except login/password-reset is gated by a permission (`can('…')`); the
permission is shown in brackets. Public POST endpoints are rate limited and
require a same-origin `Origin`/`Referer`.

## Public website

| Method | Path | Purpose |
|---|---|---|
| GET | `/` | Homepage (the page flagged as homepage) |
| GET | `/:slug` | Any published CMS page (404 if draft / unpublished / scheduled in the future) |
| POST | `/page-unlock/:slug` | Password-protected page unlock |
| GET | `/services`, `/services/:slug` | Services list (fallback if no CMS page) and detail |
| GET | `/destinations`, `/destinations/:slug` | Destinations |
| GET | `/institutions`, `/institutions/:slug` | Institutions |
| GET | `/blog`, `/blog/:slug` | Blog index (search `?q=`, pagination `?page=`) and post |
| GET | `/blog/category/:c`, `/blog/tag/:t`, `/blog/author/:a` | Filtered blog lists |
| POST | `/forms/:slug/submit` | Submit any form-builder form (multipart for uploads). Returns JSON when `Accept: application/json` |
| POST | `/newsletter/subscribe` | Newsletter sign-up |
| GET | `/newsletter/unsubscribe/:token` | One-click unsubscribe |
| GET/POST | `/plans/:slug/checkout` | Plan checkout → initialises a Paystack transaction and redirects to Paystack |
| GET | `/payments/callback?reference=` | Paystack redirect target. **Verifies the transaction server-side** before showing success |
| GET | `/subscriptions/:ref/pay` | Pay the next period of a manual-renewal subscription |
| POST | `/chat/start`, `/chat/send`; GET `/chat/poll?after=` | Native live chat (polling) |
| GET | `/sitemap.xml`, `/robots.txt` | Generated from published content and SEO settings |
| GET | `/healthz` | `{"ok":true}` liveness check |

## Machine endpoints

| Method | Path | Purpose |
|---|---|---|
| POST | `/webhooks/paystack` | Paystack webhook. Raw body, `x-paystack-signature` HMAC-SHA512 validated with `PAYSTACK_SECRET_KEY`; events are stored and processed idempotently (`charge.success`, `subscription.*`, `invoice.*`, `refund.*`) |
| GET | `/cron/run?token=CRON_TOKEN` | Runs scheduled jobs (publish scheduled pages/posts, expire subscriptions, renewal reminders, email retries). Token compared in constant time |

## Admin (`/admin`)

| Area | Routes |
|---|---|
| Auth | `GET/POST /login`, `POST /login/2fa`, `GET/POST /forgot-password`, `GET/POST /reset-password/:token`, `POST /logout` |
| Dashboard | `GET /` [dashboard.view], `GET /analytics` [analytics.view] (`?format=csv`), `GET /search`, `GET /notifications`, `POST /notifications/read-all`, `POST /notifications/:id/retry` [email.manage], `GET /audit` [audit.view] |
| Pages | `GET/POST /pages`, `GET /pages/:id/builder`, `GET /pages/:id/preview`, `PUT /pages/:id/sections` (save draft JSON), `PUT /pages/:id/meta`, `POST /pages/:id/publish` [pages.publish], `/unpublish`, `/versions/:versionId/restore`, `/duplicate`, `/homepage`, `/delete` [pages.delete] |
| Media | `GET /media`, `GET /media/api` (picker JSON), `POST /media/upload`, `POST /media/:id`, `POST /media/:id/delete` [media.delete], `GET /media/:id/download` (private docs) |
| Blog | `/blog/posts` CRUD (authors only see/edit their own posts unless they hold blog.manage), `/blog/tags` |
| Generic content | `/r/:resource` CRUD + duplicate for `services`, `destinations`, `institutions`, `testimonials`, `faqs`, `team`, `blog-categories`, `plans`, `email-templates`, `scripts`… each with its own permission |
| Forms | `/forms` CRUD [forms.manage], `/forms/:id/submissions` [enquiries.view] |
| CRM | `GET /enquiries` (filters: status, service, assigned, dates, follow-up, q), `GET /enquiries/export.csv` [enquiries.export], `GET/POST /enquiries/:id`, `POST /enquiries/:id/notes`, `POST /enquiries/:id/delete` [enquiries.delete], `/newsletter` |
| Chat | `GET /chat`, `GET /chat/:id`, `GET /chat/:id/messages?after=`, `POST /chat/:id/reply`, `POST /chat/:id` (status), `GET /chat/unread` |
| Commerce | `/subscriptions`, `/subscriptions/:id/cancel`, `/payments` (`?format=csv`), `/payments/:id/verify` (re-query Paystack), `/payments/:id/refund` [payments.settings], `/payments/webhooks` |
| Settings | `/settings/:tab` (general, contact, social, seo, chat, payments, email), `POST /settings/email/test`, `/appearance/:tab`, `/menus`, `/scripts` [scripts.manage] |
| Users | `/users` CRUD [users.manage], `/roles` CRUD [roles.manage], `/profile`, `/profile/password`, `/profile/2fa/{start,confirm,disable}` |
