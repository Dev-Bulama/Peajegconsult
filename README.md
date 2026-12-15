# PEAJEG Consults — Website CMS & Business Platform

A custom content management system and business platform for **PEAJEG Consults Limited** (peajegconsults.com), built with Node.js, Express, MySQL and server-rendered EJS views. It replaces the old static HTML site. Staff can edit pages with a visual section builder and manage the blog, services, enquiries (CRM), forms, live chat, subscription plans and Paystack payments, users and roles, SEO, and site appearance without touching code.

All content from the previous website was migrated: the pages, the six services, the four testimonials, the contact form, the privacy policy, the blog titles and summaries, and the existing chat widget. **No business information was invented.** Details the old site never published (phone, address, social links, blog article bodies, terms and conditions, prices) are left empty or saved as drafts for an administrator to complete. See [Content migration notes](#content-migration-notes).

![Homepage](docs/screenshots/01-public-home.jpg)

---

## Features

| Area | What you get |
|---|---|
| **Visual page builder** | 24 section types (hero slider, page banner, text + image, text block, 2 and 3 columns, feature grid, services grid, stats/counters, testimonials, gallery, video, call to action, FAQ, pricing, blog posts, destinations, institutions, contact info, form, newsletter, team, logo strip, custom HTML, spacer). Drag to reorder, duplicate, hide or delete sections. Per-section style settings (background, colour, image overlay, spacing, width, alignment, heading size, fade-in) and visibility per device. Autosaving drafts, live preview on desktop, tablet and mobile, publish/unpublish, scheduled publishing, version history with restore, page duplication, private and password-protected pages. |
| **Appearance** | Logo, footer logo, favicon, brand colours, fonts, button style, sticky header, top bar, header button, footer text, trust badges, footer columns and newsletter box. Menus editor with drag-and-drop and one level of dropdowns. |
| **Blog** | Rich text with headings, tables, quotes, images, video embeds and callouts. Categories, tags, authors, featured image, gallery, SEO fields, scheduled publishing, featured posts, related posts, search, pagination, and category, tag and author archives. Blog Authors can only submit drafts. |
| **Content modules** | Services (each with its own page and enquiry form), destinations, partner institutions, testimonials, FAQ library, team members and email templates, all editable in the admin. |
| **Forms & CRM** | Form builder with 15 field types, conditional fields, validation, private file uploads and a consent field. Every submission becomes a CRM enquiry with a reference number (e.g. `PEA-261215-AB12CD`). Enquiries support statuses (New, Contacted, In Progress, Awaiting Documents, Awaiting Payment, Completed, Cancelled), assignment, priority, follow-up dates, notes and call/email logs, filters, search and CSV export. Email alerts go to staff and an acknowledgement goes to the customer. Newsletter subscribers are managed too. |
| **Live chat** | Choose one: the **built-in chat** (visitor widget plus an admin inbox that refreshes every few seconds and works on shared hosting without WebSockets), **Tawk.to**, or a **WhatsApp** button. Includes online hours, an offline message, suggested questions and email alerts. |
| **Subscriptions & Paystack** | Plans with weekly to annual or custom billing, one-time payments, free trials and free plans. Paystack Checkout. Payments are **only** marked successful after server-to-server verification, with the amount and currency checked. The webhook checks the HMAC-SHA512 signature and ignores duplicate events. Recurring billing works through Paystack plan codes when set; otherwise customers renew manually through an emailed link. Also: expiry handling with a grace period, renewal reminders, re-verify and refund requests from the admin, and a webhook log. **No card details ever touch this server.** |
| **Users & security** | Roles: Super Administrator, Administrator, Content Editor, Blog Author, Customer Support and Finance Manager, plus custom roles built from 37 permissions. Bcrypt passwords, lockout after 5 failed logins, password reset, optional two-factor authentication (TOTP: Google or Microsoft Authenticator, Authy), idle session timeout, CSRF tokens, same-origin checks on public forms, rate limits, Helmet security headers and a Content Security Policy, HTML sanitising, upload checks by file content (magic bytes), private document storage, audit log, and no stack traces shown publicly. Header and footer scripts can only be managed by Super Administrators. |
| **SEO** | Per-page meta title and description, canonical URL, robots directive and Open Graph image. Automatic `sitemap.xml` and `robots.txt`, breadcrumbs, and JSON-LD structured data (TravelAgency, BreadcrumbList, Service, BlogPosting, FAQPage, TouristDestination). Google Search Console verification. |
| **Notifications & email** | Editable email templates (15) with `{{placeholders}}`, sent over SMTP. Every email is logged with its delivery status and can be retried. In-app notifications for staff. |
| **Analytics** | The CMS's own privacy-friendly tracking (no cookies; bots and logged-in staff excluded): page views, visitors, popular pages, traffic sources, devices, enquiries, visitor-to-enquiry rate, subscriptions, payments and top blog posts. Includes a date filter and CSV export. Every figure is a real count. Google Analytics, Tag Manager or Meta Pixel can be added under Scripts. |
| **Media library** | Drag-and-drop uploads, automatic WebP thumbnail, medium and large versions (via sharp), alt text, search and filters. Used by every image field. |

## Tech stack

- **Node.js 18.18+** (tested on 22), **Express 5**, **EJS**.
- **MySQL 5.7+ / MariaDB 10.4+** through **Sequelize 6**. Versioned migrations and seeders use **Umzug**.
- **Tailwind CSS** compiled ahead of time (the compiled CSS is committed, so no build step is needed on the server). Alpine.js, SortableJS, TinyMCE 6 and Chart.js are served from `node_modules`, so there are no CDN dependencies for the admin.
- Supporting libraries: sharp (images), nodemailer (email), helmet, express-rate-limit, sanitize-html, bcryptjs, qrcode, and a built-in RFC 6238 TOTP implementation.
- **Jest + Supertest**: 57 automated tests.

## Quick start (local)

```bash
git clone <repo> && cd Peajegconsult
```

```bash
npm install
```

```bash
cp .env.example .env
```

Edit `.env`: set `NODE_ENV=development`, `APP_URL=http://localhost:3000`, your DB_* values, `SESSION_SECRET`, `MAIL_TRANSPORT=log` (this prints emails to the console instead of sending them), `SECURE_COOKIES=false` and `TRUST_PROXY=0`.

```bash
npm run setup
```

That creates the tables and imports the migrated content. Then create your first administrator:

```bash
node scripts/create-admin.js --email you@example.com --name "Your Name"
```

```bash
npm run dev
```

Open http://localhost:3000 for the website and http://localhost:3000/admin for the CMS.

## Scripts

| Command | Purpose |
|---|---|
| `npm start` | Start the server (`server.js`) |
| `npm run dev` | Start with auto-restart on file changes (`node --watch`) |
| `npm run setup` | Run migrations, then seeders (safe to re-run) |
| `npm run migrate` / `migrate:down` / `migrate:status` | Manage database migrations |
| `npm run seed` | Run pending seeders |
| `npm run create-admin -- --email … --name …` | Create or reset a Super Administrator |
| `npm run cron` | Run scheduled jobs once (expiries, reminders, email retries) |
| `npm run build:css` | Rebuild `public/css/site.css` and `public/css/admin.css` after changing views or styles |
| `npm test` | Run the automated test suite (uses `DB_NAME_TEST`) |

## Project structure

```
server.js                 entry point (Hostinger "entry file")
src/app.js                Express app: security headers, sessions, routes, error handling
src/config/               env config, database, roles & permissions (rbac.js)
src/db/                   schema snapshot, migrations/, seeders/ (migrated website content)
src/models/               Sequelize models + associations
src/sections/             page builder section registry + sanitiser
src/services/             business logic (pages, blog, forms/CRM, payments, chat, mail, analytics…)
src/controllers/          public + admin controllers
src/routes/               public, admin, webhooks, cron
src/views/                EJS templates (public/, sections/, admin/, partials/)
src/styles/               Tailwind sources
public/                   compiled CSS, JS, images
storage/uploads           public media (web-served)   — back this up
storage/private           private form documents       — back this up, never web-served
tests/                    Jest + Supertest tests
docs/                     deployment, testing, API docs and screenshots
```

## Documentation

- **[Deploying to Hostinger](docs/DEPLOYMENT_HOSTINGER.md)**: step-by-step hPanel guide, Paystack and SMTP setup, cron, backups, updates.
- **[Admin user guide](docs/ADMIN_GUIDE.md)**: how staff use the CMS day to day.
- **[Testing](docs/TESTING.md)**: running the tests, plus a manual acceptance checklist.
- **[Routes & endpoints](docs/API.md)**: public, admin, webhook and cron endpoints.
- **[Screenshots](docs/screenshots/)**: every public page, every admin screen and the main workflows.
- **[Development progress](DEVELOPMENT_PROGRESS.md)**: what is done and what is recommended next.

## Content migration notes

Imported from the live site:

- Pages: Home, About, Services, Testimonials, Contact and Privacy Policy, with the same text, statistics, headings, buttons and links (including the SCUML verification link and the zcal.co booking link).
- The six services with their full descriptions; the four testimonials (short and full versions); the 12 destination countries from the contact form; the contact form with its exact fields and options; the menus; the footer text and badges.
- The **SkillyChat** chatbot script from the old site, as an enabled integration under *Scripts & Integrations*. It can be switched off there, for example if you move to the built-in chat.

Not invented, so you need to fill these in:

- **Phone, WhatsApp, office address, social media links**: *Settings → Contact details / Social media*. They stay hidden until you fill them in.
- **Blog articles**: the old blog showed six titles and summaries but no articles. They are imported as **drafts**. Write each article, then publish it.
- **Terms & Conditions**: the old site had none. A draft page exists at `/terms` with an editor note. Replace the note with your approved terms, then publish.
- **Subscription plans and prices**: none existed. Create them under *Commerce → Plans*.
- **Partner institutions, team members, FAQs**: empty libraries, ready for real data.
- **Images**: the old site used only the logo. Upload photos in the Media Library and add them to the hero slides and sections.

## Security notes

- Secrets (DB password, session secret, SMTP password, Paystack keys) are read **only** from environment variables. They are never stored in the database or shown in the admin.
- Only Super Administrators can add header and footer scripts or Custom HTML sections; every change is audit-logged.
- Uploaded form documents are stored outside the web root (`storage/private`) and can only be downloaded by staff with CRM access.
- Change the password of any administrator account created from the command line after the first sign-in, and turn on two-factor authentication.
