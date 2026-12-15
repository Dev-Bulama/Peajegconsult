# Development progress

## Status: feature-complete first release, ready for staging on Hostinger

### Done
- [x] Content audit of the live static site; all real content migrated (pages, 6 services, 4 testimonials, contact details, CAC RC 7380488 / SCUML, hours, social links, privacy policy, logo, chat integration)
- [x] Node.js / Express 5 / EJS / Sequelize + MySQL architecture, Hostinger-compatible `server.js`
- [x] Migrations + idempotent seeders (`npm run setup`), `npm run create-admin`
- [x] Visual page builder: 24 section types, drag & drop, hide/duplicate/delete, style & layout settings, responsive visibility, draft vs published, preview, version history & restore, scheduled publishing, password-protected pages
- [x] Global appearance (logo, colours, fonts, header, footer), menus with dropdowns, settings
- [x] Script & integrations manager (Super Admin only, audit-logged)
- [x] Blog with categories, tags, authors, SEO, scheduling, search, pagination, related posts
- [x] Services, destinations, institutions, testimonials, FAQs, team modules
- [x] Form builder (conditional fields, uploads, consent, honeypot) and CRM (statuses, assignment, notes, follow-ups, CSV export, notifications, private documents)
- [x] Plans, subscriptions & payments with Paystack: server-side verification, HMAC-signed idempotent webhooks, no card data stored, manual or Paystack-plan recurring billing described honestly
- [x] Chat: native polling chat with an admin inbox, Tawk.to, WhatsApp, and the existing SkillyChat widget kept as a script
- [x] Media library: MIME sniffing, thumbnails and compression (via sharp), private files
- [x] RBAC with 6 roles, lockout, password reset, optional TOTP 2FA, audit log
- [x] SEO: meta/OG/Twitter, canonical, JSON-LD (Organization, Service, BlogPosting, FAQPage, BreadcrumbList), sitemap.xml, robots.txt, breadcrumbs
- [x] Email via SMTP with editable templates, email log and retry
- [x] Internal privacy-friendly analytics (no fabricated numbers), dashboard, CSV reports
- [x] Security: helmet/CSP, CSRF, bcrypt, rate limits, sanitised rich text, safe error pages, no secrets in the database or UI
- [x] 57 automated tests passing; manual acceptance checklist in `docs/TESTING.md`
- [x] Docs: README, Hostinger deployment guide, admin guide, testing, routes, `.env.example`
- [x] 70 screenshots of every page and process in `docs/screenshots/`

### Needs the business owner
- [ ] Review and publish the 6 imported blog drafts (the old site's blog was placeholder text)
- [ ] Supply and publish the Terms & Conditions page (created as a draft; the old site had no terms text)
- [ ] Confirm the statistics on the homepage (200+ visas, 15+ countries, 98%, 5+ years), which were copied from the live site
- [ ] Add real photos (the old site used emoji/gradients), team members, institutions and FAQs
- [ ] Create Paystack live keys and plans; set the webhook URL `https://<domain>/webhooks/paystack` in the Paystack dashboard
- [ ] Create the SMTP mailbox in Hostinger and set the SMTP_* variables

### Recommended next steps
- Point a staging subdomain at the app, run the acceptance checklist, then switch the main domain
- Add the cron job in hPanel (see the deployment guide) for scheduled publishing and renewal reminders
- Optional: customer portal (self-service subscription management), WebSocket chat if the plan allows long-lived connections, multilingual content
