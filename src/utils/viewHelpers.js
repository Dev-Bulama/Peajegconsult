'use strict';
const mediaService = require('../services/mediaService');
const H = require('./helpers');
const icons = require('./icons');

/** Helpers exposed to every EJS view as `h`. */
module.exports = {
  ...H,
  icon: icons.icon,
  iconText: icons.iconText,
  stripEmoji: icons.stripEmoji,
  flag: icons.flag,
  iconPicker: icons.PICKER,
  mediaUrl: (m, size) => mediaService.url(m, size),
  /** YouTube (incl. Shorts) / Vimeo link → privacy-friendly embed URL, or null. */
  videoEmbed(url) {
    const u = String(url || ''); let m;
    if ((m = u.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{6,})/))) return { src: `https://www.youtube-nocookie.com/embed/${m[1]}`, vertical: /shorts\//.test(u) };
    if ((m = u.match(/vimeo\.com\/(?:video\/)?(\d+)/))) return { src: `https://player.vimeo.com/video/${m[1]}`, vertical: false };
    return null;
  },
  srcset: (m) => mediaService.srcset(m),
  /** <img> tag for a Media record (or id resolved via a map), lazy + responsive. */
  img(m, { size = 'large', alt = '', cls = '', eager = false, sizes = '100vw', attrs = '' } = {}) {
    if (!m) return '';
    const src = mediaService.url(m, size);
    const ss = mediaService.srcset(m);
    const a = H.escapeHtml(alt || m.alt_text || m.title || '');
    return `<img src="${H.escapeHtml(src)}"${ss ? ` srcset="${H.escapeHtml(ss)}" sizes="${H.escapeHtml(sizes)}"` : ''} alt="${a}" class="${H.escapeHtml(cls)}"${eager ? ' fetchpriority="high"' : ' loading="lazy" decoding="async"'}${m.width ? ` width="${m.width}" height="${m.height}"` : ''} ${attrs}>`;
  },
  btn(style) {
    return { primary: 'btn btn-primary', gold: 'btn btn-gold', teal: 'btn btn-teal', outline: 'btn btn-outline', dark: 'btn btn-dark' }[style] || 'btn btn-primary';
  },
  isExternal: (u) => /^https?:\/\//i.test(String(u || '')),
  json: (o) => JSON.stringify(o).replace(/</g, '\\u003c'),
  copyright: (s) => String(s || '').replace('{year}', new Date().getFullYear()),
};
