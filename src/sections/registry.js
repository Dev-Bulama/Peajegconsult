'use strict';
/**
 * Section type registry for the page builder.
 *
 * Every section type declares:
 *  - fields:   the editable content schema (drives the admin form AND server-side sanitising)
 *  - defaults: content a freshly added section starts with
 *  - resolve:  optional async loader that pulls live records from MySQL at render time
 *              (services, testimonials, blog posts, plans, etc.)
 * The public renderer (src/services/renderService.js) renders views/sections/<type>.ejs.
 */

const f = {
  text: (key, label, extra = {}) => ({ key, label, type: 'text', ...extra }),
  textarea: (key, label, extra = {}) => ({ key, label, type: 'textarea', ...extra }),
  rich: (key, label, extra = {}) => ({ key, label, type: 'richtext', ...extra }),
  image: (key, label, extra = {}) => ({ key, label, type: 'image', ...extra }),
  url: (key, label, extra = {}) => ({ key, label, type: 'url', ...extra }),
  number: (key, label, extra = {}) => ({ key, label, type: 'number', ...extra }),
  toggle: (key, label, extra = {}) => ({ key, label, type: 'toggle', ...extra }),
  select: (key, label, options, extra = {}) => ({ key, label, type: 'select', options, ...extra }),
  list: (key, label, fields, extra = {}) => ({ key, label, type: 'list', fields, ...extra }),
  source: (key, label, source, extra = {}) => ({ key, label, type: 'select', source, ...extra }),
};

const heading = [f.text('eyebrow', 'Small label above heading'), f.text('heading', 'Heading'), f.textarea('subheading', 'Intro text')];
const button = (p = 'button', label = 'Button') => [f.text(`${p}_label`, `${label} label`), f.url(`${p}_url`, `${label} link`),
  f.select(`${p}_style`, `${label} style`, [['primary', 'Primary (blue)'], ['gold', 'Gold'], ['teal', 'Green'], ['outline', 'Outline'], ['dark', 'Navy']])];
const columnsOpt = (def) => f.select('columns', 'Columns (desktop)', [['2', '2'], ['3', '3'], ['4', '4']], { default: def });
const limit = (def) => f.number('limit', 'Maximum items', { default: def, min: 1, max: 48 });

