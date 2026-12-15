'use strict';
/**
 * Icons are Font Awesome 7 Free (served from /vendor/fontawesome) and country flags
 * come from flag-icons (served from /vendor/flags). Content stores an icon as a
 * Font Awesome name such as "graduation-cap" (solid style) or a full class list
 * such as "fa-brands fa-whatsapp". Older content may still hold an emoji: those are
 * mapped to the closest Font Awesome icon so nothing renders as an emoji.
 */
const { escapeHtml } = require('./helpers');

const EMOJI_TO_FA = {
  '🎓': 'graduation-cap', '🛂': 'passport', '🌍': 'earth-africa', '🌏': 'earth-asia', '🌐': 'globe',
  '✅': 'circle-check', '✔': 'check', '✓': 'check', '🛡': 'shield-halved', '🎯': 'bullseye',
  '🤝': 'handshake', '🤲': 'hands-holding-circle', '🌱': 'seedling', '📅': 'calendar-check',
  '🏛': 'building-columns', '🔭': 'binoculars', '❤': 'heart', '⚖': 'scale-balanced', '💡': 'lightbulb',
  '⏱': 'stopwatch', '🏖': 'umbrella-beach', '✈': 'plane-departure', '🏨': 'hotel', '🚗': 'car',
  '📄': 'file-lines', '🗣': 'comments', '💍': 'ring', '💑': 'heart', '🏔': 'mountain-sun',
  '👨‍👩‍👧': 'people-roof', '🧳': 'suitcase-rolling', '📞': 'phone', '☎': 'phone', '✉': 'envelope',
  '📧': 'envelope', '📩': 'envelope-open-text', '📬': 'envelope-open-text', '📍': 'location-dot',
  '🕘': 'clock', '💬': 'comments', '⭐': 'star', '★': 'star', '📰': 'newspaper', '📝': 'pen-to-square',
  '❓': 'circle-question', '❔': 'circle-question', '👥': 'users', '👤': 'user', '📊': 'chart-column',
  '📈': 'chart-line', '🎬': 'film', '📣': 'bullhorn', '📇': 'address-card', '🖼': 'image',
  '🏷': 'tag', '🧩': 'puzzle-piece', '➖': 'minus', '🏢': 'building', '🔗': 'link', '🔎': 'magnifying-glass',
  '🎨': 'palette', '🔤': 'font', '🔝': 'window-maximize', '🔚': 'shoe-prints', '🔒': 'lock',
  '👁': 'eye', '🗑': 'trash-can', '📸': 'camera', '🎉': 'champagne-glasses', '⚙': 'gear',
  '📥': 'inbox', '🔔': 'bell', '💾': 'floppy-disk', '🗂': 'folder-tree', '🧭': 'compass',
  '🔄': 'rotate', '📱': 'mobile-screen', '📲': 'mobile-screen-button', '🖥': 'desktop', '📋': 'clipboard-list',
  '🙈': 'eye-slash', '⚠': 'triangle-exclamation', '🏠': 'house', '⬆': 'arrow-up', '⬇': 'arrow-down',
  '👋': 'hand', '▶': 'play',
};

// Emoji, pictographs, dingbats, regional-indicator flags, variation selectors and joiners.
const EMOJI_RE = /(?:[\u{1F1E6}-\u{1F1FF}]{2}|[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{2300}-\u{23FF}](?:\u{FE0F}|\u{200D}[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}])*)/gu;
const EMOJI_ONE = new RegExp(EMOJI_RE.source, 'u');
const LEADING_RE = new RegExp(`^\\s*(${EMOJI_RE.source})\\s*`, 'u');

/** "graduation-cap", "fa-solid fa-plane" or a legacy emoji → Font Awesome class list (or ''). */
function faClass(value) {
  const v = String(value || '').trim();
  if (!v) return '';
  if (/^[a-z0-9-]+$/.test(v)) return `fa-solid fa-${v.replace(/^fa-/, '')}`;
  if (/^(fa-[a-z0-9-]+\s*)+$/.test(v)) return /fa-(solid|regular|brands|light|thin)\b/.test(v) ? v : `fa-solid ${v}`;
  const key = v.replace(/\u{FE0F}/gu, '');
  if (EMOJI_TO_FA[key]) return `fa-solid fa-${EMOJI_TO_FA[key]}`;
  const first = key.match(EMOJI_ONE);
  if (first && EMOJI_TO_FA[first[0].replace(/\u{FE0F}/gu, '')]) return `fa-solid fa-${EMOJI_TO_FA[first[0].replace(/\u{FE0F}/gu, '')]}`;
  return EMOJI_ONE.test(key) ? 'fa-solid fa-circle' : '';
}

/** <i> tag for an icon value; '' when there is no icon. */
function icon(value, cls = '') {
  const c = faClass(value);
  return c ? `<i class="${escapeHtml(c)}${cls ? ` ${escapeHtml(cls)}` : ''}" aria-hidden="true"></i>` : '';
}

