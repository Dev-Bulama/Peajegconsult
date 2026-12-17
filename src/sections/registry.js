'use strict';
/**
 * Section type registry for the page builder.
 *
 * Every section type declares:
 *  - fields:   the editable content schema (drives the admin form AND server-side sanitising)
 *  - defaults: content a freshly added section starts with
 *  - resolve:  optional async loader that pulls live records from MySQL at render time
 *              (services, testimonials, blog posts, etc.)
 * The public renderer (src/services/renderService.js) renders views/sections/<type>.ejs.
 */

const f = {
  text: (key, label, extra = {}) => ({ key, label, type: 'text', ...extra }),
  textarea: (key, label, extra = {}) => ({ key, label, type: 'textarea', ...extra }),
  rich: (key, label, extra = {}) => ({ key, label, type: 'richtext', ...extra }),
  image: (key, label, extra = {}) => ({ key, label, type: 'image', ...extra }),
  url: (key, label, extra = {}) => ({ key, label, type: 'url', ...extra }),
  icon: (key, label, extra = {}) => ({ key, label, type: 'icon', ...extra }),
  number: (key, label, extra = {}) => ({ key, label, type: 'number', ...extra }),
  toggle: (key, label, extra = {}) => ({ key, label, type: 'toggle', ...extra }),
  select: (key, label, options, extra = {}) => ({ key, label, type: 'select', options, ...extra }),
  list: (key, label, fields, extra = {}) => ({ key, label, type: 'list', fields, ...extra }),
  source: (key, label, source, extra = {}) => ({ key, label, type: 'select', source, ...extra }),
};

const heading = [f.text('eyebrow', 'Small label above heading'), f.text('heading', 'Heading'), f.textarea('subheading', 'Intro text')];
const button = (p = 'button', label = 'Button') => [f.text(`${p}_label`, `${label} label`), f.icon(`${p}_icon`, `${label} icon (optional)`), f.url(`${p}_url`, `${label} link`),
  f.select(`${p}_style`, `${label} style`, [['primary', 'Primary (blue)'], ['gold', 'Gold'], ['teal', 'Green'], ['outline', 'Outline'], ['dark', 'Navy']])];
const columnsOpt = (def) => f.select('columns', 'Columns (desktop)', [['2', '2'], ['3', '3'], ['4', '4']], { default: def });
const limit = (def) => f.number('limit', 'Maximum items', { default: def, min: 1, max: 48 });

