'use strict';
/**
 * 008: website growth features.
 *  - permissions for bookings and free downloads, plus their email templates
 *  - three multi-step forms: study & visa assessment, trip planner, visa refusal review
 *  - pages /assessment, /plan-your-trip and /visa-refusal-appeal (built from the existing site's own wording)
 *  - the redesigned homepage (split pathway hero + finder, trust bar, service pillars, destination
 *    spotlight, 4-step process, study + travel bundle), keeping the existing sections and their text.
 * Nothing here invents figures: the trust bar reuses the numbers already on the live homepage.
 * The homepage is only published automatically if nobody has edited it in the CMS yet; otherwise the
 * new layout is left as a draft to review and publish. Idempotent.
 */
const { TEMPLATES } = require('./003-content');

const SCUML = 'https://scumlportal.efcc.gov.ng/view_general_status.php';
const CONSENT = 'I have read and understood the Privacy Policy. I consent to PEAJEG Consults Limited processing my personal data to respond to my enquiry.';
const SUCCESS = 'Thank you! Your answers have been received. A consultant will review them and contact you. We aim to respond to all enquiries within 24 hours on business days. Your reference number is shown below.';
const LEVELS = ['Undergraduate (Bachelor’s)', 'Postgraduate (Master’s)', 'Doctorate (PhD)', 'Foundation / Language course', 'Not sure yet'];
const STARTS = ['As soon as possible', 'Within 3 months', 'In 3–6 months', 'In 6–12 months', 'Not sure yet'];
const TRAVEL = ['Flight booking', 'Hotel reservation', 'Tour or holiday package', 'Honeymoon package', 'Family trip / graduation visit', 'Airport pickup', 'Visit visa'];

const S = (type, data, settings = {}, label = null) => ({ type, data, settings, label });
const step = (label, intro = '') => ({ name: `step_${label.toLowerCase().replace(/[^a-z]+/g, '_')}`.slice(0, 60), label, type: 'step', placeholder: intro });
const contact = () => [
  { name: 'full_name', label: 'Full name', type: 'text', required: true, width: 'half', maps_to: 'name' },
  { name: 'mobile', label: 'Phone / WhatsApp number', type: 'phone', required: true, width: 'half', maps_to: 'phone' },
  { name: 'email', label: 'Email address', type: 'email', required: true, width: 'half', maps_to: 'email' },
  { name: 'contact_preference', label: 'How should we contact you?', type: 'select', options: ['WhatsApp', 'Phone call', 'Email'], width: 'half' },
];

