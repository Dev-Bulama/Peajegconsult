'use strict';
/**
 * 006: icons are Font Awesome, flags come from the country code. Converts content saved
 * with emoji (page sections, published versions, services, settings, menus, emails) so
 * nothing on the website or in emails shows an emoji. Safe to run more than once.
 */
const { convertData, convertRich, stripEmoji, EMOJI_RE } = require('../../utils/icons');

const has = (v) => typeof v === 'string' ? new RegExp(EMOJI_RE.source, 'u').test(v) : v != null && has(JSON.stringify(v));
const parse = (v) => (typeof v === 'string' ? (() => { try { return JSON.parse(v); } catch { return v; } })() : v);
const tidy = (s) => String(s).replace(/\s*↗\s*$/u, '');

module.exports = {
  async up() {
    const m = require('../../models');

    // Page builder content: live sections and every saved version.
    for (const s of await m.PageSection.findAll()) {
      const data = parse(s.data);
      if (has(data) || /↗/.test(JSON.stringify(data || ''))) {
        const next = convertData(data);
        for (const it of next.items || []) if (typeof it.text === 'string') it.text = tidy(it.text);
        await s.update({ data: next });
      }
      if (s.label && has(s.label)) await s.update({ label: stripEmoji(s.label) });
    }
    for (const v of await m.PageVersion.findAll()) {
      const snap = parse(v.snapshot);
      if (has(snap)) {
        const next = convertData(snap);
        for (const sec of next.sections || []) for (const it of (sec.data && sec.data.items) || []) if (typeof it.text === 'string') it.text = tidy(it.text);
        await v.update({ snapshot: next });
      }
    }

    // Catalog and blog: icon names, plain feature lists, icons inside rich text.
    const rich = {
      Service: ['description'], Destination: ['description', 'study_info', 'travel_info', 'visa_info', 'requirements'],
      Institution: ['description', 'programmes', 'admission_info'], BlogPost: ['content'],
    };
    for (const [model, fields] of Object.entries(rich)) {
      if (!m[model]) continue;
      for (const row of await m[model].findAll({ paranoid: false })) {
        const patch = {};
        for (const f of fields) if (has(row[f])) patch[f] = convertRich(row[f]);
        if (model === 'Service') {
          if (row.icon && has(row.icon)) patch.icon = convertData({ icon: row.icon }).icon || null;
          const features = parse(row.features);
          if (Array.isArray(features) && has(features)) patch.features = features.map(stripEmoji);
        }
        if (model === 'Destination' && row.flag) patch.flag = null; // the flag is drawn from country_code
        if (Object.keys(patch).length) await row.update(patch, { silent: true });
      }
    }

    // Settings: footer badges and any other text setting.
    for (const s of await m.Setting.findAll()) {
      const v = parse(s.value);
      if (!has(v)) continue;
      const next = Array.isArray(v) ? v.map((x) => (typeof x === 'string' ? stripEmoji(x) : convertData(x)))
        : typeof v === 'string' ? stripEmoji(v) : convertData(v);
      await s.update({ value: next });
    }

    // Form buttons and field labels: a trailing/leading emoji is removed, a paper-plane icon is shown on submit.
    for (const f of await m.Form.findAll()) {
      if (has(f.submit_label)) await f.update({ submit_label: stripEmoji(f.submit_label) });
    }
    if (m.FormField) for (const ff of await m.FormField.findAll()) if (has(ff.label)) await ff.update({ label: stripEmoji(ff.label) });

    // Menus.
    for (const it of await m.MenuItem.findAll()) if (has(it.label)) await it.update({ label: stripEmoji(it.label) });

    // Emails can't load an icon font: emoji are simply removed.
    for (const t of await m.EmailTemplate.findAll()) {
      const patch = {};
      if (has(t.subject)) patch.subject = stripEmoji(t.subject);
      if (has(t.body)) patch.body = String(t.body).replace(new RegExp(EMOJI_RE.source, 'gu'), '').replace(/ +</g, '<').replace(/\s+!/g, '!');
      if (Object.keys(patch).length) await t.update(patch);
    }

    try { require('../../services/settingsService').invalidate?.(); } catch { /* cache is rebuilt on next request */ }
  },
};
