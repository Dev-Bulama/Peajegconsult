# PEAJEG Consults CMS: Admin guide

Sign in at **`/admin`**. What you see in the left menu depends on your role.

| Role | Typical access |
|---|---|
| Super Administrator | Everything, including users, roles and Custom HTML sections |
| Administrator | Everything except editing roles, Custom HTML sections and granting Super Administrator. Can add chat widgets and scripts |
| Content Editor | Pages, blog, blog subscribers, media, menus, services, destinations, testimonials, FAQs |
| Blog Author | Own blog posts (drafts; an editor publishes), media upload |
| Customer Support | Enquiries, notes, follow-ups, blog subscribers |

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

### Icons and flags
Icons come from Font Awesome (free set). Wherever you see an **Icon** field, type an icon name such as `graduation-cap`, `passport`, `plane-departure` or `shield-halved`. A preview appears beside the field, and suggestions drop down as you type. Browse every free icon at fontawesome.com/search (choose "Free"). Buttons, hero labels, badges and side panels have an optional icon field too.

Destination flags are shown automatically from the two-letter **ISO country code** (for example `CA` for Canada).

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

## Consultation booking

* **Settings → Consultation booking**: switch on *Take consultation bookings on the website*, set the days and hours, time zone, slot length, how much notice you need, how far ahead people can book, the meeting options (phone, WhatsApp, video), the reminder time and who gets the staff email.
* **Fee**: leave *Free (no fee)* or choose a fixed fee from Payments → Fees. With a fee, the slot is held (default 60 minutes) while the client pays; unpaid holds are released automatically and the client is told.
* **Bookings** (CRM menu) lists bookings day by day (Upcoming, Past, Cancelled). Open one to mark it completed or no-show, or cancel it with a reason (the client is emailed). Each booking is also an enquiry with a meeting note.
* Website booking is **on** by default. Your Zcal link (Settings → Contact details → External booking link) is offered on the booking page as *Other ways to book*; switch that off or change its text in Settings → Consultation booking.
* If you switch website booking off, every "Book a consultation" button goes straight to the Zcal link instead.

## Free downloads (checklists and guides)

* **Content → Free Downloads → Add**: upload the PDF (stored privately, never public), add a title, summary, cover image and optionally a destination. *Ask for name & email first* makes it a lead magnet; switch it off for an open download.
* Visitors who ask for a gated guide get an emailed link that expires after the days set in **Settings → Free downloads**. A CRM enquiry is created once per person per guide.
* **CRM → Download Leads** shows who downloaded what, with CSV export.
* Put a guide on any page with the *Free download box* section; destination pages list their guides automatically.

## Homepage, assessment, trip planner and refusal page

* The homepage starts with the *Split pathway hero*: two big choices (Study & Visa / Flights, Hotels & Tours) and a tabbed finder. The finder sends visitors to `/assessment` or `/plan-your-trip` with their answers filled in.
* **Hero photo slideshow**: open **Pages → Home**, click *Split pathway hero + finder*, then use *Background slideshow photos*. Add a photo from the Media Library, write what it shows (for screen readers), and pick which part stays in view on phones. Use the arrows to change the order and use the cross to remove a photo (up to 12). *Slideshow animation* is *Mixed* (each photo uses a different effect: slow zoom, slide, cross-fade, fade and rise) or one effect for all; *Seconds per image* sets the speed and *Darkening* keeps the text readable. Use wide landscape photos (at least 1920 px). Remove every photo to go back to the two still background images. Visitors can pick a photo with the dots or pause the slideshow; it stays still for people who turn off motion in their device settings. Click **Update live page** to publish.
* The *Verified trust bar* shows the CAC and SCUML badges and your figures. Only show numbers you can stand behind.
* `/assessment`, `/plan-your-trip` and `/visa-refusal-appeal` are normal pages with multi-step forms. Edit the steps in **Forms**: a *Step* field starts a new step (its label is the step title, its placeholder the intro text).
* Destination guides: under **Destinations**, fill in the tagline, *Visa timeline* steps, *Costs* and *Appeals & refusals* to turn a destination page into a full guide.
* Testimonials can have a YouTube/Vimeo video (vertical Shorts work) or a proof photo; choose the *Video & proof* style on the Testimonials section. Add your Google reviews link under **Settings → Social** to show a "Read our Google reviews" button. A live Google reviews widget can be pasted under **Scripts**.
* **Settings → Contact details → WhatsApp page message**: `{page}` is replaced with what the visitor is looking at (e.g. "Study Abroad").

## Online payments (Paystack)

Clients can pay consultation fees, visa assistance fees and other service charges by card, bank transfer, USSD or bank app through Paystack. The money goes straight to your Paystack account; the CMS never sees card details.

**Set up (once)**
1. Your developer or host adds `PAYSTACK_SECRET_KEY` and `PAYSTACK_PUBLIC_KEY` to the app's environment variables (see the deployment guide). Keys are never typed into the admin.
2. In the Paystack dashboard (*Settings → API Keys & Webhooks*), set the **Webhook URL** shown under **Admin → Settings → Online payments**.
3. **Admin → Fees**: add what clients can pay for. For each fee choose:
   * **Fixed amount**: the client pays exactly this, for example a consultation fee.
   * **Customer enters the amount**: for instalments or quoted amounts, with a minimum. Clients add a note (for example their enquiry reference).
   * Optionally link the fee to a service, so a *Pay online* box appears on that service page.
