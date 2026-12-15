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
  'chat.mode': ['chat', 'none'],
  'chat.position': ['chat', 'right'],
  'chat.title': ['chat', 'Chat with us'],
  'chat.welcome': ['chat', 'Hello! 👋 How can we help you today?'],
  'chat.questions': ['chat', []],
  'chat.hours': ['chat', { days: [1, 2, 3, 4, 5], start: '09:00', end: '17:00', timezone: 'Africa/Lagos' }],
  'chat.offline_message': ['chat', 'We are currently offline. Leave a message and we will reply by email.'],
  'chat.whatsapp_number': ['chat', ''],
  'chat.whatsapp_message': ['chat', 'Hello PEAJEG Consults, I would like to make an enquiry.'],
  'chat.whatsapp_button': ['chat', false],
  'chat.tawk_property_id': ['chat', ''],
  'chat.tawk_widget_id': ['chat', 'default'],
  'chat.poll_seconds': ['chat', 5],
  'payments.enabled': ['payments', true],
  'payments.currency': ['payments', 'NGN'],
  'payments.success_message': ['payments', 'Thank you! Your payment was verified successfully.'],
  'mail.admin_recipients': ['mail', ''],
  'mail.from_name': ['mail', 'PEAJEG Consults'],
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
