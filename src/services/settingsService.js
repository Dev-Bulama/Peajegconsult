'use strict';
const { Setting } = require('../models');

/** Defaults for every setting. The DB overrides these; editing happens in Admin → Settings / Appearance. */
const DEFAULTS = {
  'site.name': ['general', 'PEAJEG Consults'],
  'site.legal_name': ['general', 'PEAJEG Consults Limited'],
  'site.tagline': ['general', 'Study | Travel | Succeed'],
  'site.description': ['general', ''],
  'site.logo': ['general', null],
  'site.logo_footer': ['general', null],
  'site.favicon': ['general', null],
  'site.registration': ['general', 'RC: 7380488'],
  'site.copyright': ['general', '© {year} PEAJEG Consults Limited. All rights reserved.'],
  'contact.email': ['contact', ''],
  'contact.phone': ['contact', ''],
  'contact.phone2': ['contact', ''],
  'contact.whatsapp': ['contact', ''],
  'contact.whatsapp_button': ['contact', false],
  'contact.whatsapp_position': ['contact', 'right'],
  'contact.whatsapp_message': ['contact', 'Hello PEAJEG Consults, I would like to make an enquiry.'],
  'contact.whatsapp_page_message': ['contact', 'Hello PEAJEG Consults, I am interested in {page}.'],
  'contact.address': ['contact', ''],
  'contact.hours': ['contact', ''],
  'contact.booking_url': ['contact', ''],
  'contact.scuml_url': ['contact', ''],
  'contact.map_embed_url': ['contact', ''],
  'social.facebook': ['social', ''],
  'social.instagram': ['social', ''],
  'social.linkedin': ['social', ''],
  'social.twitter': ['social', ''],
  'social.youtube': ['social', ''],
  'social.tiktok': ['social', ''],
  'social.google_reviews': ['social', ''],
  'booking.enabled': ['booking', true],
  'booking.offer_external': ['booking', true],
  'booking.external_label': ['booking', 'Prefer Zcal? Book there instead'],
  'booking.page_title': ['booking', 'Book a consultation'],
  'booking.page_intro': ['booking', 'Choose a time that suits you. A consultant will call you at the time you pick to talk through your study, visa or travel plans.'],
  'booking.hours': ['booking', { days: [1, 2, 3, 4, 5], start: '09:00', end: '17:00', timezone: 'Africa/Lagos' }],
  'booking.slot_minutes': ['booking', 30],
  'booking.lead_hours': ['booking', 12],
  'booking.days_ahead': ['booking', 21],
  'booking.modes': ['booking', ['Phone call', 'WhatsApp call', 'Video call (Google Meet or Zoom)']],
  'booking.fee_item_id': ['booking', ''],
  'booking.hold_minutes': ['booking', 60],
  'booking.notify_email': ['booking', ''],
  'booking.reminder_hours': ['booking', 24],
  'resources.create_enquiry': ['resources', true],
  'resources.link_days': ['resources', 7],
  'resources.page_title': ['resources', 'Free guides & checklists'],
  'resources.page_intro': ['resources', 'Download our free checklists and guides. Enter your details and we will email you the download link.'],
  'theme.primary': ['theme', '#1A6FB5'],
  'theme.secondary': ['theme', '#2A9D5C'],
  'theme.accent': ['theme', '#C8A84B'],
  'theme.navy': ['theme', '#0D2B4E'],
  'theme.heading_font': ['theme', 'Poppins'],
  'theme.body_font': ['theme', 'Inter'],
  'theme.base_font_size': ['theme', '16'],
  'theme.button_style': ['theme', 'rounded'],
  'theme.header_layout': ['theme', 'default'],
  'theme.sticky_header': ['theme', true],
  'theme.topbar': ['theme', true],
  'theme.header_cta_label': ['theme', 'Get Started'],
  'theme.header_cta_url': ['theme', '/contact'],
  'theme.footer_about': ['theme', ''],
  'theme.footer_badges': ['theme', []],
  'theme.footer_newsletter': ['theme', true],
  'theme.footer_columns': ['theme', [
    { title: 'Quick Links', menu: 'footer_quick' },
    { title: 'Our Services', menu: 'footer_services' },
  ]],
  'theme.footer_contact_title': ['theme', 'Contact Us'],
  'seo.title_suffix': ['seo', ' – PEAJEG Consults'],
  'seo.default_description': ['seo', ''],
  'seo.default_og_image': ['seo', null],
  'seo.allow_indexing': ['seo', true],
  'seo.robots_extra': ['seo', ''],
  'seo.google_verification': ['seo', ''],
  'mail.admin_recipients': ['mail', ''],
  'mail.from_name': ['mail', 'PEAJEG Consults'],
  'payments.enabled': ['payments', false],
  'payments.page_title': ['payments', 'Make a payment'],
  'payments.page_intro': ['payments', 'Pay securely online with your card, bank transfer or USSD through Paystack. You will receive an email receipt as soon as your payment is confirmed.'],
  'payments.notify_email': ['payments', ''],
  'payments.link_expiry_days': ['payments', 14],
  'payments.terms': ['payments', ''],
  'payments.show_on_services': ['payments', true],
  'newsletter.double_opt_in': ['newsletter', true],
  'newsletter.batch_size': ['newsletter', 40],
  'newsletter.heading': ['newsletter', 'Get new articles in your inbox'],
  'newsletter.text': ['newsletter', 'Study abroad, visa and travel tips from our team. No spam, unsubscribe at any time.'],
  'newsletter.button_label': ['newsletter', 'Subscribe'],
  'newsletter.show_on_blog': ['newsletter', true],
  'analytics.enabled': ['analytics', true],
};

let cache = null;
let cacheAt = 0;
const TTL = 60 * 1000;

async function all(force = false) {
  if (!force && cache && Date.now() - cacheAt < TTL) return cache;
  const out = {};
  for (const [k, [, v]] of Object.entries(DEFAULTS)) out[k] = v;
  const rows = await Setting.findAll();
  for (const r of rows) out[r.key] = r.value;
  cache = out; cacheAt = Date.now();
  return out;
}

async function get(key, fallback) {
  const s = await all();
  return s[key] === undefined || s[key] === null ? fallback : s[key];
}

async function setMany(values) {
  for (const [key, value] of Object.entries(values)) {
    const group = (DEFAULTS[key] && DEFAULTS[key][0]) || key.split('.')[0];
    const existing = await Setting.findOne({ where: { key } });
    if (existing) { existing.value = value; existing.changed('value', true); await existing.save(); }
    else await Setting.create({ key, group, value });
  }
  invalidate();
}

function invalidate() { cache = null; }

module.exports = { DEFAULTS, all, get, setMany, invalidate };
