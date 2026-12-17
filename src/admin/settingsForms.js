'use strict';
/** Field definitions for the Settings and Appearance screens. Keys map 1:1 to website_settings rows. */
const FONTS = ['Poppins', 'Inter', 'Montserrat', 'Lato', 'Open Sans', 'Roboto', 'Nunito', 'Raleway', 'Playfair Display', 'Merriweather', 'DM Sans', 'Source Sans 3'].map((f) => [f, f]);

const WEEKDAYS = [[1, 'Mon'], [2, 'Tue'], [3, 'Wed'], [4, 'Thu'], [5, 'Fri'], [6, 'Sat'], [0, 'Sun']];

const SETTINGS_TABS = {
  general: { label: 'General', icon: 'building', permission: 'settings.manage', fields: [
    { name: 'site.name', label: 'Website name', type: 'text', required: true },
    { name: 'site.legal_name', label: 'Registered company name', type: 'text' },
    { name: 'site.tagline', label: 'Tagline', type: 'text' },
    { name: 'site.description', label: 'Short description', type: 'textarea', rows: 3, help: 'Used in the footer and as a fallback meta description.' },
    { name: 'site.registration', label: 'Registration details', type: 'text', help: 'e.g. CAC RC number. Shown in the footer.' },
    { name: 'site.copyright', label: 'Copyright text', type: 'text', help: '{year} is replaced with the current year.' },
  ] },
  contact: { label: 'Contact details', icon: 'phone', permission: 'settings.manage', fields: [
    { name: 'contact.email', label: 'Email address', type: 'email' },
    { name: 'contact.phone', label: 'Phone number', type: 'text' },
    { name: 'contact.phone2', label: 'Second phone number', type: 'text' },
    { name: 'contact.whatsapp', label: 'WhatsApp number', type: 'text', help: 'International format, e.g. 2348012345678. Leave empty to hide WhatsApp links.' },
    { name: 'contact.whatsapp_button', label: 'Show a floating WhatsApp button on every page', type: 'toggle', help: 'For a full live-chat widget (Tawk.to, Tidio, Crisp …) use Scripts & integrations instead.' },
    { name: 'contact.whatsapp_position', label: 'WhatsApp button position', type: 'select', options: [['right', 'Bottom right'], ['left', 'Bottom left']] },
    { name: 'contact.whatsapp_message', label: 'Pre-filled WhatsApp message', type: 'text' },
    { name: 'contact.address', label: 'Office address', type: 'textarea', rows: 3 },
    { name: 'contact.hours', label: 'Business hours', type: 'textarea', rows: 2 },
    { name: 'contact.booking_url', label: 'Consultation booking link', type: 'url' },
    { name: 'contact.scuml_url', label: 'SCUML verification link', type: 'url' },
    { name: 'contact.map_embed_url', label: 'Google Maps embed URL', type: 'url', help: 'From Google Maps → Share → Embed a map → copy the src="…" URL only.' },
  ] },
  social: { label: 'Social media', icon: 'link', permission: 'settings.manage', fields: ['facebook', 'instagram', 'linkedin', 'twitter', 'youtube', 'tiktok'].map((s) => ({ name: `social.${s}`, label: s === 'twitter' ? 'X (Twitter)' : s[0].toUpperCase() + s.slice(1), type: 'url', placeholder: 'https://' })) },
  seo: { label: 'SEO', icon: 'magnifying-glass', permission: 'settings.manage', fields: [
    { name: 'seo.title_suffix', label: 'Title suffix', type: 'text', help: 'Appended to every page title.' },
    { name: 'seo.default_description', label: 'Default meta description', type: 'textarea', rows: 3 },
    { name: 'seo.default_og_image', label: 'Default social sharing image', type: 'image' },
    { name: 'seo.allow_indexing', label: 'Allow search engines to index the site', type: 'toggle' },
    { name: 'seo.robots_extra', label: 'Extra robots.txt rules', type: 'textarea', rows: 3 },
    { name: 'seo.google_verification', label: 'Google Search Console verification code', type: 'text' },
  ] },
  newsletter: { label: 'Blog subscriptions', icon: 'envelope-open-text', permission: 'newsletter.manage', fields: [
    { name: 'newsletter.double_opt_in', label: 'Ask new subscribers to confirm their email (double opt-in)', type: 'toggle', help: 'Recommended. A confirmation link is emailed and nobody receives posts until they click it. This protects you from fake sign-ups and keeps you compliant with the NDPR.' },
    { name: 'newsletter.show_on_blog', label: 'Show the subscribe box on the blog and at the end of every post', type: 'toggle' },
    { name: 'newsletter.heading', label: 'Subscribe box heading', type: 'text' },
    { name: 'newsletter.text', label: 'Subscribe box text', type: 'textarea', rows: 2 },
    { name: 'newsletter.button_label', label: 'Button label', type: 'text' },
    { name: 'newsletter.batch_size', label: 'Emails sent per batch', type: 'number', help: 'New-post emails go out in batches (one batch every few minutes) so you stay within your mailbox sending limit. Hostinger mailboxes allow a limited number of emails per day; check your plan.' },
  ] },
  payments: { label: 'Online payments', icon: 'credit-card', permission: 'payments.manage', fields: [
    { name: 'payments.enabled', label: 'Accept online payments with Paystack', type: 'toggle', help: 'Needs PAYSTACK_SECRET_KEY in the server environment (Hostinger → Node.js → Environment variables). The keys are never stored in the database.' },
    { name: 'payments.show_on_services', label: 'Show "Pay online" on service pages that have a fee', type: 'toggle' },
    { name: 'payments.page_title', label: 'Payment page title', type: 'text' },
    { name: 'payments.page_intro', label: 'Payment page introduction', type: 'textarea', rows: 3 },
    { name: 'payments.terms', label: 'Payment terms / refund policy', type: 'textarea', rows: 4, help: 'Shown on every checkout. Leave empty to hide. Use your own approved wording.' },
    { name: 'payments.notify_email', label: 'Email payment alerts to', type: 'text', help: 'Comma-separated. Leave empty to use the admin notification address.' },
    { name: 'payments.link_expiry_days', label: 'Payment links expire after (days)', type: 'number' },
  ] },
  email: { label: 'Email', icon: 'envelope', permission: 'email.manage', fields: [
    { name: 'mail.from_name', label: 'Sender name', type: 'text' },
    { name: 'mail.admin_recipients', label: 'Staff notification recipients', type: 'text', help: 'Comma-separated emails that receive new-enquiry alerts. Leave empty to notify all Administrators.' },
  ] },
};

