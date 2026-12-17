'use strict';
/**
 * 009: homepage hero slideshow. Imports the photos in seed-assets/hero into the media library
 * (with the usual WebP sizes), then fills the pathway hero's slideshow if it is still empty.
 * Free stock photos (Unsplash / Pexels licences: free for commercial use, no attribution required);
 * sources are listed in docs/IMAGE_CREDITS.md. Editors can replace, reorder or remove them in the
 * page builder. The homepage is republished only if it had no unpublished staff edits. Idempotent.
 */
const fs = require('fs');
const path = require('path');

const DIR = path.join(__dirname, '..', 'seed-assets', 'hero');
const PHOTOS = [
  ['01-african-graduate.jpg', 'A smiling graduate in cap and gown', 'center'],
  ['04-airport-traveller.jpg', 'A traveller with a suitcase watching a plane take off', 'right'],
  ['03-students-laptop.jpg', 'Two students working together on a laptop', 'center'],
  ['06-plane-wing-clouds.jpg', 'An aircraft wing above the clouds at sunrise', 'center'],
  ['02-graduation-caps-sunset.jpg', 'Graduates throwing their caps into the sunset sky', 'center'],
  ['05-student-campus.jpg', 'A student smiling at his phone on a university campus', 'center'],
  ['07-london-thames.jpg', 'London and the River Thames from above', 'center'],
];

module.exports = {
  PHOTOS,
  async up() {
    const m = require('../../models');
    const mediaService = require('../../services/mediaService');
    const pageService = require('../../services/pageService');

    const slides = [];
    for (const [file, alt, focus] of PHOTOS) {
      const full = path.join(DIR, file);
      if (!fs.existsSync(full)) continue;
      const original = `hero-${file}`;
      let media = await m.Media.findOne({ where: { original_name: original } });
      if (!media) {
        const buffer = fs.readFileSync(full);
        media = await mediaService.store({ buffer, originalname: original, mimetype: 'image/jpeg', size: buffer.length }, { alt, title: alt });
      }
      slides.push({ image: media.id, alt, focus });
    }
    if (!slides.length) return;

    const home = await m.Page.findOne({ where: { is_homepage: true } });
    if (!home) return;
    const draft = await pageService.getDraftSections(home.id);
    const hero = draft.find((s) => s.type === 'pathway_hero');
    if (!hero || (hero.data && Array.isArray(hero.data.slides) && hero.data.slides.length)) return;
    const hadDraftEdits = home.has_unpublished_changes;
    const sections = draft.map((s) => ({
      type: s.type, label: s.label, is_hidden: s.is_hidden, settings: s.settings,
      data: s.id === hero.id ? { ...s.data, slides, transition: 'mixed', interval: 6, overlay: 'medium' } : s.data,
    }));
    await pageService.saveSections(home, sections, null, () => true);
    if (!hadDraftEdits) await pageService.publish(home, null, { note: 'Homepage hero slideshow photos' });
  },
};
