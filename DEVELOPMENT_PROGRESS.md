# Development progress

## Status: feature-complete first release, ready for staging on Hostinger

### Done
- [x] Content audit of the live static site; all real content migrated (pages, 6 services, 4 testimonials, contact details, CAC RC 7380488 / SCUML, hours, social links, privacy policy, logo, chat integration)
- [x] Node.js / Express 5 / EJS / Sequelize + MySQL architecture, Hostinger-compatible `server.js`
- [x] Migrations + idempotent seeders (`npm run setup`), `npm run create-admin`
- [x] Visual page builder: 24 section types, drag & drop, hide/duplicate/delete, style & layout settings, responsive visibility, draft vs published, preview, version history & restore, scheduled publishing, password-protected pages
- [x] Global appearance (logo, colours, fonts, header, footer), menus with dropdowns, settings
- [x] Scripts & chat widgets manager: paste Tawk.to / Tidio / Crisp / other chat widget code, analytics and pixels (Super Admin + Administrator, audit-logged); optional WhatsApp button
- [x] Blog with categories, tags, authors, SEO, scheduling, search, pagination, related posts
- [x] Services, destinations, institutions, testimonials, FAQs, team modules
- [x] Form builder (conditional fields, uploads, consent, honeypot) and CRM (statuses, assignment, notes, follow-ups, CSV export, notifications, private documents)
- [x] Blog email subscriptions: double opt-in, new articles emailed once to confirmed subscribers (incl. scheduled posts), batched sending, one-click unsubscribe, subscriber admin with CSV export and send history
- [x] Existing SkillyChat widget kept as a script
- [x] Removed (per client clarification): paid plans / Paystack payments and the built-in chat inbox. Migration 002 drops their tables on existing databases
- [x] Media library: MIME sniffing, thumbnails and compression (via sharp), private files
- [x] RBAC with 5 roles, lockout, password reset, optional TOTP 2FA, audit log
- [x] SEO: meta/OG/Twitter, canonical, JSON-LD (Organization, Service, BlogPosting, FAQPage, BreadcrumbList), sitemap.xml, robots.txt, breadcrumbs
- [x] Email via SMTP with editable templates, email log and retry
- [x] Internal privacy-friendly analytics (no fabricated numbers), dashboard, CSV reports
- [x] Security: helmet/CSP, CSRF, bcrypt, rate limits, sanitised rich text, safe error pages, no secrets in the database or UI
- [x] 55 automated tests passing; manual acceptance checklist in `docs/TESTING.md`
- [x] Docs: README, Hostinger deployment guide, admin guide, testing, routes, `.env.example`
- [x] Screenshots of every page and process in `docs/screenshots/`

