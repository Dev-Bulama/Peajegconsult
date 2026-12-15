'use strict';
/**
 * Website settings and menus migrated from the existing static website (peajegconsults.com).
 * Only information published on the live site is used. Phone, address and social links were not
 * published there, so they are left empty for an administrator to fill in.
 */
const SCUML = 'https://scumlportal.efcc.gov.ng/view_general_status.php';
const BOOKING = 'https://zcal.co/peajegconsults/30min';

const SETTINGS = {
  'site.name': 'PEAJEG Consults',
  'site.legal_name': 'PEAJEG Consults Limited',
  'site.tagline': 'Study | Travel | Succeed',
  'site.description': 'PEAJEG Consults Limited is an educational and travel consulting company domiciled in Nigeria — study abroad consulting, visa advisory, tour packages, flight booking, hotel reservations and airport pickup.',
  'site.registration': 'RC: 7380488',
  'site.copyright': '© {year} PEAJEG Consults Limited. All rights reserved.',
  'contact.email': 'info@peajegconsults.com',
  'contact.booking_url': BOOKING,
  'contact.scuml_url': SCUML,
  'contact.hours': 'We aim to respond to all enquiries within 24 hours on business days.',
  'theme.footer_about': 'A premier Nigerian educational and travel consulting firm — registered, trusted, and committed to opening doors for students and travellers across the globe.',
  'theme.footer_badges': ['✅ CAC · RC: 7380488', '🛡️ SCUML Certified'],
  'theme.header_cta_label': 'Get Started',
  'theme.header_cta_url': '/contact',
  'seo.title_suffix': ' – PEAJEG Consults',
  'seo.default_description': 'PEAJEG Consults Limited — CAC registered (RC: 7380488) and SCUML compliant educational and travel consulting company in Nigeria. Study abroad, visa assistance, tour packages, flights, hotels and airport pickup.',
  'chat.mode': 'none',
  'mail.from_name': 'PEAJEG Consults',
};

const MENUS = {
  header: ['Main navigation', [['Home', '/'], ['About Us', '/about'], ['Our Services', '/services'], ['Client Testimonials', '/testimonials'], ['Travel Blog', '/blog'], ['Contact Us', '/contact']]],
  footer_quick: ['Footer – Quick links', [['Home', '/'], ['About Us', '/about'], ['Our Services', '/services'], ['Testimonials', '/testimonials'], ['Travel Blog', '/blog'], ['Contact Us', '/contact']]],
  footer_services: ['Footer – Services', [['Study Abroad', '/services/study-abroad'], ['Visa Assistance', '/services/visa-assistance'], ['Tour Packages', '/services/customized-tour-packages'], ['Flight Booking', '/services/flight-booking'], ['Hotel Reservation', '/services/hotel-reservation'], ['Airport Pickup', '/services/airport-pickup']]],
  footer_legal: ['Footer – Legal', [['Privacy Policy', '/privacy-policy'], ['Contact', '/contact']]],
};

module.exports = {
  async up() {
    const { Setting, Menu, MenuItem } = require('../../models');
    const settings = require('../../services/settingsService');
    for (const [key, value] of Object.entries(SETTINGS)) {
      const exists = await Setting.findOne({ where: { key } });
      if (!exists) await Setting.create({ key, group: (settings.DEFAULTS[key] || ['general'])[0], value });
    }
    for (const [location, [name, items]] of Object.entries(MENUS)) {
      const [menu, created] = await Menu.findOrCreate({ where: { location }, defaults: { name, location } });
      if (!created) continue;
      let i = 0;
      for (const [label, url] of items) {
        await MenuItem.create({ menu_id: menu.id, label, url, sort_order: i++ });
      }
    }
    settings.invalidate();
  },
};
