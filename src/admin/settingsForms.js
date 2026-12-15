'use strict';
/** Field definitions for the Settings and Appearance screens. Keys map 1:1 to website_settings rows. */
const FONTS = ['Poppins', 'Inter', 'Montserrat', 'Lato', 'Open Sans', 'Roboto', 'Nunito', 'Raleway', 'Playfair Display', 'Merriweather', 'DM Sans', 'Source Sans 3'].map((f) => [f, f]);
const WEEKDAYS = [[1, 'Mon'], [2, 'Tue'], [3, 'Wed'], [4, 'Thu'], [5, 'Fri'], [6, 'Sat'], [0, 'Sun']];

const SETTINGS_TABS = {
  general: { label: 'General', icon: '🏢', permission: 'settings.manage', fields: [
    { name: 'site.name', label: 'Website name', type: 'text', required: true },
    { name: 'site.legal_name', label: 'Registered company name', type: 'text' },
    { name: 'site.tagline', label: 'Tagline', type: 'text' },
    { name: 'site.description', label: 'Short description', type: 'textarea', rows: 3, help: 'Used in the footer and as a fallback meta description.' },
    { name: 'site.registration', label: 'Registration details', type: 'text', help: 'e.g. CAC RC number. Shown in the footer.' },
    { name: 'site.copyright', label: 'Copyright text', type: 'text', help: '{year} is replaced with the current year.' },
  ] },
  contact: { label: 'Contact details', icon: '📞', permission: 'settings.manage', fields: [
    { name: 'contact.email', label: 'Email address', type: 'email' },
    { name: 'contact.phone', label: 'Phone number', type: 'text' },
    { name: 'contact.phone2', label: 'Second phone number', type: 'text' },
    { name: 'contact.whatsapp', label: 'WhatsApp number', type: 'text', help: 'International format, e.g. 2348012345678. Leave empty to hide WhatsApp links.' },
    { name: 'contact.address', label: 'Office address', type: 'textarea', rows: 3 },
    { name: 'contact.hours', label: 'Business hours', type: 'textarea', rows: 2 },
    { name: 'contact.booking_url', label: 'Consultation booking link', type: 'url' },
    { name: 'contact.scuml_url', label: 'SCUML verification link', type: 'url' },
    { name: 'contact.map_embed_url', label: 'Google Maps embed URL', type: 'url', help: 'From Google Maps → Share → Embed a map → copy the src="…" URL only.' },
  ] },
  social: { label: 'Social media', icon: '🔗', permission: 'settings.manage', fields: ['facebook', 'instagram', 'linkedin', 'twitter', 'youtube', 'tiktok'].map((s) => ({ name: `social.${s}`, label: s === 'twitter' ? 'X (Twitter)' : s[0].toUpperCase() + s.slice(1), type: 'url', placeholder: 'https://' })) },
  seo: { label: 'SEO', icon: '🔎', permission: 'settings.manage', fields: [
    { name: 'seo.title_suffix', label: 'Title suffix', type: 'text', help: 'Appended to every page title.' },
    { name: 'seo.default_description', label: 'Default meta description', type: 'textarea', rows: 3 },
    { name: 'seo.default_og_image', label: 'Default social sharing image', type: 'image' },
    { name: 'seo.allow_indexing', label: 'Allow search engines to index the site', type: 'toggle' },
    { name: 'seo.robots_extra', label: 'Extra robots.txt rules', type: 'textarea', rows: 3 },
    { name: 'seo.google_verification', label: 'Google Search Console verification code', type: 'text' },
  ] },
  chat: { label: 'Live chat', icon: '💬', permission: 'chat.settings', fields: [
    { name: 'chat.mode', label: 'Chat provider', type: 'select', options: [['none', 'None'], ['native', 'Built-in chat (inbox in this CMS)'], ['tawk', 'Tawk.to'], ['whatsapp', 'WhatsApp button only']] },
    { name: 'chat.position', label: 'Widget position', type: 'select', options: [['right', 'Bottom right'], ['left', 'Bottom left']] },
    { name: 'chat.title', label: 'Widget title', type: 'text' },
    { name: 'chat.welcome', label: 'Welcome message', type: 'textarea', rows: 2 },
    { name: 'chat.questions', label: 'Suggested questions (one per line)', type: 'lines', rows: 4 },
    { name: 'chat.hours', label: 'Online hours', type: 'hours' },
    { name: 'chat.offline_message', label: 'Offline message', type: 'textarea', rows: 2 },
    { name: 'chat.poll_seconds', label: 'Refresh interval (seconds)', type: 'number', help: 'How often the built-in chat checks for new messages.' },
    { name: 'chat.whatsapp_button', label: 'Show floating WhatsApp button', type: 'toggle' },
    { name: 'chat.whatsapp_number', label: 'WhatsApp number', type: 'text', help: 'International format without +. Falls back to the contact WhatsApp number.' },
    { name: 'chat.whatsapp_message', label: 'Pre-filled WhatsApp message', type: 'text' },
    { name: 'chat.tawk_property_id', label: 'Tawk.to property ID', type: 'text' },
    { name: 'chat.tawk_widget_id', label: 'Tawk.to widget ID', type: 'text' },
  ] },
  payments: { label: 'Payments', icon: '💳', permission: 'payments.settings', fields: [
    { name: 'payments.enabled', label: 'Accept online payments', type: 'toggle' },
    { name: 'payments.currency', label: 'Default currency', type: 'select', options: [['NGN', 'NGN – Naira'], ['USD', 'USD – US Dollar'], ['GHS', 'GHS – Cedi'], ['ZAR', 'ZAR – Rand'], ['KES', 'KES – Shilling']] },
    { name: 'payments.success_message', label: 'Payment success message', type: 'textarea', rows: 2 },
  ] },
  email: { label: 'Email', icon: '✉️', permission: 'email.manage', fields: [
    { name: 'mail.from_name', label: 'Sender name', type: 'text' },
    { name: 'mail.admin_recipients', label: 'Staff notification recipients', type: 'text', help: 'Comma-separated emails that receive new-enquiry and payment alerts. Leave empty to notify all Administrators.' },
  ] },
};

