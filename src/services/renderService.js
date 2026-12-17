'use strict';
const models = require('../models');
const { getType } = require('../sections/registry');
const { collectMediaIds } = require('../sections/sanitize');
const mediaService = require('./mediaService');
const blog = require('./blogService');
const forms = require('./formService');

/** Turn stored section records (draft rows or published snapshot) into render-ready objects. */
async function resolveSections(sections) {
  const visible = (sections || []).filter((s) => !s.is_hidden && getType(s.type));
  const ids = [];
  for (const s of visible) ids.push(...collectMediaIds(s.type, s.data, s.settings));
  const media = await mediaService.byIds(ids);
  const out = [];
  for (const [i, s] of visible.entries()) {
    const def = getType(s.type);
    let extra = {};
    if (def.resolve) {
      try { extra = await def.resolve(s.data || {}, { models, blog, forms }); } catch (e) { console.error(`[render] section ${s.type} failed:`, e.message); extra = {}; }
    }
    out.push({ index: i, type: s.type, data: s.data || {}, settings: s.settings || {}, extra });
  }
  return { sections: out, media };
}

const PAD = { none: '0', sm: '2.5rem', md: '4rem', lg: '5.5rem', xl: '7.5rem' };

/** Wrapper classes + inline style for a section's shared style settings. */
function wrapper(section, media) {
  const st = section.settings || {};
  const cls = ['cms-section', `cms-${section.type.replace(/_/g, '-')}`];
  const style = [];
  const bg = st.background || 'default';
  cls.push(`bg-${bg}`);
  let dark = ['brand', 'navy', 'gradient'].includes(bg);
  if (bg === 'custom' && st.bg_color) { style.push(`background-color:${st.bg_color}`); dark = isDark(st.bg_color); }
  if (st.bg_image && media[st.bg_image]) {
    style.push(`background-image:url('${mediaService.url(media[st.bg_image], 'large')}')`);
    cls.push('has-bg-image', `overlay-${st.overlay || 'dark'}`);
    if (st.overlay !== 'light') dark = true;
  }
  if (st.text_theme === 'light') dark = true; else if (st.text_theme === 'dark') dark = false;
  cls.push(dark ? 'theme-dark' : 'theme-light');
  cls.push(`align-${st.align || 'center'}`, `hs-${st.heading_size || 'md'}`, `font-${st.font || 'heading'}`);
  if (st.hide_desktop) cls.push('hide-desktop');
  if (st.hide_tablet) cls.push('hide-tablet');
  if (st.hide_mobile) cls.push('hide-mobile');
  if (st.animate !== false) cls.push('reveal-on');
  if (st.css_class) cls.push(String(st.css_class).replace(/[^a-z0-9 _-]/gi, ''));
  if (!['hero', 'spacer', 'page_header', 'pathway_hero'].includes(section.type)) {
    style.push(`padding-top:${PAD[st.padding_top || 'lg']}`, `padding-bottom:${PAD[st.padding_bottom || 'lg']}`);
  }
  return { cls: cls.join(' '), style: style.join(';'), id: st.anchor ? String(st.anchor).replace(/[^a-z0-9_-]/gi, '') : '', width: st.width || 'normal', dark };
}

function isDark(hex) {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h.slice(0, 6);
  const r = parseInt(full.slice(0, 2), 16); const g = parseInt(full.slice(2, 4), 16); const b = parseInt(full.slice(4, 6), 16);
  return (0.299 * r + 0.587 * g + 0.114 * b) < 150;
}

module.exports = { resolveSections, wrapper };
