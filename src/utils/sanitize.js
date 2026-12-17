'use strict';
const sanitizeHtml = require('sanitize-html');

/** Rich text from editors: formatting, links, images, tables, embeds from trusted video hosts. */
const RICH = {
  allowedTags: ['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'br', 'hr', 'strong', 'b', 'em', 'i', 'u', 's', 'sub', 'sup', 'mark', 'small',
    'ul', 'ol', 'li', 'a', 'img', 'figure', 'figcaption', 'blockquote', 'pre', 'code', 'span', 'div',
    'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'caption', 'colgroup', 'col', 'iframe', 'video', 'source'],
  allowedAttributes: {
    a: ['href', 'name', 'target', 'rel', 'title'],
    img: ['src', 'alt', 'title', 'width', 'height', 'loading', 'srcset', 'sizes'],
    iframe: ['src', 'width', 'height', 'allow', 'allowfullscreen', 'frameborder', 'title', 'loading'],
    video: ['src', 'controls', 'width', 'height', 'poster', 'preload'],
    source: ['src', 'type'],
    td: ['colspan', 'rowspan', 'style'], th: ['colspan', 'rowspan', 'scope', 'style'], table: ['style', 'border'],
    '*': ['class', 'id', 'style'],
  },
  allowedStyles: { '*': { 'text-align': [/^(left|right|center|justify)$/], width: [/^\d+(px|%)$/], color: [/^#[0-9a-f]{3,8}$/i, /^rgb\(/] } },
  allowedSchemes: ['http', 'https', 'mailto', 'tel'],
  allowedSchemesAppliedToAttributes: ['href', 'src'],
  allowedIframeHostnames: ['www.youtube.com', 'youtube.com', 'www.youtube-nocookie.com', 'player.vimeo.com', 'www.google.com', 'maps.google.com'],
  transformTags: {
    a: (tagName, attribs) => {
      if (attribs.target === '_blank') attribs.rel = 'noopener noreferrer';
      return { tagName, attribs };
    },
    img: (tagName, attribs) => ({ tagName, attribs: { loading: 'lazy', ...attribs } }),
  },
};

const sanitizeRich = (html) => sanitizeHtml(String(html || ''), RICH);
// Strip all tags. sanitize-html re-encodes & and quotes; views escape on output, so turn those back
// (never < or >) to avoid double-escaped text such as "Study &amp;amp; Visa". Output stays tag-free.
const plain = (s) => sanitizeHtml(String(s === undefined || s === null ? '' : s), { allowedTags: [], allowedAttributes: {} })
  .replace(/&quot;/g, '"').replace(/&#x27;|&#39;|&apos;/g, "'").replace(/&amp;/g, '&').trim();

module.exports = { sanitizeRich, plain };