const SECTION_TYPES = {
  hero: {
    name: 'Hero / Banner slider', icon: 'image', category: 'Headers',
    description: 'Full-width banner with one or more slides, background images and call-to-action buttons.',
    fields: [
      f.select('height', 'Height', [['md', 'Medium'], ['lg', 'Large'], ['full', 'Full screen']], { default: 'lg' }),
      f.number('autoplay_seconds', 'Slide duration (seconds, 0 = no autoplay)', { default: 6, min: 0, max: 60 }),
      f.toggle('show_arrows', 'Show arrows', { default: true }),
      f.list('slides', 'Slides', [
        f.toggle('active', 'Active', { default: true }),
        f.text('label', 'Small label'),
        f.icon('label_icon', 'Small label icon (optional)'),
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
  pathway_hero: {
    name: 'Split pathway hero + finder', icon: 'signs-post', category: 'Headers',
    description: 'Full-width hero with two pathways (e.g. Study & Visa / Flights, Hotels & Tours) and a tabbed quick finder that opens the matching multi-step form, already filled in.',
    fields: [
      f.text('eyebrow', 'Small label above heading'), f.text('heading', 'Heading'), f.text('heading_highlight', 'Highlighted word(s) in heading (gold)'), f.textarea('subheading', 'Intro text'),
      f.list('slides', 'Background slideshow photos', [f.image('image', 'Image (landscape, at least 1920 px wide)'), f.text('alt', 'What the image shows (for screen readers)'),
        f.select('focus', 'Keep this part in view on small screens', [['center', 'Centre'], ['top', 'Top'], ['bottom', 'Bottom'], ['left', 'Left'], ['right', 'Right']])], { itemLabel: 'alt', max: 12 }),
      f.select('transition', 'Slideshow animation', [['mixed', 'Mixed (a different effect for each image)'], ['fade', 'Cross-fade'], ['zoom', 'Slow zoom (Ken Burns)'], ['slide', 'Slide sideways'], ['rise', 'Fade and rise']], { default: 'mixed' }),
      f.number('interval', 'Seconds per image', { min: 3, max: 20, default: 6 }),
      f.select('overlay', 'Darkening over the images (keeps the text readable)', [['medium', 'Medium'], ['light', 'Light'], ['strong', 'Strong']], { default: 'medium' }),
      f.image('image_left', 'Left background image (used when there is no slideshow)'), f.image('image_right', 'Right background image (used when there is no slideshow)'),
      f.icon('left_icon', 'Left pathway icon'), f.text('left_title', 'Left pathway title'), f.text('left_text', 'Left pathway text'), f.url('left_url', 'Left pathway link'),
      f.icon('right_icon', 'Right pathway icon'), f.text('right_title', 'Right pathway title'), f.text('right_text', 'Right pathway text'), f.url('right_url', 'Right pathway link'),
      f.toggle('show_finder', 'Show the quick finder', { default: true }),
      f.text('tab1_label', 'Tab 1 label'), f.url('tab1_action', 'Tab 1 opens (page with the assessment form)'), f.textarea('tab1_levels', 'Tab 1 study levels (one per line)'), f.textarea('tab1_starts', 'Tab 1 start dates (one per line)'), f.text('tab1_button', 'Tab 1 button'),
      f.text('tab2_label', 'Tab 2 label'), f.url('tab2_action', 'Tab 2 opens (page with the trip planner form)'), f.textarea('tab2_services', 'Tab 2 service types (one per line)'), f.text('tab2_button', 'Tab 2 button'),
      f.list('badges', 'Trust badges under the finder', [f.icon('icon', 'Icon'), f.text('text', 'Text'), f.url('url', 'Link (optional)')], { itemLabel: 'text' }),
    ],
    defaults: {
      slides: [], transition: 'mixed', interval: 6, overlay: 'medium',
      heading: 'Your trusted gateway to global education & seamless travel', heading_highlight: 'global education', subheading: '',
      left_icon: 'graduation-cap', left_title: 'Study & Visa Advisory', left_text: 'Admissions, student and work visas, refusal appeals', left_url: '/assessment',
      right_icon: 'plane-departure', right_title: 'Flights, Hotels & Tours', right_text: 'Flights, hotels, curated packages and airport transfers', right_url: '/plan-your-trip',
      show_finder: true, tab1_label: 'Study & Visa Assessment', tab1_action: '/assessment', tab1_button: 'Check eligibility',
      tab1_levels: 'Undergraduate (Bachelor’s)\nPostgraduate (Master’s)\nDoctorate (PhD)\nFoundation / Language course\nNot sure yet',
      tab1_starts: 'As soon as possible\nWithin 3 months\nIn 3–6 months\nIn 6–12 months\nNot sure yet',
      tab2_label: 'Flights, Hotels & Tours', tab2_action: '/plan-your-trip', tab2_button: 'Request a quote',
      tab2_services: 'Flight booking\nHotel reservation\nTour or holiday package\nHoneymoon package\nFamily trip / graduation visit\nAirport pickup\nVisit visa', badges: [],
    },
    async resolve(data, { models }) {
      const destinations = await models.Destination.findAll({ where: { status: 'published' }, attributes: ['name', 'slug', 'country_code'], order: [['sort_order', 'ASC'], ['name', 'ASC']] });
      return { destinations };
    },
  },
  trust_bar: {
    name: 'Verified trust bar', icon: 'shield-halved', category: 'Content',
    description: 'A slim strip with registration/certification badges and key figures, placed right under the hero.',
    fields: [
      f.list('badges', 'Badges', [f.icon('icon', 'Icon'), f.text('title', 'Title'), f.text('text', 'Small text'), f.url('url', 'Verification link (optional)')], { itemLabel: 'title' }),
      f.list('items', 'Figures', [f.text('value', 'Number'), f.text('suffix', 'Suffix (+, %, …)'), f.text('label', 'Label')], { itemLabel: 'label' }),
      f.text('note', 'Small print under the figures (optional)'),
    ],
    defaults: { badges: [], items: [] },
  },
  pillars: {
    name: 'Service pillars (large cards)', icon: 'table-columns', category: 'Content',
    description: 'Two or three large visual cards that expand on hover, e.g. Education & Migration and Bespoke Travel.',
    fields: [...heading,
      f.list('cards', 'Cards', [f.icon('icon', 'Icon'), f.text('label', 'Small label'), f.text('title', 'Title'), f.textarea('text', 'Text'),
        f.textarea('points', 'Highlights (one per line)'), f.image('image', 'Background image'),
        f.select('gradient', 'Fallback gradient', [['1', 'Blue → Green'], ['2', 'Navy → Gold'], ['3', 'Green → Blue'], ['4', 'Navy subtle']], { default: '1' }),
        f.text('button_label', 'Button label'), f.url('button_url', 'Button link')], { itemLabel: 'title' })],
    defaults: { cards: [{ icon: 'graduation-cap', title: 'Education & Migration', text: '', points: '', gradient: '1' }, { icon: 'plane', title: 'Bespoke Travel', text: '', points: '', gradient: '2' }] },
  },
  process_steps: {
    name: 'Process timeline', icon: 'list-ol', category: 'Content',
    description: 'Numbered steps showing how working with you goes, as a horizontal timeline (stacked on phones).',
    fields: [...heading, f.list('steps', 'Steps', [f.icon('icon', 'Icon'), f.text('title', 'Title'), f.textarea('text', 'Description')], { itemLabel: 'title' }), ...button('button', 'Button under steps')],
    defaults: { heading: 'How it works', steps: [{ icon: 'user-check', title: 'Step one', text: '' }, { icon: 'file-signature', title: 'Step two', text: '' }, { icon: 'plane-departure', title: 'Step three', text: '' }] },
  },
  lead_magnet: {
    name: 'Free download (checklist) box', icon: 'file-arrow-down', category: 'Dynamic',
    description: 'Offers one of your Free Downloads: visitors leave their name, email and WhatsApp number and get the file by email.',
    fields: [f.source('resource_slug', 'Download', 'resources'), f.text('eyebrow', 'Small label'), f.text('heading', 'Heading (defaults to the download title)'), f.textarea('subheading', 'Text (defaults to the download summary)'),
      f.list('points', 'Bullet points (optional)', [f.text('text', 'Text')], { itemLabel: 'text' })],
    defaults: { eyebrow: 'Free checklist', points: [] },
    async resolve(data, { models }) {
      if (!data.resource_slug) return { resource: null };
      const resource = await models.Resource.findOne({ where: { slug: data.resource_slug, status: 'published' }, include: [{ model: models.Media, as: 'image' }] });
      return { resource };
    },
  },
  page_header: {
    name: 'Page title banner', icon: 'tag', category: 'Headers',
    description: 'Compact banner with page title, intro text and breadcrumbs.',
    fields: [...heading, f.image('image', 'Background image'), f.toggle('breadcrumbs', 'Show breadcrumbs', { default: true })],
    defaults: { heading: 'Page title', subheading: '', breadcrumbs: true },
  },
  text_image: {
    name: 'Text and image', icon: 'newspaper', category: 'Content',
    description: 'A text block beside an image, with optional badges and buttons.',
    fields: [...heading, f.rich('body', 'Body text'), f.image('image', 'Image'), f.icon('visual_icon', 'Or: large icon (when no image)'),
      f.text('visual_title', 'Visual caption title'), f.text('visual_text', 'Visual caption text'),
      f.select('image_position', 'Image position', [['right', 'Right'], ['left', 'Left']], { default: 'right' }),
      f.list('badges', 'Badges', [f.icon('icon', 'Badge icon'), f.text('text', 'Badge text')], { itemLabel: 'text' }),
      ...button('button', 'Primary button'), ...button('button2', 'Secondary button')],
    defaults: { heading: 'About us', body: '<p>Tell your story here.</p>', image_position: 'right', badges: [] },
  },
  rich_text: {
    name: 'Text block', icon: 'pen-to-square', category: 'Content',
    description: 'Free-form formatted text: headings, lists, links, tables and quotes.',
    fields: [...heading, f.rich('body', 'Content')],
    defaults: { body: '<p>Write something…</p>' },
  },
  two_column: {
    name: 'Two columns', icon: 'table-columns', category: 'Content',
    description: 'Two side-by-side text columns, each with optional icon, image and button.',
    fields: [...heading, f.list('items', 'Columns', [f.icon('icon', 'Icon'), f.image('image', 'Image'), f.text('title', 'Title'), f.rich('body', 'Text'), f.text('button_label', 'Button label'), f.url('button_url', 'Button link')], { itemLabel: 'title', max: 2 })],
    defaults: { items: [{ title: 'Left column', body: '<p>Text</p>' }, { title: 'Right column', body: '<p>Text</p>' }] },
  },
  three_column: {
    name: 'Three columns', icon: 'table-cells-large', category: 'Content',
    description: 'Three feature columns with icon, title and text.',
    fields: [...heading, f.list('items', 'Columns', [f.icon('icon', 'Icon'), f.image('image', 'Image'), f.text('title', 'Title'), f.rich('body', 'Text'), f.text('button_label', 'Button label'), f.url('button_url', 'Button link')], { itemLabel: 'title', max: 3 })],
    defaults: { items: [{ icon: 'star', title: 'Feature one', body: '<p>Text</p>' }, { icon: 'star', title: 'Feature two', body: '<p>Text</p>' }, { icon: 'star', title: 'Feature three', body: '<p>Text</p>' }] },
  },
  feature_grid: {
    name: 'Feature / icon card grid', icon: 'table-cells', category: 'Content',
    description: 'A grid (2–4 columns) of icon cards, e.g. "Why choose us" or core values.',
    fields: [...heading, columnsOpt('3'), f.select('card_style', 'Card style', [['light', 'Light cards'], ['glass', 'Glass (for dark backgrounds)'], ['plain', 'Plain']], { default: 'light' }),
      f.list('items', 'Cards', [f.icon('icon', 'Icon'), f.image('image', 'Image (optional)'), f.text('title', 'Title'), f.textarea('text', 'Text'), f.url('url', 'Link (optional)')], { itemLabel: 'title' })],
    defaults: { columns: '3', card_style: 'light', items: [{ icon: 'bullseye', title: 'Card title', text: 'Card text' }] },
  },
  services_grid: {
    name: 'Services grid', icon: 'suitcase-rolling', category: 'Dynamic',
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
    name: 'Statistics / counters', icon: 'chart-column', category: 'Content',
    description: 'Animated numbers such as visas approved or years of experience.',
    fields: [...heading, f.select('style', 'Style', [['bar', 'Coloured bar'], ['cards', 'Cards']], { default: 'bar' }),
      f.list('items', 'Statistics', [f.text('value', 'Number'), f.text('suffix', 'Suffix (+, %, …)'), f.text('label', 'Label'), f.textarea('description', 'Description (optional)')], { itemLabel: 'label' })],
    defaults: { style: 'bar', items: [{ value: '100', suffix: '+', label: 'Happy clients' }] },
  },
  testimonials: {
    name: 'Testimonials', icon: 'comments', category: 'Dynamic',
    description: 'Client testimonials managed under Testimonials.',
    fields: [...heading, f.select('show', 'Which testimonials', [['all', 'All published'], ['featured', 'Featured only']], { default: 'all' }), limit(4),
      f.select('length', 'Text length', [['short', 'Short quote'], ['full', 'Full story']], { default: 'short' }), columnsOpt('2'),
      f.select('style', 'Style', [['cards', 'Quote cards'], ['video', 'Video stories first (testimonials with a video link)']], { default: 'cards' }),
      f.toggle('google_reviews', 'Show "Read our Google reviews" button (when the link is set in Settings → Social media)', { default: true }), ...button('button', 'Button under list')],
    defaults: { heading: 'What our clients say', show: 'all', limit: 4, length: 'short', columns: '2' },
    async resolve(data, { models }) {
      const where = { status: 'published' };
      if (data.show === 'featured') where.is_featured = true;
      const order = data.style === 'video' ? [[models.sequelize.literal('video_url IS NULL'), 'ASC'], ['sort_order', 'ASC'], ['id', 'ASC']] : [['sort_order', 'ASC'], ['id', 'ASC']];
      const testimonials = await models.Testimonial.findAll({ where, order, limit: Number(data.limit) || 4, include: [{ model: models.Media, as: 'avatar' }, { model: models.Media, as: 'proofImage' }] });
      return { testimonials };
    },
  },
  gallery: {
    name: 'Image gallery', icon: 'image', category: 'Media',
    description: 'A responsive grid of images from the media library, with lightbox.',
    fields: [...heading, columnsOpt('3'), f.list('images', 'Images', [f.image('image', 'Image'), f.text('caption', 'Caption')], { itemLabel: 'caption' })],
    defaults: { columns: '3', images: [] },
  },
  video: {
    name: 'Video', icon: 'film', category: 'Media',
    description: 'Embed a YouTube/Vimeo video or a video uploaded to the media library.',
    fields: [...heading, f.url('video_url', 'YouTube or Vimeo URL'), f.image('video_file', 'Or uploaded video file', { accept: 'video' }), f.image('poster', 'Poster image')],
    defaults: { video_url: '' },
  },
  cta: {
    name: 'Call to action', icon: 'bullhorn', category: 'Content',
    description: 'A bold banner encouraging visitors to take the next step.',
    fields: [...heading, ...button('button', 'Primary button'), ...button('button2', 'Secondary button'), f.toggle('button2_new_tab', 'Open secondary button in new tab')],
    defaults: { eyebrow: 'Ready to begin?', heading: 'Your journey starts with one step', button_label: 'Contact Us', button_url: '/contact', button_style: 'gold' },
  },
  faq: {
    name: 'FAQ accordion', icon: 'circle-question', category: 'Content',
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
  blog_posts: {
    name: 'Blog posts', icon: 'newspaper', category: 'Dynamic',
    description: 'Latest or featured articles from the blog.',
    fields: [...heading, f.select('show', 'Which posts', [['latest', 'Latest'], ['featured', 'Featured']], { default: 'latest' }), limit(3), columnsOpt('3'), ...button('button', 'Button under posts')],
    defaults: { heading: 'From the blog', show: 'latest', limit: 3, columns: '3' },
    async resolve(data, { models, blog }) {
      const posts = await blog.publishedPosts({ featured: data.show === 'featured', limit: Number(data.limit) || 3 });
      return { posts };
    },
  },
  destinations: {
    name: 'Destination cards', icon: 'earth-africa', category: 'Dynamic',
    description: 'Country / destination cards managed under Destinations.',
    fields: [...heading, f.select('show', 'Which destinations', [['all', 'All published'], ['featured', 'Featured only']], { default: 'all' }), limit(8), columnsOpt('4'),
      f.select('layout', 'Layout', [['grid', 'Grid'], ['carousel', 'Spotlight carousel (swipe/scroll)']], { default: 'grid' }), ...button('button', 'Button under cards')],
    defaults: { heading: 'Popular destinations', show: 'all', limit: 8, columns: '4' },
    async resolve(data, { models }) {
      const where = { status: 'published' };
      if (data.show === 'featured') where.is_featured = true;
      return { destinations: await models.Destination.findAll({ where, order: [['sort_order', 'ASC'], ['name', 'ASC']], limit: Number(data.limit) || 8, include: [{ model: models.Media, as: 'image' }] }) };
    },
  },
  institutions: {
    name: 'Universities / partners', icon: 'building-columns', category: 'Dynamic',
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
    name: 'Contact information', icon: 'address-card', category: 'Contact',
    description: 'Shows the contact details from Website Settings, plus extra items.',
    fields: [...heading, f.toggle('use_settings', 'Show email, phone, WhatsApp & address from settings', { default: true }),
      f.list('items', 'Extra items', [f.icon('icon', 'Icon'), f.text('title', 'Title'), f.text('text', 'Text'), f.url('url', 'Link')], { itemLabel: 'title' }),
      f.icon('note_icon', 'Note icon (optional)'), f.textarea('note_title', 'Note title'), f.textarea('note', 'Note text')],
    defaults: { heading: 'Get in touch', use_settings: true, items: [] },
  },
  contact_form: {
    name: 'Contact / enquiry form', icon: 'envelope', category: 'Contact',
    description: 'Embed one of the forms built in the Form Builder. Submissions go to the CRM.',
    fields: [...heading, f.source('form_slug', 'Form', 'forms'), f.select('layout', 'Layout', [['wide', 'Form only'], ['with_info', 'Form + contact details']], { default: 'with_info' }),
      f.icon('side_icon', 'Side panel icon (optional)'), f.text('side_title', 'Side panel title'), f.textarea('side_text', 'Side panel text'), f.text('side_button_label', 'Side panel button label'), f.icon('side_button_icon', 'Side panel button icon (optional)'), f.url('side_button_url', 'Side panel button link')],
    defaults: { heading: 'Send us a message', form_slug: 'general-enquiry', layout: 'with_info' },
    async resolve(data, { forms }) {
      return { form: data.form_slug ? await forms.getPublicForm(data.form_slug) : null };
    },
  },
  newsletter: {
    name: 'Blog subscription box', icon: 'envelope-open-text', category: 'Contact',
    description: 'Lets visitors subscribe to receive new blog articles by email. Subscribers appear under Blog Subscribers.',
    fields: [...heading, f.text('button_label', 'Button label', { default: 'Subscribe' }), f.text('success_message', 'Success message')],
    defaults: { heading: 'Get study & travel tips in your inbox', button_label: 'Subscribe', success_message: 'Thanks for subscribing!' },
  },
  team: {
    name: 'Team members', icon: 'users', category: 'Dynamic',
    description: 'Team profiles managed under Team.',
    fields: [...heading, columnsOpt('4')],
    defaults: { heading: 'Meet our team', columns: '4' },
    async resolve(data, { models }) {
      return { team: await models.TeamMember.findAll({ where: { status: 'published' }, order: [['sort_order', 'ASC']], include: [{ model: models.Media, as: 'photo' }] }) };
    },
  },
  logos: {
    name: 'Logo / partner carousel', icon: 'tag', category: 'Media',
    description: 'A scrolling strip of partner or accreditation logos.',
    fields: [...heading, f.toggle('scroll', 'Auto-scroll', { default: true }), f.list('logos', 'Logos', [f.image('image', 'Logo'), f.text('name', 'Name'), f.url('url', 'Link')], { itemLabel: 'name' })],
    defaults: { scroll: true, logos: [] },
  },
  html: {
    name: 'Custom HTML / embed', icon: 'puzzle-piece', category: 'Advanced', permission: 'sections.html',
    description: 'Raw HTML or embed code. Restricted to authorised administrators.',
    fields: [f.textarea('html', 'HTML / embed code', { code: true, rows: 10 })],
    defaults: { html: '' },
  },
  spacer: {
    name: 'Spacer / divider', icon: 'minus', category: 'Advanced',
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