const APPEARANCE_TABS = {
  brand: { label: 'Logo & brand', icon: '🏷️', fields: [
    { name: 'site.logo', label: 'Header logo', type: 'image', help: 'PNG or SVG with a transparent background works best.' },
    { name: 'site.logo_footer', label: 'Footer logo', type: 'image', help: 'Optional. Defaults to the header logo.' },
    { name: 'site.favicon', label: 'Favicon', type: 'image', help: 'Square image, at least 64×64.' },
  ] },
  colours: { label: 'Colours', icon: '🎨', fields: [
    { name: 'theme.primary', label: 'Primary (blue)', type: 'color' },
    { name: 'theme.secondary', label: 'Secondary (green)', type: 'color' },
    { name: 'theme.accent', label: 'Accent (gold)', type: 'color' },
    { name: 'theme.navy', label: 'Dark / navy', type: 'color' },
  ] },
  typography: { label: 'Typography & buttons', icon: '🔤', fields: [
    { name: 'theme.heading_font', label: 'Heading font', type: 'select', options: FONTS },
    { name: 'theme.body_font', label: 'Body font', type: 'select', options: FONTS },
    { name: 'theme.base_font_size', label: 'Base font size (px)', type: 'select', options: [['15', '15'], ['16', '16'], ['17', '17'], ['18', '18']] },
    { name: 'theme.button_style', label: 'Button style', type: 'select', options: [['rounded', 'Rounded'], ['pill', 'Pill'], ['square', 'Square']] },
  ] },
  header: { label: 'Header', icon: '🔝', fields: [
    { name: 'theme.sticky_header', label: 'Sticky header', type: 'toggle' },
    { name: 'theme.topbar', label: 'Show top contact bar', type: 'toggle' },
    { name: 'theme.header_cta_label', label: 'Header button label', type: 'text', help: 'Leave empty to hide the button.' },
    { name: 'theme.header_cta_url', label: 'Header button link', type: 'text' },
  ] },
  footer: { label: 'Footer', icon: '🔚', fields: [
    { name: 'theme.footer_about', label: 'Footer about text', type: 'textarea', rows: 4 },
    { name: 'theme.footer_badges', label: 'Trust badges (one per line)', type: 'lines', rows: 4, help: 'Short labels, e.g. "✅ CAC Registered".' },
    { name: 'theme.footer_columns', label: 'Footer link columns', type: 'columns', help: 'Each column shows one menu. Manage the links themselves under Menus.' },
    { name: 'theme.footer_contact_title', label: 'Contact column title', type: 'text' },
    { name: 'theme.footer_newsletter', label: 'Show newsletter sign-up in footer', type: 'toggle' },
  ] },
};

module.exports = { SETTINGS_TABS, APPEARANCE_TABS, WEEKDAYS };