const SECTION_TYPES = {
  hero: {
    name: 'Hero / Banner slider', icon: '🖼️', category: 'Headers',
    description: 'Full-width banner with one or more slides, background images and call-to-action buttons.',
    fields: [
      f.select('height', 'Height', [['md', 'Medium'], ['lg', 'Large'], ['full', 'Full screen']], { default: 'lg' }),
      f.number('autoplay_seconds', 'Slide duration (seconds, 0 = no autoplay)', { default: 6, min: 0, max: 60 }),
      f.toggle('show_arrows', 'Show arrows', { default: true }),
      f.list('slides', 'Slides', [
        f.toggle('active', 'Active', { default: true }),
        f.text('label', 'Small label'),
        f.text('title', 'Title'),
        f.text('title_highlight', 'Highlighted word(s) in title (shown in gold)'),
        f.textarea('subtitle', 'Description'),
        f.image('image', 'Background image'),
        f.select('gradient', 'Fallback gradient', [['1', 'Blue → Green'], ['2', 'Navy → Gold'], ['3', 'Green → Blue'], ['4', 'Navy subtle']], { default: '1' }),
        ...button('button', 'Primary button'),
        ...button('button2', 'Secondary button'),
        f.toggle('button_new_tab', 'Open primary button in new tab'),
      ], { itemLabel: 'title' }),
    ],
    defaults: { height: 'lg', autoplay_seconds: 6, show_arrows: true, slides: [{ active: true, label: '', title: 'Your heading here', subtitle: 'Describe your offer in a sentence.', gradient: '1', button_label: 'Contact Us', button_url: '/contact', button_style: 'gold' }] },
  },
  page_header: {
    name: 'Page title banner', icon: '🏷️', category: 'Headers',
    description: 'Compact banner with page title, intro text and breadcrumbs.',
    fields: [...heading, f.image('image', 'Background image'), f.toggle('breadcrumbs', 'Show breadcrumbs', { default: true })],
    defaults: { heading: 'Page title', subheading: '', breadcrumbs: true },
  },
  text_image: {
    name: 'Text and image', icon: '📰', category: 'Content',
    description: 'A text block beside an image, with optional badges and buttons.',
    fields: [...heading, f.rich('body', 'Body text'), f.image('image', 'Image'), f.text('visual_icon', 'Or: large emoji visual (when no image)'),
      f.text('visual_title', 'Visual caption title'), f.text('visual_text', 'Visual caption text'),
      f.select('image_position', 'Image position', [['right', 'Right'], ['left', 'Left']], { default: 'right' }),
      f.list('badges', 'Badges', [f.text('text', 'Badge text')], { itemLabel: 'text' }),
      ...button('button', 'Primary button'), ...button('button2', 'Secondary button')],
    defaults: { heading: 'About us', body: '<p>Tell your story here.</p>', image_position: 'right', badges: [] },
  },
  rich_text: {
    name: 'Text block', icon: '📝', category: 'Content',
    description: 'Free-form formatted text: headings, lists, links, tables and quotes.',
    fields: [...heading, f.rich('body', 'Content')],
    defaults: { body: '<p>Write something…</p>' },
  },
  two_column: {
    name: 'Two columns', icon: '◫', category: 'Content',
    description: 'Two side-by-side text columns, each with optional icon, image and button.',
    fields: [...heading, f.list('items', 'Columns', [f.text('icon', 'Icon (emoji)'), f.image('image', 'Image'), f.text('title', 'Title'), f.rich('body', 'Text'), f.text('button_label', 'Button label'), f.url('button_url', 'Button link')], { itemLabel: 'title', max: 2 })],
    defaults: { items: [{ title: 'Left column', body: '<p>Text</p>' }, { title: 'Right column', body: '<p>Text</p>' }] },
  },
  three_column: {
    name: 'Three columns', icon: '▥', category: 'Content',
    description: 'Three feature columns with icon, title and text.',
    fields: [...heading, f.list('items', 'Columns', [f.text('icon', 'Icon (emoji)'), f.image('image', 'Image'), f.text('title', 'Title'), f.rich('body', 'Text'), f.text('button_label', 'Button label'), f.url('button_url', 'Button link')], { itemLabel: 'title', max: 3 })],
    defaults: { items: [{ icon: '⭐', title: 'Feature one', body: '<p>Text</p>' }, { icon: '⭐', title: 'Feature two', body: '<p>Text</p>' }, { icon: '⭐', title: 'Feature three', body: '<p>Text</p>' }] },
  },
  feature_grid: {
    name: 'Feature / icon card grid', icon: '▦', category: 'Content',
    description: 'A grid (2–4 columns) of icon cards, e.g. "Why choose us" or core values.',
    fields: [...heading, columnsOpt('3'), f.select('card_style', 'Card style', [['light', 'Light cards'], ['glass', 'Glass (for dark backgrounds)'], ['plain', 'Plain']], { default: 'light' }),
      f.list('items', 'Cards', [f.text('icon', 'Icon (emoji)'), f.image('image', 'Image (optional)'), f.text('title', 'Title'), f.textarea('text', 'Text'), f.url('url', 'Link (optional)')], { itemLabel: 'title' })],
    defaults: { columns: '3', card_style: 'light', items: [{ icon: '🎯', title: 'Card title', text: 'Card text' }] },
  },
  services_grid: {
    name: 'Services grid', icon: '🧳', category: 'Dynamic',
    description: 'Cards for services managed under Services. Updates automatically.',
    fields: [...heading, f.select('show', 'Which services', [['all', 'All published'], ['featured', 'Featured only']], { default: 'all' }), limit(6), columnsOpt('3'),
      f.select('layout', 'Layout', [['cards', 'Cards'], ['detailed', 'Detailed alternating rows']], { default: 'cards' }), ...button('button', 'Button under grid')],
    defaults: { heading: 'Our Core Services', show: 'all', limit: 6, columns: '3', layout: 'cards' },
    async resolve(data, { models }) {
      const where = { status: 'published' };
      if (data.show === 'featured') where.is_featured = true;
      const services = await models.Service.findAll({ where, order: [['sort_order', 'ASC'], ['id', 'ASC']], limit: Number(data.limit) || 6, include: [{ model: models.Media, as: 'image' }] });
      return { services };
    },
  },
  stats: {
    name: 'Statistics / counters', icon: '📊', category: 'Content',
    description: 'Animated numbers such as visas approved or years of experience.',
    fields: [...heading, f.select('style', 'Style', [['bar', 'Coloured bar'], ['cards', 'Cards']], { default: 'bar' }),
      f.list('items', 'Statistics', [f.text('value', 'Number'), f.text('suffix', 'Suffix (+, %, …)'), f.text('label', 'Label'), f.textarea('description', 'Description (optional)')], { itemLabel: 'label' })],
    defaults: { style: 'bar', items: [{ value: '100', suffix: '+', label: 'Happy clients' }] },
  },
  testimonials: {
    name: 'Testimonials', icon: '💬', category: 'Dynamic',
    description: 'Client testimonials managed under Testimonials.',
    fields: [...heading, f.select('show', 'Which testimonials', [['all', 'All published'], ['featured', 'Featured only']], { default: 'all' }), limit(4),
      f.select('length', 'Text length', [['short', 'Short quote'], ['full', 'Full story']], { default: 'short' }), columnsOpt('2'), ...button('button', 'Button under list')],
    defaults: { heading: 'What our clients say', show: 'all', limit: 4, length: 'short', columns: '2' },
    async resolve(data, { models }) {
      const where = { status: 'published' };
      if (data.show === 'featured') where.is_featured = true;
      const testimonials = await models.Testimonial.findAll({ where, order: [['sort_order', 'ASC'], ['id', 'ASC']], limit: Number(data.limit) || 4, include: [{ model: models.Media, as: 'avatar' }] });
      return { testimonials };
    },
  },
  gallery: {
    name: 'Image gallery', icon: '🖼', category: 'Media',
    description: 'A responsive grid of images from the media library, with lightbox.',
    fields: [...heading, columnsOpt('3'), f.list('images', 'Images', [f.image('image', 'Image'), f.text('caption', 'Caption')], { itemLabel: 'caption' })],
    defaults: { columns: '3', images: [] },
  },
  video: {
    name: 'Video', icon: '🎬', category: 'Media',
    description: 'Embed a YouTube/Vimeo video or a video uploaded to the media library.',
    fields: [...heading, f.url('video_url', 'YouTube or Vimeo URL'), f.image('video_file', 'Or uploaded video file', { accept: 'video' }), f.image('poster', 'Poster image')],
    defaults: { video_url: '' },
  },
  cta: {
    name: 'Call to action', icon: '📣', category: 'Content',
    description: 'A bold banner encouraging visitors to take the next step.',
    fields: [...heading, ...button('button', 'Primary button'), ...button('button2', 'Secondary button'), f.toggle('button2_new_tab', 'Open secondary button in new tab')],
    defaults: { eyebrow: 'Ready to begin?', heading: 'Your journey starts with one step', button_label: 'Contact Us', button_url: '/contact', button_style: 'gold' },
  },
  faq: {
    name: 'FAQ accordion', icon: '❓', category: 'Content',
    description: 'Questions & answers. Use your own items or pull from the FAQ library.',
    fields: [...heading, f.select('source', 'Source', [['inline', 'Items below'], ['library', 'FAQ library']], { default: 'inline' }), f.text('category', 'FAQ library category (optional)'),
      f.list('items', 'Questions', [f.text('question', 'Question'), f.rich('answer', 'Answer')], { itemLabel: 'question' })],
    defaults: { heading: 'Frequently asked questions', source: 'inline', items: [] },
    async resolve(data, { models }) {
      if (data.source !== 'library') return { faqs: (data.items || []).map((i) => ({ question: i.question, answer: i.answer })) };
      const where = { status: 'published' };
      if (data.category) where.category = data.category;
      const faqs = await models.Faq.findAll({ where, order: [['sort_order', 'ASC'], ['id', 'ASC']] });
      return { faqs: faqs.map((x) => ({ question: x.question, answer: x.answer })) };
    },
  },
  pricing: {
    name: 'Pricing table', icon: '💳', category: 'Dynamic',
    description: 'Active subscription plans with a subscribe button (Paystack checkout).',
    fields: [...heading, f.select('show', 'Which plans', [['all', 'All active'], ['featured', 'Featured only']], { default: 'all' })],
    defaults: { heading: 'Plans & pricing', show: 'all' },
    async resolve(data, { models }) {
      const where = { is_active: true };
      if (data.show === 'featured') where.is_featured = true;
      return { plans: await models.SubscriptionPlan.findAll({ where, order: [['sort_order', 'ASC'], ['price', 'ASC']] }) };
    },
  },
  blog_posts: {
    name: 'Blog posts', icon: '📰', category: 'Dynamic',
    description: 'Latest or featured articles from the blog.',
    fields: [...heading, f.select('show', 'Which posts', [['latest', 'Latest'], ['featured', 'Featured']], { default: 'latest' }), limit(3), columnsOpt('3'), ...button('button', 'Button under posts')],
    defaults: { heading: 'From the blog', show: 'latest', limit: 3, columns: '3' },
    async resolve(data, { models, blog }) {
      const posts = await blog.publishedPosts({ featured: data.show === 'featured', limit: Number(data.limit) || 3 });
      return { posts };
    },
  },
  destinations: {
    name: 'Destination cards', icon: '🌍', category: 'Dynamic',
    description: 'Country / destination cards managed under Destinations.',
    fields: [...heading, f.select('show', 'Which destinations', [['all', 'All published'], ['featured', 'Featured only']], { default: 'all' }), limit(8), columnsOpt('4')],
    defaults: { heading: 'Popular destinations', show: 'all', limit: 8, columns: '4' },
    async resolve(data, { models }) {
      const where = { status: 'published' };
      if (data.show === 'featured') where.is_featured = true;
      return { destinations: await models.Destination.findAll({ where, order: [['sort_order', 'ASC'], ['name', 'ASC']], limit: Number(data.limit) || 8, include: [{ model: models.Media, as: 'image' }] }) };
    },
  },
  institutions: {
    name: 'Universities / partners', icon: '🏛️', category: 'Dynamic',
    description: 'Partner institutions managed under Institutions.',
    fields: [...heading, f.select('show', 'Which institutions', [['all', 'All published'], ['featured', 'Featured only']], { default: 'all' }), limit(8), columnsOpt('4')],
    defaults: { heading: 'Partner institutions', show: 'all', limit: 8, columns: '4' },
    async resolve(data, { models }) {
      const where = { status: 'published' };
      if (data.show === 'featured') where.is_featured = true;
      return { institutions: await models.Institution.findAll({ where, order: [['sort_order', 'ASC'], ['name', 'ASC']], limit: Number(data.limit) || 8, include: [{ model: models.Media, as: 'logo' }, { model: models.Destination, as: 'destination' }] }) };
    },
  },
  contact_info: {
    name: 'Contact information', icon: '📇', category: 'Contact',
    description: 'Shows the contact details from Website Settings, plus extra items.',
    fields: [...heading, f.toggle('use_settings', 'Show email, phone, WhatsApp & address from settings', { default: true }),
      f.list('items', 'Extra items', [f.text('icon', 'Icon (emoji)'), f.text('title', 'Title'), f.text('text', 'Text'), f.url('url', 'Link')], { itemLabel: 'title' }),
      f.textarea('note_title', 'Note title'), f.textarea('note', 'Note text')],
    defaults: { heading: 'Get in touch', use_settings: true, items: [] },
  },
  contact_form: {
    name: 'Contact / enquiry form', icon: '✉️', category: 'Contact',
    description: 'Embed one of the forms built in the Form Builder. Submissions go to the CRM.',
    fields: [...heading, f.source('form_slug', 'Form', 'forms'), f.select('layout', 'Layout', [['wide', 'Form only'], ['with_info', 'Form + contact details']], { default: 'with_info' }),
      f.text('side_title', 'Side panel title'), f.textarea('side_text', 'Side panel text'), f.text('side_button_label', 'Side panel button label'), f.url('side_button_url', 'Side panel button link')],
    defaults: { heading: 'Send us a message', form_slug: 'general-enquiry', layout: 'with_info' },
    async resolve(data, { forms }) {
      return { form: data.form_slug ? await forms.getPublicForm(data.form_slug) : null };
    },
  },
  newsletter: {
    name: 'Newsletter signup', icon: '📬', category: 'Contact',
    description: 'Email subscription box. Subscribers appear under CRM → Newsletter.',
    fields: [...heading, f.text('button_label', 'Button label', { default: 'Subscribe' }), f.text('success_message', 'Success message')],
    defaults: { heading: 'Get study & travel tips in your inbox', button_label: 'Subscribe', success_message: 'Thanks for subscribing!' },
  },
  team: {
    name: 'Team members', icon: '👥', category: 'Dynamic',
    description: 'Team profiles managed under Team.',
    fields: [...heading, columnsOpt('4')],
    defaults: { heading: 'Meet our team', columns: '4' },
    async resolve(data, { models }) {
      return { team: await models.TeamMember.findAll({ where: { status: 'published' }, order: [['sort_order', 'ASC']], include: [{ model: models.Media, as: 'photo' }] }) };
    },
  },
  logos: {
    name: 'Logo / partner carousel', icon: '🏷', category: 'Media',
    description: 'A scrolling strip of partner or accreditation logos.',
    fields: [...heading, f.toggle('scroll', 'Auto-scroll', { default: true }), f.list('logos', 'Logos', [f.image('image', 'Logo'), f.text('name', 'Name'), f.url('url', 'Link')], { itemLabel: 'name' })],
    defaults: { scroll: true, logos: [] },
  },
  html: {
    name: 'Custom HTML / embed', icon: '🧩', category: 'Advanced', permission: 'sections.html',
    description: 'Raw HTML or embed code. Restricted to authorised administrators.',
    fields: [f.textarea('html', 'HTML / embed code', { code: true, rows: 10 })],
    defaults: { html: '' },
  },
  spacer: {
    name: 'Spacer / divider', icon: '➖', category: 'Advanced',
    description: 'Vertical space with an optional divider line.',
    fields: [f.select('size', 'Height', [['sm', 'Small'], ['md', 'Medium'], ['lg', 'Large'], ['xl', 'Extra large']], { default: 'md' }), f.toggle('line', 'Show divider line', { default: false })],
    defaults: { size: 'md', line: false },
  },
};

