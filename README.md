# PEAJEG Consults — Website CMS & Business Platform

A custom content management system and business platform for **PEAJEG Consults Limited** (peajegconsults.com), built with Node.js, Express, MySQL and server-rendered EJS views. It replaces the old static HTML site. Staff can edit pages with a visual section builder and manage the blog, services, enquiries (CRM), forms, blog email subscriptions, chat widgets and scripts, users and roles, SEO, and site appearance without touching code.

All content from the previous website was migrated: the pages, the six services, the four testimonials, the contact form, the privacy policy, the blog titles and summaries, and the existing chat widget. **No business information was invented.** Details the old site never published (phone, address, social links, blog article bodies, terms and conditions, prices) are left empty or saved as drafts for an administrator to complete. See [Content migration notes](#content-migration-notes).

![Homepage](docs/screenshots/01-public-home.jpg)

---

## Features

| Area | What you get |
|---|---|
| **Visual page builder** | 29 section types (split "pathway" hero with a tabbed study/travel finder and an animated background photo slideshow, verified trust bar, expanding service pillars, process timeline, free-download box, hero slider, page banner, text + image, text block, 2 and 3 columns, feature grid, services grid, stats/counters, testimonials, gallery, video, call to action, FAQ, blog posts, destinations, institutions, contact info, form, blog subscription box, team, logo strip, custom HTML, spacer). Drag to reorder, duplicate, hide or delete sections. Per-section style settings (background, colour, image overlay, spacing, width, alignment, heading size, fade-in) and visibility per device. Autosaving drafts, live preview on desktop, tablet and mobile, publish/unpublish, scheduled publishing, version history with restore, page duplication, private and password-protected pages. |
| **Appearance** | Logo, footer logo, favicon, brand colours, fonts, button style, sticky header, top bar, header button, footer text, trust badges, footer columns and newsletter box. Menus editor with drag-and-drop and one level of dropdowns. |
| **Blog** | Rich text with headings, tables, quotes, images, video embeds and callouts. Categories, tags, authors, featured image, gallery, SEO fields, scheduled publishing, featured posts, related posts, search, pagination, and category, tag and author archives. Blog Authors can only submit drafts. |
| **Content modules** | Services (each with its own page and enquiry form), destinations, partner institutions, testimonials, FAQ library, team members and email templates, all editable in the admin. |
| **Forms & CRM** | Form builder with 16 field types (including *Step*, which turns a form into a multi-step wizard with a progress bar; answers can be pre-filled from the URL), conditional fields, validation, private file uploads and a consent field. Every submission becomes a CRM enquiry with a reference number (e.g. `PEA-261215-AB12CD`). Enquiries support statuses (New, Contacted, In Progress, Awaiting Documents, Awaiting Payment, Completed, Cancelled), assignment, priority, follow-up dates, notes and call/email logs, filters, search and CSV export. Email alerts go to staff and an acknowledgement goes to the customer. |
| **Blog email subscriptions** | Visitors subscribe from the blog, the end of each article, the footer or any page section. Double opt-in (confirmation email) by default, with consent time and IP recorded. Publishing a post (or a scheduled post going live) emails it **once** to every confirmed subscriber, in batches that respect your mailbox's sending limit. Per-post "don't email" switch, one-click unsubscribe (including the Gmail/Outlook unsubscribe button), subscriber list with search, manual add and CSV export, and a send history per article. |
| **Chat widgets & scripts** | **Scripts & Chat Widgets** is where an admin pastes the code for a live-chat widget (Tawk.to, Tidio, Crisp, Zoho SalesIQ, LiveChat, Smartsupp, JivoChat …), Google Analytics, Tag Manager, Meta/TikTok pixels or verification tags, with placement (head / body start / body end), on/off switch and a warning if two chat widgets are on. Optional floating WhatsApp button under *Settings → Contact details*. |
| **Consultation booking** | `/book`: visitors pick a free 30-minute slot (business hours, time zone, lead time and modes set in Settings), get a confirmation email with a calendar file, a reminder before the session, and a link to cancel. Optional consultation fee: the slot is held while the client pays with Paystack and released automatically if unpaid. Each booking creates a CRM enquiry; staff see a day-by-day Bookings screen. Double booking is impossible (unique slot). When switched off, "Book" buttons use the external booking link. |
| **Free downloads (lead magnets)** | Upload PDFs (stored privately) as checklists or guides. Gated downloads ask for name, email and WhatsApp, create a CRM lead and email an expiring download link; optional blog subscription. Download Leads list with CSV. Destination pages list their guides. |
| **Country & visa guides** | Destination pages show a tagline, an "On this page" menu, a step-by-step visa timeline, costs, appeal information, related downloads, a free eligibility check and a booking button. |
| **Study & travel journeys** | Ready-made multi-step forms and pages: free study & visa assessment (`/assessment`), trip planner (`/plan-your-trip`, including parents visiting a student) and a visa refusal & appeal page (`/visa-refusal-appeal`) with a private refusal-letter upload. The floating WhatsApp button pre-fills a message naming the page the visitor is on. |
| **Online payments (Paystack)** | Clients pay consultation fees, visa assistance and other service fees by card, transfer or USSD. Admins create fixed or client-entered fees (with a minimum), optionally shown on the matching service page, and send private payment links from an enquiry. Every payment is verified server-side with Paystack (amount and currency must match) and through a signed webhook; then the enquiry moves from Awaiting Payment to In Progress, and the client gets an emailed and printable receipt. Payments list with filters, totals and CSV, refunds, automatic re-checks of unfinished payments. Card details never touch the server. |
| **Users & security** | Roles: Super Administrator, Administrator, Content Editor, Blog Author and Customer Support, plus custom roles built from 35 permissions. Bcrypt passwords, lockout after 5 failed logins, password reset, optional two-factor authentication (TOTP: Google or Microsoft Authenticator, Authy), idle session timeout, CSRF tokens, same-origin checks on public forms, rate limits, Helmet security headers and a Content Security Policy, HTML sanitising, upload checks by file content (magic bytes), private document storage, audit log, and no stack traces shown publicly. Scripts and chat widgets can only be managed by Super Administrators and Administrators (or any role you give that permission). |
| **SEO** | Per-page meta title and description, canonical URL, robots directive and Open Graph image. Automatic `sitemap.xml` and `robots.txt`, breadcrumbs, and JSON-LD structured data (TravelAgency, BreadcrumbList, Service, BlogPosting, FAQPage, TouristDestination). Google Search Console verification. |
| **Notifications & email** | Editable email templates (17, including payment receipts, payment links, booking confirmations and reminders, and download links) with `{{placeholders}}`, sent over SMTP. Every email is logged with its delivery status and can be retried. In-app notifications for staff. |
| **Analytics** | The CMS's own privacy-friendly tracking (no cookies; bots and logged-in staff excluded): page views, visitors, popular pages, traffic sources, devices, enquiries, visitor-to-enquiry rate, blog subscribers and article emails, and top blog posts. Includes a date filter and CSV export. Every figure is a real count. Google Analytics, Tag Manager or Meta Pixel can be added under Scripts. |
| **Media library** | Drag-and-drop uploads, automatic WebP thumbnail, medium and large versions (via sharp), alt text, search and filters. Used by every image field. |

## Tech stack

- **Node.js 22+**, **Express 5**, **EJS**.
- **MySQL 5.7+ / MariaDB 10.4+** through **Sequelize 6**. Versioned migrations and seeders use **Umzug**.
- **Tailwind CSS** compiled ahead of time (the compiled CSS is committed, so no build step is needed on the server). Alpine.js, SortableJS, TinyMCE 6 and Chart.js are served from `node_modules`, so there are no CDN dependencies for the admin.
- Supporting libraries: sharp (images), nodemailer (email), helmet, express-rate-limit, sanitize-html, bcryptjs, qrcode, and a built-in RFC 6238 TOTP implementation.
- **Jest + Supertest**: 54 automated tests.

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
src/services/             business logic (pages, blog, blog subscriptions, forms/CRM, mail, analytics…)
src/controllers/          public + admin controllers
src/routes/               public, admin, cron
src/views/                EJS templates (public/, sections/, admin/, partials/)
src/styles/               Tailwind sources
public/                   compiled CSS, JS, images
storage/uploads           public media (web-served)   — back this up
storage/private           private form documents       — back this up, never web-served
tests/                    Jest + Supertest tests
docs/                     deployment, testing, API docs and screenshots
```

## Documentation

- **[Deploying to Hostinger](docs/DEPLOYMENT_HOSTINGER.md)**: step-by-step hPanel guide, SMTP setup, cron, backups, updates.
- **[Admin user guide](docs/ADMIN_GUIDE.md)**: how staff use the CMS day to day.
- **[Testing](docs/TESTING.md)**: running the tests, plus a manual acceptance checklist.
- **[Routes & endpoints](docs/API.md)**: public, admin and cron endpoints.
- **[Screenshots](docs/screenshots/)**: every public page, every admin screen and the main workflows.
- **[Development progress](DEVELOPMENT_PROGRESS.md)**: what is done and what is recommended next.

## Content migration notes

Imported from the live site:

- Pages: Home, About, Services, Testimonials, Contact and Privacy Policy, with the same text, statistics, headings, buttons and links (including the SCUML verification link and the zcal.co booking link).
- The six services with their full descriptions; the four testimonials (short and full versions); the 12 destination countries from the contact form; the contact form with its exact fields and options; the menus; the footer text and badges.
- The **SkillyChat** chatbot script from the old site, as an enabled widget under *Scripts & Chat Widgets*. Switch it off there if you move to another chat provider.

Not invented, so you need to fill these in:

- **Phone, WhatsApp, office address, social media links**: *Settings → Contact details / Social media*. They stay hidden until you fill them in.
- **Blog articles**: the old blog showed six titles and summaries but no articles. They are imported as **drafts**. Write each article, then publish it.
- **Terms & Conditions**: the old site had none. A draft page exists at `/terms` with an editor note. Replace the note with your approved terms, then publish.
- **Partner institutions, team members, FAQs**: empty libraries, ready for real data.
- **Images**: the old site used only the logo. Seven free stock photos are seeded for the homepage slideshow (see [image credits](docs/IMAGE_CREDITS.md)); replace them with your own photos any time in the Media Library and page builder.

## Security notes

- Secrets (DB password, session secret, SMTP password) are read **only** from environment variables. They are never stored in the database or shown in the admin.
- Only Super Administrators and Administrators can add scripts or chat widgets, and only Super Administrators can use Custom HTML sections; every change is audit-logged.
- Payment processing is not part of this system, so no card or payment data is handled.
- Uploaded form documents are stored outside the web root (`storage/private`) and can only be downloaded by staff with CRM access.
- Change the password of any administrator account created from the command line after the first sign-in, and turn on two-factor authentication.
