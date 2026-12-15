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