function forms(destinations) {
  const dest = [...destinations, 'Other / not sure yet'];
  return [
    { slug: 'study-visa-assessment', name: 'Free study & visa assessment', enquiry_type: 'study-abroad', submit_label: 'Get my free assessment',
      description: 'Answer a few quick questions and a consultant will tell you your options.', fields: [
        step('Your goal', 'Tell us what you are planning. It takes about two minutes.'),
        { name: 'purpose', label: 'What are you planning?', type: 'radio', options: ['Study abroad', 'Work abroad', 'Visit / tourism', 'Family reunification'], required: true, maps_to: 'service' },
        { name: 'destination', label: 'Preferred destination', type: 'select', options: dest, required: true, width: 'half', maps_to: 'destination', placeholder: 'Choose a country…' },
        { name: 'start_timeline', label: 'When do you want to start or travel?', type: 'select', options: STARTS, required: true, width: 'half' },
        step('Your background', 'This helps us match you with the right programmes and visa route.'),
        { name: 'study_level', label: 'Level you want to study', type: 'select', options: LEVELS, width: 'half', condition: { field: 'purpose', equals: 'Study abroad' } },
        { name: 'course', label: 'Course or field of interest', type: 'text', width: 'half', placeholder: 'e.g. Nursing, Computer Science', condition: { field: 'purpose', equals: 'Study abroad' } },
        { name: 'qualification', label: 'Highest qualification', type: 'select', options: ['Secondary school (WAEC / NECO)', 'OND / HND', 'Bachelor’s degree', 'Master’s degree', 'Other'], width: 'half' },
        { name: 'funding', label: 'How will the trip or studies be funded?', type: 'select', options: ['Self / family', 'Sponsor or employer', 'Scholarship', 'Not sure yet'], width: 'half' },
        step('Visa history', 'Previous refusals do not rule you out. We help many clients who were refused before.'),
        { name: 'passport', label: 'Do you have a valid international passport?', type: 'radio', options: ['Yes', 'Renewing / applying', 'No'], required: true },
        { name: 'previous_refusal', label: 'Have you ever been refused a visa?', type: 'radio', options: ['No', 'Yes'], required: true },
        { name: 'refusal_details', label: 'Which country, when, and what reason was given?', type: 'textarea', condition: { field: 'previous_refusal', equals: 'Yes' } },
        step('Your details', 'Where should we send your assessment?'),
        ...contact(),
        { name: 'message', label: 'Anything else we should know? (optional)', type: 'textarea', maps_to: 'message' },
        { name: 'consent', label: CONSENT, type: 'consent', required: true },
      ] },
    { slug: 'trip-planner', name: 'Trip planner', enquiry_type: 'customized-tour-packages', submit_label: 'Request my quote',
      description: 'Tell us about your trip and we will send you options and a quote.', fields: [
        step('What do you need?', 'Choose everything you would like us to arrange.'),
        { name: 'travel_service', label: 'Services', type: 'checkboxes', options: TRAVEL, required: true },
        step('Where and when?'),
        { name: 'travel_destination', label: 'Destination (city or country)', type: 'text', required: true, width: 'half', maps_to: 'destination' },
        { name: 'departure_city', label: 'Travelling from', type: 'text', width: 'half', placeholder: 'e.g. Lagos or Abuja' },
        { name: 'travel_month', label: 'When do you want to travel?', type: 'text', width: 'half', placeholder: 'e.g. March 2026' },
        { name: 'trip_length', label: 'How long?', type: 'select', options: ['A weekend', 'Up to 1 week', '1–2 weeks', 'More than 2 weeks', 'One way / not sure'], width: 'half' },
        step('Who is travelling?'),
        { name: 'travellers', label: 'Who is going?', type: 'radio', options: ['Just me', 'A couple', 'Family with children', 'Parents visiting a student', 'Group / corporate'], required: true },
        { name: 'adults', label: 'Adults', type: 'number', width: 'half', validation: { min: 1, max: 50 } },
        { name: 'children', label: 'Children', type: 'number', width: 'half', validation: { min: 0, max: 20 } },
        { name: 'comfort', label: 'Travel style', type: 'select', options: ['Economy / best value', 'Comfort', 'Premium / luxury', 'Not sure yet'], width: 'half' },
        { name: 'interests', label: 'Interests (optional)', type: 'checkboxes', options: ['Sightseeing', 'Beaches & relaxation', 'Culture & heritage', 'Eco-tourism & nature', 'Shopping', 'Business / conference', 'Graduation or campus visit'] },
        step('Your details', 'We will send your options and quote here.'),
        ...contact(),
        { name: 'message', label: 'Anything else? (optional)', type: 'textarea', maps_to: 'message' },
        { name: 'consent', label: CONSENT, type: 'consent', required: true },
      ] },
    { slug: 'visa-refusal-review', name: 'Visa refusal case review', enquiry_type: 'visa-assistance', submit_label: 'Request my case review',
      description: 'Send us your refusal details and a consultant will review your case.', fields: [
        step('About the refusal'),
        { name: 'destination', label: 'Which country refused the visa?', type: 'select', options: dest, required: true, width: 'half', maps_to: 'destination' },
        { name: 'visa_type', label: 'Visa type', type: 'select', options: ['Student visa', 'Tourist / visit visa', 'Family reunification', 'Work permit', 'Business visa', 'Other'], required: true, width: 'half' },
        { name: 'refusal_date', label: 'Date on the refusal letter', type: 'date', width: 'half' },
        { name: 'refusal_count', label: 'How many times have you been refused?', type: 'select', options: ['Once', 'Twice', 'Three times or more'], width: 'half' },
        step('The refusal letter', 'The exact reasons on the letter decide the best way forward.'),
        { name: 'refusal_reason', label: 'Reasons given in the refusal letter', type: 'textarea', required: true, help_text: 'Copy the reasons as written, if you can.' },
        { name: 'documents', label: 'Upload the refusal letter (optional)', type: 'file', help_text: 'PDF, Word or image. Max 10 MB. Stored privately and only seen by our team.' },
        step('Your details'),
        ...contact(),
        { name: 'consent', label: CONSENT, type: 'consent', required: true },
      ] },
  ];
}