### Needs the business owner
- [ ] Review and publish the 6 imported blog drafts (the old site's blog was placeholder text)
- [ ] Supply and publish the Terms & Conditions page (created as a draft; the old site had no terms text)
- [ ] Confirm the statistics on the homepage (200+ visas, 15+ countries, 98%, 5+ years), which were copied from the live site
- [ ] Add real photos (the old site used gradients), team members, institutions and FAQs
- [ ] Choose a live-chat provider (or keep SkillyChat) and paste its widget code under Scripts & Chat Widgets
- [ ] Review the wording of the three blog subscription emails under Email templates
- [ ] Create the SMTP mailbox in Hostinger and set the SMTP_* variables
- [ ] Paystack: add the keys to the environment, set the webhook URL, create the fees (amounts are the owner's decision; none were invented), then switch payments on
- [ ] Booking: website booking is on (Mon–Fri 09:00–17:00 Lagos time, 30 minutes, free) with Zcal offered as an alternative; adjust hours, notice and an optional fee in Settings → Consultation booking
- [ ] Upload real PDF checklists under Free Downloads (none were invented) and delete the screenshot example if it was copied over
- [ ] Fill in destination taglines, visa timelines, costs and appeal information (left empty rather than invented)
- [ ] Review the copy of /visa-refusal-appeal, /assessment and /plan-your-trip, and the trust-bar figures
- [ ] Video testimonials and visa photos: only with the client's written consent; add a Google reviews link or widget
- [ ] Review the service page wording "your first consultation is free" (copied from the live site) if consultation fees will be charged

### Recommended next steps
- Point a staging subdomain at the app, run the acceptance checklist, then switch the main domain
- Add the cron job in hPanel (every 15 minutes, see the deployment guide) so scheduled articles are emailed and newsletter batches keep sending
- Optional: weekly digest instead of one email per article, subscriber category preferences, multilingual content

## Icons (Font Awesome)
- [x] All icons use Font Awesome 7 Free and country flags use flag-icons, both served locally from `/vendor` (no CDN).
- [x] No emoji anywhere in the admin, public site or page builder; editors pick icons by Font Awesome name with a live preview.
- [x] Seeder 006 converts content saved with emoji (sections, versions, services, settings, menus, forms, emails) on `npm run setup`.
- [x] `tests/icons.test.js` fails if an emoji appears on a public page or admin screen.

## Online payments (Paystack)
- [x] Fees (fixed or client-entered with a minimum, optionally linked to a service), public `/pay` pages and a *Pay online* box on service pages
- [x] Payment links from an enquiry or the Payment Links screen, emailed to the client; expiry, resend, cancel
- [x] Server-side verification (amount + currency must match), signed webhook (HMAC SHA-512) with re-verification and duplicate protection, scheduler re-checks unfinished payments
- [x] Paid → enquiry note, Awaiting Payment → In Progress, receipt email and printable receipt, staff email + in-app notification
- [x] Admin payments list (filters, totals, CSV), detail with webhook log, refunds, dashboard stat from real data
- [x] Permissions payments.view / payments.request / payments.manage; Customer Support can send links but not manage fees
- [x] 10 automated tests with a fake Paystack (70 total)

## Website growth features (from the Google AI blueprint)
- [x] Split pathway hero with a tabbed finder (Study & Visa assessment / Flights, Hotels & Tours quote) that pre-fills the next form
- [x] Verified trust bar (CAC RC 7380488, SCUML verification link, existing figures), expanding service pillars, 4-step process timeline, destination spotlight carousel
- [x] Multi-step forms (Step field, progress bar, per-step validation, URL pre-fill): study & visa assessment, trip planner, visa refusal case review
- [x] Pages /assessment, /plan-your-trip and /visa-refusal-appeal (copy built from the existing site's wording and a real testimonial)
- [x] Country & visa guides: tagline, timeline, costs, appeals, downloads, eligibility check and booking on destination pages
- [x] Consultation booking with time zones, holds for paid consultations, reminders, client cancel, calendar file and a Bookings screen
- [x] Free downloads (private PDFs, gated lead capture, expiring links, Download Leads with CSV)
- [x] Video and proof testimonials, Google reviews link, page-aware WhatsApp message, Study + Travel bundle on the homepage
- [x] Fixed double-escaped "&" in builder text fields
- [x] Website booking on by default, Zcal kept as an alternative on /book; footer and service pages link to /book
- [x] 14 automated tests (84 total); screenshots 89–116
- The blueprint suggested WordPress/Elementor/Amelia; the same features were built into this CMS instead.

## Homepage hero slideshow
- [x] Full-width photo slideshow behind the homepage hero: mixed or single animation (slow zoom, slide, cross-fade, fade and rise), speed and darkening settings, focus point for phones
- [x] Dots and pause button, pauses in background tabs, still for reduced-motion users
- [x] Editable in the page builder (add, reorder, remove up to 12 photos from the Media Library)
- [x] Seven free stock photos seeded into the Media Library (mix of African and other students and travellers); credits in docs/IMAGE_CREDITS.md
- [x] 3 automated tests (87 total)