/** Text with every emoji removed. */
function stripEmoji(text) {
  return String(text == null ? '' : text).replace(EMOJI_RE, '').replace(/\u{FE0F}|\u{200D}/gu, '').replace(/\s{2,}/g, ' ').trim();
}

/**
 * Escaped text with an icon in front: a leading emoji in the text becomes its
 * Font Awesome icon, otherwise `fallback` (a Font Awesome name) is used if given.
 */
function iconText(text, fallback = '') {
  const raw = String(text == null ? '' : text);
  const m = raw.match(LEADING_RE);
  const ic = m ? icon(m[1]) : icon(fallback);
  const body = escapeHtml(stripEmoji(m ? raw.slice(m[0].length) : raw));
  return ic ? `${ic} <span>${body}</span>` : body;
}

/** The leading emoji of a text as a Font Awesome name, or ''. */
function leadingIconName(text) {
  const m = String(text || '').match(LEADING_RE);
  if (!m) return '';
  return EMOJI_TO_FA[m[1].replace(/\u{FE0F}/gu, '')] || '';
}

/** Country flag from an ISO 3166-1 alpha-2 code (flag-icons). */
function flag(code, cls = '') {
  const c = String(code || '').trim().toLowerCase();
  if (!/^[a-z]{2}$/.test(c)) return '';
  return `<span class="fi fi-${c}${cls ? ` ${escapeHtml(cls)}` : ''}" role="img" aria-label="${c.toUpperCase()} flag"></span>`;
}

/** Curated choices offered by the admin icon picker. */
const PICKER = [
  'graduation-cap', 'passport', 'plane-departure', 'plane', 'hotel', 'car', 'suitcase-rolling', 'umbrella-beach',
  'earth-africa', 'earth-europe', 'earth-americas', 'globe', 'map-location-dot', 'location-dot', 'building-columns',
  'school', 'book-open', 'user-graduate', 'file-lines', 'file-signature', 'stamp', 'id-card', 'clipboard-check',
  'circle-check', 'shield-halved', 'award', 'medal', 'star', 'bullseye', 'handshake', 'hands-holding-circle',
  'heart', 'scale-balanced', 'lightbulb', 'binoculars', 'seedling', 'leaf', 'comments', 'headset', 'phone',
  'envelope', 'calendar-check', 'clock', 'stopwatch', 'users', 'user-tie', 'people-roof', 'ring', 'mountain-sun',
  'camera', 'chart-line', 'coins', 'money-bill-wave', 'briefcase', 'rocket', 'compass', 'route', 'ticket',
];

// Text keys that may start with an emoji, and the icon key that takes it over.
const ICON_KEY_FOR = {
  label: 'label_icon', button_label: 'button_icon', button2_label: 'button2_icon', side_title: 'side_icon',
  side_button_label: 'side_button_icon', note_title: 'note_icon',
};

/**
 * Converts stored section content from emoji to Font Awesome: emoji icon fields become
 * icon names, and a leading emoji in a label moves into that label's icon field.
 * Returns a new object; rich text and long text are left untouched.
 */
function convertData(value, parent) {
  if (Array.isArray(value)) return value.map((v) => convertData(v, parent));
  if (!value || typeof value !== 'object') return value;
  const out = {};
  for (const [k, v] of Object.entries(value)) out[k] = convertData(v, k);
  for (const [k, v] of Object.entries(out)) {
    if (typeof v !== 'string' || !v) continue;
    if (v.includes('<') || v.length > 300) { out[k] = convertRich(v); continue; }
    if (k === 'icon' || k.endsWith('_icon')) {
      if (!/^[a-z0-9 -]*$/i.test(v)) out[k] = leadingIconName(v) || EMOJI_TO_FA[v.replace(/\u{FE0F}/gu, '')] || (stripEmoji(v) ? v : '');
      continue;
    }
    if (!EMOJI_ONE.test(v)) continue;
    const iconKey = ICON_KEY_FOR[k] || (k === 'text' && parent === 'badges' ? 'icon' : null);
    const name = leadingIconName(v);
    if (iconKey && name && !out[iconKey]) out[iconKey] = name;
    out[k] = stripEmoji(v);
  }
  return out;
}

/** Rich text: each emoji becomes its Font Awesome <i> tag (unknown ones are removed). */
function convertRich(html) {
  return String(html || '').replace(EMOJI_RE, (e) => {
    const name = EMOJI_TO_FA[e.replace(/\u{FE0F}/gu, '')];
    return name ? `<i class="fa-solid fa-${name}" aria-hidden="true"></i>` : '';
  });
}

module.exports = { convertData, convertRich, EMOJI_TO_FA, EMOJI_RE, faClass, icon, iconText, stripEmoji, leadingIconName, flag, PICKER };