const formSection = (slug, extra = {}) => S('contact_form', { form_slug: slug, layout: 'wide', ...extra }, { width: 'narrow', background: 'light' });

const PAGES = [
  { slug: 'assessment', title: 'Free Study & Visa Assessment', seo_description: 'Answer a few quick questions and a PEAJEG Consults consultant will tell you your study abroad and visa options, free of charge.',
    sections: [
      S('page_header', { eyebrow: 'Free assessment', heading: 'Check your study & visa options', subheading: 'Four short steps. A consultant reviews your answers and gets back to you with your options.', breadcrumbs: true }),
      formSection('study-visa-assessment'),
      S('process_steps', { eyebrow: 'What happens next', heading: 'From assessment to departure', steps: [
        { icon: 'user-check', title: 'Free profile assessment', text: 'We review your goals, background and visa history.' },
        { icon: 'file-signature', title: 'Documentation & application', text: 'We prepare and check your documents and applications.' },
        { icon: 'passport', title: 'Visa coaching & filing', text: 'Interview preparation and a carefully filed application.' },
        { icon: 'plane-departure', title: 'Flights & pre-departure', text: 'Flight booking, accommodation and airport pickup.' },
      ] }),
    ] },
  { slug: 'plan-your-trip', title: 'Plan Your Trip', seo_description: 'Tell PEAJEG Consults about your trip: flights, hotels, tour and honeymoon packages, family visits and airport pickup. We send options and a quote.',
    sections: [
      S('page_header', { eyebrow: 'Flights, hotels & tours', heading: 'Plan your trip with us', subheading: 'Tell us where, when and who is travelling. We will come back with options and a quote.', breadcrumbs: true }),
      formSection('trip-planner'),
    ] },
  { slug: 'visa-refusal-appeal', title: 'Visa Refusal & Appeal Advisory', seo_description: 'Visa refused? PEAJEG Consults reviews refused applications, identifies the gaps and files appeals or stronger re-applications. Request a case review.',
    sections: [
      S('page_header', { eyebrow: 'Visa refusal & appeals', heading: 'Visa refused? It is not the end of the road', subheading: 'We review refused applications, identify the gaps and file professional appeals or stronger re-applications on your behalf.', breadcrumbs: true }),
      S('text_image', { eyebrow: 'Why clients come to us', heading: 'A refusal letter tells you what went wrong. We help you fix it.',
        body: '<p>A visa refusal is stressful, but it usually comes with reasons. Our consultants are well-versed in the requirements of embassies across Europe, North America and beyond. We read your refusal letter against your original application, identify the gaps, and advise you on the right next step for that country: an appeal, a review, or a new, stronger application.</p><p>Where an appeal is the right route, we file it on your behalf and advocate for your case. Where a fresh application is better, we rebuild it with you, document by document, and prepare you for the interview.</p>',
        visual_icon: 'scale-balanced', visual_title: 'Refusal Appeals', visual_text: 'We file compelling appeals on your behalf and advocate for your case.', image_position: 'right',
        badges: [{ icon: 'file-magnifying-glass', text: 'Case audit' }, { icon: 'scale-balanced', text: 'Appeals filed for you' }, { icon: 'comments', text: 'Interview preparation' }],
        button_label: 'Request a case review', button_url: '#review', button_style: 'primary' }, { align: 'left' }),
      S('process_steps', { eyebrow: 'How it works', heading: 'How we handle a refused application', steps: [
        { icon: 'envelope-open-text', title: 'Send us your refusal', text: 'Share the refusal letter and your original documents with us, privately.' },
        { icon: 'magnifying-glass', title: 'Case audit', text: 'We check each reason given against what was submitted and find the gaps.' },
        { icon: 'route', title: 'The right route', text: 'We advise whether to appeal, request a review or re-apply, depending on the country’s rules.' },
        { icon: 'file-signature', title: 'Rebuild & file', text: 'We prepare the appeal or a stronger application and file it with you.' },
        { icon: 'comments', title: 'Interview coaching', text: 'Mock interviews and guidance so you go in confident.' },
      ] }, { background: 'light' }),
      S('rich_text', { body: '<blockquote><p>“The Czech Embassy initially refused my student visa application, which was devastating. However, a friend referred me to PEAJEG Consults and everything changed. They reviewed my case, identified the gaps in my initial application, filed a professional appeal on my behalf, and my visa was finally approved. I am now studying in Czech Republic. PEAJEG Consults gave me a second chance.”</p></blockquote><p><em>A PEAJEG Consults client, Czech Republic student visa</em></p>' }, { width: 'narrow' }),
      S('contact_form', { eyebrow: 'Free case review', heading: 'Tell us about your refusal', subheading: 'A consultant will review your case and contact you with your options.', form_slug: 'visa-refusal-review', layout: 'wide' }, { width: 'narrow', background: 'light', anchor: 'review' }),
    ] },
];

