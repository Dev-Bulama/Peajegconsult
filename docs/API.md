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
| POST | `/newsletter/subscribe` | Blog email subscription (form or multipart; JSON reply with `status`: `pending`, `subscribed` or `already`) |
| GET | `/newsletter/confirm/:token` | Double opt-in confirmation link from the email |
| GET | `/newsletter/unsubscribe/:token` | Shows an "Unsubscribe?" button (opening the link alone changes nothing) |
| POST | `/newsletter/unsubscribe/:token` | Unsubscribes. Also accepts RFC 8058 one-click (`List-Unsubscribe=One-Click`) from mail providers; the token is the credential |
| GET | `/pay` | All active fees (503 page when payments are off or Paystack keys are missing) |
| GET/POST | `/pay/:slug` | Checkout for one fee. POST validates the payer, creates a pending payment and redirects (303) to Paystack |
| GET/POST | `/pay/r/:token` | Private payment link sent by staff (48-hex token; refused when paid, cancelled or expired) |
| GET | `/payments/callback?reference=` | Paystack returns the client here; the payment is verified server-side, then redirect to the receipt |
| GET | `/payments/receipt/:reference` | Receipt (`noindex`; the random reference is the credential) |
| GET/POST | `/book` | Consultation booking (302 to the external booking link, or 503, when off). POST redirects 303 to the payment page (fee) or the manage page |
| GET | `/book/manage/:token` | Booking details for the client (48-hex token) |
| POST | `/book/manage/:token/cancel` | Client cancels; the slot is freed |
| GET | `/book/manage/:token/calendar.ics` | iCalendar file |
| GET | `/resources`, `/resources/:slug` | Free downloads list and one guide |
| POST | `/resources/:slug` | Lead form for a gated guide (JSON `{ok, message, downloadUrl}` with `Accept: application/json`) |
| GET | `/resources/:slug/file` | Open (not gated) download; gated guides redirect to their page |
| GET | `/resources/download/:token` | Emailed download link (410 when expired) |
| GET | `/sitemap.xml`, `/robots.txt` | Generated from published content and SEO settings |
| GET | `/healthz` | `{"ok":true}` liveness check |

## Machine endpoints

| Method | Path | Purpose |
|---|---|---|
| POST | `/webhooks/paystack` | Paystack webhook. HMAC SHA-512 signature (`x-paystack-signature`) checked against the raw body; `charge.success` is re-verified with the Paystack API before anything is marked paid; `refund.processed` marks refunds; duplicates ignored; every call logged |
| GET | `/cron/run?token=CRON_TOKEN` | Runs scheduled jobs (re-check pending payments, email scheduled blog posts to subscribers once live, send queued newsletter batches, retry failed emails, housekeeping). Token compared in constant time |

## Admin (`/admin`)

| Area | Routes |
|---|---|
| Auth | `GET/POST /login`, `POST /login/2fa`, `GET/POST /forgot-password`, `GET/POST /reset-password/:token`, `POST /logout` |
| Dashboard | `GET /` [dashboard.view], `GET /analytics` [analytics.view] (`?format=csv`), `GET /search`, `GET /notifications`, `POST /notifications/read-all`, `POST /notifications/:id/retry` [email.manage], `GET /audit` [audit.view] |
| Pages | `GET/POST /pages`, `GET /pages/:id/builder`, `GET /pages/:id/preview`, `PUT /pages/:id/sections` (save draft JSON), `PUT /pages/:id/meta`, `POST /pages/:id/publish` [pages.publish], `/unpublish`, `/versions/:versionId/restore`, `/duplicate`, `/homepage`, `/delete` [pages.delete] |
| Media | `GET /media`, `GET /media/api` (picker JSON), `POST /media/upload`, `POST /media/:id`, `POST /media/:id/delete` [media.delete], `GET /media/:id/download` (private docs) |
| Blog | `/blog/posts` CRUD (authors only see/edit their own posts unless they hold blog.manage), `/blog/tags` |
| Generic content | `/r/:resource` CRUD + duplicate for `services`, `destinations`, `institutions`, `testimonials`, `faqs`, `team`, `blog-categories`, `email-templates`, `scripts`… each with its own permission |
| Forms | `/forms` CRUD [forms.manage], `/forms/:id/submissions` [enquiries.view] |
| CRM | `GET /enquiries` (filters: status, service, assigned, dates, follow-up, q), `GET /enquiries/export.csv` [enquiries.export], `GET/POST /enquiries/:id`, `POST /enquiries/:id/notes`, `POST /enquiries/:id/delete` [enquiries.delete], `/newsletter` |
| Blog subscribers | `GET /subscribers` (filters: status, q; `?format=csv`), `POST /subscribers` (add), `POST /subscribers/send-now`, `POST /subscribers/:id/unsubscribe`, `/resend`, `/delete` [newsletter.manage] |
| Payments | `GET /payments` (filters: q, status, from, to; `?format=csv`) [payments.view], `GET /payments/:id`, `POST /payments/:id/verify` [payments.view], `POST /payments/:id/refunded` [payments.manage], `GET/POST /payments/links`, `POST /payments/links/:id/resend`, `/cancel` [payments.request], fees at `/r/fees` [payments.manage] |
| Settings | `/settings/:tab` (general, contact, social, seo, newsletter, payments, email), `POST /settings/email/test`, `/appearance/:tab`, `/menus`, `/scripts` (chat widgets & other scripts; `?provider=tawk` pre-fills the form) [scripts.manage] |
| Users | `/users` CRUD [users.manage], `/roles` CRUD [roles.manage], `/profile`, `/profile/password`, `/profile/2fa/{start,confirm,disable}` |