/** Style settings shared by every section (background, spacing, alignment, responsive visibility). */
const STYLE_FIELDS = [
  f.select('background', 'Background', [['default', 'Default (white)'], ['light', 'Light grey'], ['cream', 'Cream'], ['brand', 'Brand blue'], ['navy', 'Navy'], ['gradient', 'Brand gradient'], ['custom', 'Custom colour']], { default: 'default' }),
  { key: 'bg_color', label: 'Custom background colour', type: 'color' },
  f.image('bg_image', 'Background image'),
  f.select('overlay', 'Image overlay', [['none', 'None'], ['light', 'Light'], ['dark', 'Dark']], { default: 'dark' }),
  f.select('text_theme', 'Text colour', [['auto', 'Automatic'], ['dark', 'Dark text'], ['light', 'Light text']], { default: 'auto' }),
  f.select('align', 'Heading alignment', [['center', 'Centre'], ['left', 'Left'], ['right', 'Right']], { default: 'center' }),
  f.select('padding_top', 'Space above', [['none', 'None'], ['sm', 'Small'], ['md', 'Medium'], ['lg', 'Large'], ['xl', 'Extra large']], { default: 'lg' }),
  f.select('padding_bottom', 'Space below', [['none', 'None'], ['sm', 'Small'], ['md', 'Medium'], ['lg', 'Large'], ['xl', 'Extra large']], { default: 'lg' }),
  f.select('width', 'Content width', [['narrow', 'Narrow'], ['normal', 'Normal'], ['wide', 'Wide'], ['full', 'Full width']], { default: 'normal' }),
  f.select('heading_size', 'Heading size', [['sm', 'Small'], ['md', 'Medium'], ['lg', 'Large'], ['xl', 'Extra large']], { default: 'md' }),
  f.select('font', 'Heading font', [['heading', 'Theme heading font'], ['body', 'Theme body font'], ['serif', 'Serif']], { default: 'heading' }),
  f.toggle('hide_desktop', 'Hide on desktop'),
  f.toggle('hide_tablet', 'Hide on tablet'),
  f.toggle('hide_mobile', 'Hide on mobile'),
  f.toggle('animate', 'Fade-in animation', { default: true }),
  f.text('anchor', 'Anchor ID (for #links)'),
  f.text('css_class', 'Extra CSS class'),
];

function getType(type) { return SECTION_TYPES[type] || null; }

function listTypes(can = () => true) {
  return Object.entries(SECTION_TYPES)
    .filter(([, t]) => !t.permission || can(t.permission))
    .map(([key, t]) => ({ key, name: t.name, icon: t.icon, category: t.category, description: t.description, fields: t.fields, defaults: t.defaults, restricted: !!t.permission }));
}

module.exports = { SECTION_TYPES, STYLE_FIELDS, getType, listTypes };
