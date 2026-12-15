# PEAJEG Consults CMS: Admin guide

Sign in at **`/admin`**. What you see in the left menu depends on your role.

| Role | Typical access |
|---|---|
| Super Administrator | Everything, including users, roles, scripts and payment settings |
| Administrator | Everything except scripts and granting Super Administrator |
| Content Editor | Pages, blog, media, menus, services, destinations, testimonials, FAQs |
| Blog Author | Own blog posts (drafts; an editor publishes), media upload |
| Customer Support | Enquiries, notes, follow-ups, chat inbox |
| Finance Manager | Plans, subscriptions, payments, revenue reports |

Roles and their permissions can be adjusted under **Users & roles**.

## Editing pages (page builder)

1. **Pages** → click a page → **Builder**.
2. The left column lists the page's sections. Drag ⠿ to reorder. Use the icons to move up or down, hide (👁), duplicate, insert a new section after this one (+) or delete.
3. Click a section to edit it in the right panel. **Content** holds the text, images and buttons. **Style & layout** holds the background (colour, gradient or image), overlay, text colour, spacing, alignment, width, animation, CSS class/ID, and visibility on desktop, tablet and mobile.
4. **+ Add section** opens the section library: hero slider, text & image, services grid, cards, statistics, testimonials, FAQ, gallery, video, CTA, forms, pricing, team, timeline, maps, logos, blog posts and more.
5. **Save draft** stores your work without changing the live site. **Preview** shows the draft with a yellow banner.
6. **Update live page** publishes the draft. The arrow next to it lets you schedule publishing or unpublish.
7. **History** lists every published version. *Restore* loads an older version into the draft so you can review it, then publish it.
8. **Settings** (top bar) holds the slug, SEO title and description, OG image, canonical URL, noindex, template, password protection and the publish date.

Images are chosen from the **Media library**. Upload there or directly from the picker. Images are resized and compressed automatically. Always fill in the *alt text*.

## Blog

**Blog → New post**. Fill in the title, the content (the editor supports headings, lists, tables, quotes, images, video embeds and callouts), excerpt, featured image, category, tags, SEO fields and status (*Draft*, *Published* or *Scheduled* with a date). The six imported posts are drafts, because they were placeholders on the old site. Review and complete each one before publishing.

## Services, destinations, institutions, testimonials, FAQs, team

Each item in these lists has a status, a sort order and a featured flag. Builder sections such as "Services grid" and "Testimonials" pull from these lists automatically, so add an item once and it appears everywhere.

## Forms & enquiries (CRM)

* **Forms**: build forms with text, email, phone, select, radio, checkbox, date, number, file upload, consent and hidden fields. Each field can be required, have min/max values, and be shown only when another field has a given answer. Set the success message, the redirect and the staff recipients per form. Insert a form on any page with the *Form* section.
* **Enquiries**: every submission becomes an enquiry with a reference number. Filter by status, service, assignee, date or follow-up due, or search by name, email or phone.
* Open an enquiry to change its status, assign it, set the priority and follow-up date, add notes (internal note, call, email, WhatsApp or meeting), and optionally email the customer about a status change.
* **Export CSV** downloads the current filtered list.
* The statuses are New → Contacted → In Progress → Awaiting Documents → Awaiting Payment → Completed / Cancelled.

## Live chat

**Settings → Chat** chooses one of these modes:

* **Off**.
* **WhatsApp button**.
* **Tawk.to**: paste the property and widget IDs.
* **Native chat**: conversations appear in **Chat Inbox**. Replies reach the visitor within a few seconds, and you can optionally email them the reply.

The existing SkillyChat widget from the old site is kept as an integration under **Scripts**, where it can be disabled.

## Plans, subscriptions & payments (Paystack)

1. Ask a Super Administrator to put the Paystack keys in the hosting environment variables (never in the CMS). **Settings → Payments** then shows "configured".
2. **Plans**: set the name, price, currency, billing interval, trial days, features, whether it is shown on the pricing section, and optionally a Paystack plan code for automatic recurring billing.
3. Without a Paystack plan code, renewals are **manual**: the customer gets a reminder email with a payment link before expiry.
4. A payment is only marked *Success* after the server has verified it with Paystack. A customer reaching the "thank you" page is not enough on its own.
5. **Payments → Verify** re-checks a payment with Paystack.
6. **Refund** records a refund request. It is marked complete only when Paystack confirms it via webhook.
7. **Webhook log** shows every Paystack notification and whether its signature was valid.

## Appearance, menus and settings

* **Appearance**: logo, favicon, brand colours, fonts, header style (sticky, top bar, call-to-action button) and footer columns.
* **Menus**: drag items to reorder. Drag an item to the right, under another, to create a dropdown. Items can link to a page, a URL or an anchor, and can open in a new tab.
* **Settings**: company name, contact details, opening hours, WhatsApp number, social links, default SEO, Google verification, robots rules, chat, payments and email (SMTP status plus a *Send test email* button).
* **Email templates**: edit the subject and body of every automatic email. Use the `{{placeholders}}` listed on each template.

## Scripts & integrations (Super Administrator only)

Add Google Analytics, Meta Pixel, Search Console tags and similar code to the head, the start of the body or the end of the body, on all pages or selected ones. Every change is recorded in the audit log. Only paste code from trusted providers.

## Your account & security

* **Profile**: change your name, avatar and password, and enable **two-factor authentication**. Scan the QR code with Google Authenticator, Microsoft Authenticator or Authy, then enter the 6-digit code.
* Five wrong passwords lock the account for 15 minutes.
* **Audit log** (admins) records sign-ins, publishing, deletions, settings, script and payment actions.