/** Builds the redesigned homepage from the current draft, keeping existing sections and their text. */
function newHome(existing) {
  const keep = existing.filter((s) => !['hero', 'stats'].includes(s.type)).map((s) => ({ type: s.type, label: s.label, data: { ...(s.data || {}) }, settings: s.settings || {}, is_hidden: s.is_hidden }));
  const stats = existing.find((s) => s.type === 'stats');
  const figures = stats && Array.isArray(stats.data.items) ? stats.data.items.map((i) => ({ value: i.value, suffix: i.suffix, label: i.label })) : [];
  for (const s of keep) {
    if (s.type === 'testimonials') Object.assign(s.data, { style: 'video', google_reviews: true });
    for (const k of ['button_url', 'button2_url']) if (/zcal\.co\//.test(String(s.data[k] || ''))) s.data[k] = '/book';
  }
  const idx = (type) => keep.findIndex((s) => s.type === type);
  const head = [
    S('pathway_hero', {
      eyebrow: 'Study · Travel · Succeed', heading: 'Your trusted gateway to global education & seamless travel', heading_highlight: 'global education',
      subheading: 'Study abroad, visa advisory and bespoke travel, from one CAC registered and SCUML certified Nigerian firm.',
      left_icon: 'graduation-cap', left_title: 'Study & Visa Advisory', left_text: 'Admissions, student & work visas, refusal appeals', left_url: '/assessment',
      right_icon: 'plane-departure', right_title: 'Flights, Hotels & Tours', right_text: 'Flights, hotels, curated packages, airport pickup', right_url: '/plan-your-trip',
      show_finder: true, tab1_label: 'Study & Visa Assessment', tab1_action: '/assessment', tab1_button: 'Check eligibility', tab1_levels: LEVELS.join('\n'), tab1_starts: STARTS.join('\n'),
      tab2_label: 'Flights, Hotels & Tours', tab2_action: '/plan-your-trip', tab2_button: 'Request a quote', tab2_services: TRAVEL.join('\n'), badges: [],
    }, { width: 'full', animate: false }, 'Split pathway hero + finder'),
    S('trust_bar', {
      badges: [{ icon: 'building-columns', title: 'CAC Registered', text: 'RC: 7380488' }, { icon: 'shield-halved', title: 'SCUML Certified', text: 'Verify with the EFCC', url: SCUML }],
      items: figures,
    }, { padding_top: 'sm', padding_bottom: 'sm', background: 'default' }, 'Verified trust bar'),
    S('pillars', { eyebrow: 'What we do', heading: 'Two specialisms, one trusted partner', subheading: 'Whether you are going to study, work or explore, we handle the details end to end.', cards: [
      { icon: 'graduation-cap', label: 'Education & Migration', title: 'Study abroad & visa advisory', text: 'From choosing a university to approval at the embassy.', points: 'University admissions\nStudent & work visas\nInterview preparation\nVisa refusal appeal advisory', gradient: '1', button_label: 'Get a free assessment', button_url: '/assessment' },
      { icon: 'plane-departure', label: 'Bespoke Travel & Logistics', title: 'Flights, hotels & curated trips', text: 'Seamless travel planned around you.', points: 'Flight & hotel bookings\nHoliday & honeymoon packages\nEco-conscious tours\nAirport pickup', gradient: '2', button_label: 'Plan your trip', button_url: '/plan-your-trip' },
    ] }, {}, 'Dual core pillars'),
    S('destinations', { eyebrow: 'Top destinations', heading: 'Where will your journey take you?', subheading: 'Country guides with study, visa and travel information.', show: 'featured', limit: 8, columns: '4', layout: 'carousel', button_label: 'All destinations', button_url: '/destinations', button_style: 'outline' }, { background: 'light' }, 'Destination spotlight'),
    S('process_steps', { eyebrow: 'The PEAJEG process', heading: 'Four simple steps', steps: [
      { icon: 'user-check', title: 'Free profile assessment', text: 'Tell us your goals and we review your options.' },
      { icon: 'file-signature', title: 'Documentation & application', text: 'We prepare, check and submit your applications.' },
      { icon: 'passport', title: 'Visa coaching & filing', text: 'Interview preparation and a carefully filed visa application.' },
      { icon: 'plane-departure', title: 'Flight booking & pre-departure', text: 'Flights, accommodation and airport pickup arranged.' },
    ], button_label: 'Start with a free assessment', button_url: '/assessment', button_style: 'primary' }, {}, '4-step process'),
  ];
  const bundle = S('cta', { eyebrow: 'Study + Travel', heading: 'We look after the whole family’s journey', subheading: 'Beyond the student visa, we can arrange parents’ visit visas, flights and hotel stays for drop-off day or graduation.', button_label: 'Plan a family trip', button_url: '/plan-your-trip?travel_service=Family+trip+%2F+graduation+visit', button_style: 'gold', button2_label: 'Book a consultation', button2_url: '/book', button2_style: 'outline' }, { background: 'navy' }, 'Study + travel bundle');
  const lastCta = idx('cta');
  if (lastCta >= 0) keep.splice(lastCta, 0, bundle); else keep.push(bundle);
  return [...head, ...keep];
}

module.exports = {
  newHome,
  async up() {
    const m = require('../../models');
    const pageService = require('../../services/pageService');
    await require('./001-roles-permissions').up();
    const grant = async (slug, keys) => {
      const role = await m.Role.findOne({ where: { slug } });
      if (role) await role.addPermissions(await m.Permission.findAll({ where: { key: keys } }));
    };
    await grant('administrator', ['appointments.view', 'appointments.manage', 'resources.manage']);
    await grant('customer-support', ['appointments.view', 'appointments.manage']);
    await grant('content-editor', ['resources.manage']);
    for (const [key, name, subject, body, variables] of TEMPLATES.filter((t) => /^(booking|resource)\./.test(t[0]))) {
      await m.EmailTemplate.findOrCreate({ where: { key }, defaults: { key, name, subject, body, variables } });
    }

    const destinations = (await m.Destination.findAll({ where: { status: 'published' }, attributes: ['name'], order: [['sort_order', 'ASC'], ['name', 'ASC']] })).map((d) => d.name);
    for (const f of forms(destinations)) {
      if (await m.Form.findOne({ where: { slug: f.slug } })) continue;
      const form = await m.Form.create({ name: f.name, slug: f.slug, description: f.description, submit_label: f.submit_label, success_message: SUCCESS, enquiry_type: f.enquiry_type, create_enquiry: true, status: 'active' });
      let i = 0;
      for (const fd of f.fields) await m.FormField.create({ form_id: form.id, width: 'full', required: false, options: [], ...fd, sort_order: i++ });
    }

    for (const def of PAGES) {
      if (await m.Page.findOne({ where: { slug: def.slug }, paranoid: false })) continue;
      const page = await m.Page.create({ title: def.title, slug: def.slug, status: 'draft', seo_description: def.seo_description, robots: 'index,follow', has_unpublished_changes: true });
      let i = 0;
      for (const s of def.sections) await m.PageSection.create({ page_id: page.id, type: s.type, label: s.label, data: s.data, settings: s.settings, sort_order: i++ });
      await pageService.publish(page, null, { note: 'Added with the website growth features' });
    }

    const home = await m.Page.findOne({ where: { is_homepage: true } });
    if (home) {
      const draft = await pageService.getDraftSections(home.id);
      if (!draft.some((s) => s.type === 'pathway_hero')) {
        const sections = newHome(draft.map((s) => ({ type: s.type, label: s.label, data: s.data, settings: s.settings, is_hidden: s.is_hidden })));
        const editedByStaff = home.has_unpublished_changes || (await m.PageVersion.count({ where: { page_id: home.id, created_by: { [m.Op.ne]: null } } })) > 0;
        await pageService.saveSections(home, sections, null, () => true);
        if (!editedByStaff) await pageService.publish(home, null, { note: 'Homepage redesign: pathway hero, trust bar, pillars, process' });
      }
    }
  },
};