const APPEARANCE_TABS = {
  brand: { label: 'Logo & brand', icon: 'tag', fields: [
    { name: 'site.logo', label: 'Header logo', type: 'image', help: 'PNG or SVG with a transparent background works best.' },
    { name: 'site.logo_footer', label: 'Footer logo', type: 'image', help: 'Optional. Defaults to the header logo.' },
    { name: 'site.favicon', label: 'Favicon', type: 'image', help: 'Square image, at least 64×64.' },
  ] },
  colours: { label: 'Colours', icon: 'palette', fields: [
    { name: 'theme.primary', label: 'Primary (blue)', type: 'color' },
    { name: 'theme.secondary', label: 'Secondary (green)', type: 'color' },
    { name: 'theme.accent', label: 'Accent (gold)', type: 'color' },
    { name: 'theme.navy', label: 'Dark / navy', type: 'color' },
  ] },
  typography: { label: 'Typography & buttons', icon: 'font', fields: [
    { name: 'theme.heading_font', label: 'Heading font', type: 'select', options: FONTS },
    { name: 'theme.body_font', label: 'Body font', type: 'select', options: FONTS },
    { name: 'theme.base_font_size', label: 'Base font size (px)', type: 'select', options: [['15', '15'], ['16', '16'], ['17', '17'], ['18', '18']] },
    { name: 'theme.button_style', label: 'Button style', type: 'select', options: [['rounded', 'Rounded'], ['pill', 'Pill'], ['square', 'Square']] },
  ] },
  header: { label: 'Header', icon: 'window-maximize', fields: [
    { name: 'theme.sticky_header', label: 'Sticky header', type: 'toggle' },
    { name: 'theme.topbar', label: 'Show top contact bar', type: 'toggle' },
    { name: 'theme.header_cta_label', label: 'Header button label', type: 'text', help: 'Leave empty to hide the button.' },
    { name: 'theme.header_cta_url', label: 'Header button link', type: 'text' },
  ] },
  footer: { label: 'Footer', icon: 'shoe-prints', fields: [
    { name: 'theme.footer_about', label: 'Footer about text', type: 'textarea', rows: 4 },
    { name: 'theme.footer_badges', label: 'Trust badges (one per line)', type: 'lines', rows: 4, help: 'Short labels, e.g. "CAC Registered". Each badge is shown with a check-mark icon.' },
    { name: 'theme.footer_columns', label: 'Footer link columns', type: 'columns', help: 'Each column shows one menu. Manage the links themselves under Menus.' },
    { name: 'theme.footer_contact_title', label: 'Contact column title', type: 'text' },
    { name: 'theme.footer_newsletter', label: 'Show the blog subscription box in the footer', type: 'toggle' },
  ] },
};

module.exports = { SETTINGS_TABS, APPEARANCE_TABS, WEEKDAYS };