4. **Admin → Settings → Online payments**: switch payments on, set the page title and introduction, optional payment terms (clients must tick them), who receives payment alerts, and how long payment links stay valid.

The public page is **/pay**. Each fee also has its own page, `/pay/<fee-slug>`, which you can link from menus, buttons or WhatsApp.

**Payment links for a client**
* Open an enquiry and click **Request payment** (or use **Payments → Payment Links**). Choose a fee or type an amount and a description. The client is emailed a private link with your amount filled in.
* While a link is unpaid, the enquiry moves to *Awaiting Payment*. When the client pays, the link is marked paid, a note is added to the enquiry and it moves to *In Progress*.
* Links expire after the number of days in settings. You can resend (this renews an expired link) or cancel an open link.

**Checking payments**
* **Payments** lists every attempt with status *Paid, Pending, Failed, Abandoned* or *Refunded*, with search, date and status filters, totals and CSV export. Open one to see the payer, the Paystack channel and transaction id, and the webhook history.
* A payment is only marked paid after the CMS checks it directly with Paystack and the amount and currency match. A mismatch is marked *Failed* and staff are alerted.
* If a client closed the page before returning, the payment is checked again automatically every few minutes, or click **Check with Paystack**.
* Refunds are made in the Paystack dashboard. Paystack tells the CMS, or you can click **Mark as refunded** and add a note.
* The client gets an emailed receipt and a printable receipt page. Staff get an email and an in-app notification.

**Who can do what**: Administrators manage fees and payment settings. Customer Support can see payments and send payment links, but cannot change fees. Content Editors and Blog Authors cannot see payments.

## Blog email subscriptions

Visitors can subscribe to get new blog articles by email. The subscribe box appears on the blog page, under every article and in the footer. You can also place a *Blog subscription box* section on any page with the page builder.

1. **Sign-up**: the visitor enters their email. With **double opt-in** (on by default) they get a *Confirm your subscription* email and are only added once they click the link. This protects you from fake sign-ups and records their consent (date and IP).
2. **Publishing**: when you publish an article, the box *Email this article to blog subscribers* in the post editor is ticked. Every confirmed subscriber gets one email with the title, summary, featured image and a *Read the article* button. Untick the box to publish quietly. Scheduled articles are emailed when they go live. Editing an article later never re-sends it.
3. **Sending**: emails go out in batches (40 every 5 minutes by default) so you stay within your mailbox's daily limit. The post editor shows *Emailed to N subscribers on …* once done.
4. **Unsubscribe**: every email has an *Unsubscribe* link, and Gmail/Outlook show their own unsubscribe button. Unsubscribed people are never emailed again.

**Blog Subscribers** (left menu) shows confirmed, awaiting-confirmation and unsubscribed counts, emails waiting to send, and the send history of recent articles (sent / waiting / failed). From there you can:

* search and filter, export to CSV;
* add someone by hand. Tick *already gave permission* only if they really did (for example on a signed form); otherwise they receive the confirmation email;
* resend a confirmation link, unsubscribe or delete someone.

**Settings → Blog subscriptions** controls double opt-in, the subscribe box wording, whether it shows on the blog, and the batch size. The wording of the three emails (confirmation, welcome, new article) is under **Email templates**.

## Chat widgets & scripts

**Scripts & Chat Widgets** (left menu, System) is where you add a live-chat widget or any other third-party code. Chat conversations happen in the provider's own app or dashboard, not in this CMS.

1. Create an account with a chat provider such as Tawk.to, Tidio, Crisp, Zoho SalesIQ, LiveChat, Smartsupp or JivoChat, and set up your chat there.
2. Copy its installation code (often called *Widget code* or *Embed code*), including the `<script>` tags.
3. Click the provider's button on the Scripts page, paste the code, keep **End of `<body>`** and save. The chat bubble appears on every page of the website.

Use **Turn off** to hide a widget without deleting it. Keep only one chat widget switched on (the page warns you if two are on). The SkillyChat chatbot from the old website is already there.

The same screen is used for Google Analytics, Google Tag Manager, Meta Pixel, TikTok Pixel and verification tags (*Inside `<head>`*). Only paste code copied from the provider's own dashboard.

For a simple WhatsApp button instead of a chat widget, go to **Settings → Contact details**, enter the WhatsApp number and switch on *Show a floating WhatsApp button*.

## Appearance, menus and settings

* **Appearance**: logo, favicon, brand colours, fonts, header style (sticky, top bar, call-to-action button) and footer columns.
* **Menus**: drag items to reorder. Drag an item to the right, under another, to create a dropdown. Items can link to a page, a URL or an anchor, and can open in a new tab.
* **Settings**: company name, contact details, opening hours, WhatsApp number, social links, default SEO, Google verification, robots rules, blog subscriptions and email (SMTP status plus a *Send test email* button).
* **Email templates**: edit the subject and body of every automatic email. Use the `{{placeholders}}` listed on each template.

## Your account & security

* **Profile**: change your name, avatar and password, and enable **two-factor authentication**. Scan the QR code with Google Authenticator, Microsoft Authenticator or Authy, then enter the 6-digit code.
* Five wrong passwords lock the account for 15 minutes.
* **Audit log** (admins) records sign-ins, publishing, deletions, settings changes, script changes and subscriber exports.
