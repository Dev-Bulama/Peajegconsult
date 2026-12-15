'use strict';
/** Builder pages recreating the existing website's pages, section by section, with the live site's text. */
const SCUML = 'https://scumlportal.efcc.gov.ng/view_general_status.php';
const BOOK = 'https://zcal.co/peajegconsults/30min';
const S = (type, data, settings = {}, label = null) => ({ type, data, settings, label });

const HOME = [
  S('hero', { height: 'lg', autoplay_seconds: 6, show_arrows: true, slides: [
    { active: true, label: '🎓 Educational Consulting', title: 'Study Abroad With Confidence', title_highlight: 'With Confidence', subtitle: 'Premium educational consulting for students ready to begin their next chapter abroad.', gradient: '1', button_label: 'Start Your Study Journey', button_url: '/services', button_style: 'gold', button2_label: 'Learn About Us', button2_url: '/about', button2_style: 'outline' },
    { active: true, label: '🛂 Visa Advisory', title: 'Visa Guidance You Can Trust', title_highlight: 'You Can Trust', subtitle: 'From documentation to interview preparation, we guide you through every step of the visa process.', gradient: '2', button_label: 'Speak With A Consultant', button_url: '/contact', button_style: 'gold', button2_label: 'View Services', button2_url: '/services', button2_style: 'outline' },
    { active: true, label: '🌍 Travel & Tourism', title: 'Explore The World With Ease', title_highlight: 'With Ease', subtitle: 'Curated travel packages, flight booking, hotel reservations, and airport pickup support.', gradient: '3', button_label: 'Explore Our Services', button_url: '/services', button_style: 'gold', button2_label: 'Book Now', button2_url: '/contact', button2_style: 'outline' },
    { active: true, label: '✅ Verified & Compliant', title: 'Registered, Trusted & Compliant', title_highlight: 'Trusted & Compliant', subtitle: 'PEAJEG Consults Limited is CAC registered with RC: 7380488 and SCUML compliant under the EFCC.', gradient: '4', button_label: 'Verify SCUML Status ↗', button_url: SCUML, button_style: 'gold', button_new_tab: true, button2_label: 'Contact Us', button2_url: '/contact', button2_style: 'outline' },
  ] }, { padding_top: 'none', padding_bottom: 'none', width: 'full', animate: false }),
  S('stats', { style: 'bar', items: [{ value: '200', suffix: '+', label: 'Visas Approved' }, { value: '15', suffix: '+', label: 'Countries Covered' }, { value: '98', suffix: '%', label: 'Client Satisfaction' }, { value: '5', suffix: '+', label: 'Years of Excellence' }] }, { background: 'gradient', padding_top: 'md', padding_bottom: 'md' }),
  S('text_image', { eyebrow: 'About PEAJEG Consults', heading: "Nigeria's Premier Study & Travel Consulting Firm",
    body: '<p>PEAJEG Consults Limited is an educational and travel consulting company domiciled in Nigeria. We are duly registered with registration number <strong>RC: 7380488</strong>, under the Corporate Affairs Commission (CAC) of Nigeria and also hold a valid SCUML certificate issued by the Economic and Financial Crimes Commission (EFCC), demonstrating our compliance with Anti-Money Laundering and Combating the Financing of Terrorism (AML/CFT) regulations.</p>',
    visual_icon: '🎓✈️', visual_title: 'Study · Travel · Succeed', visual_text: 'Your global journey starts here', image_position: 'right',
    badges: [{ text: '✅ CAC Registered · RC: 7380488' }, { text: '🛡️ SCUML Certified' }, { text: '🌍 International Reach' }],
    button_label: 'Learn More About Us', button_url: '/about', button_style: 'primary', button2_label: '🛡️ Verify SCUML Status', button2_url: SCUML, button2_style: 'outline' }, { align: 'left' }),
  S('feature_grid', { eyebrow: 'Why Choose Us', heading: 'Why Choose PEAJEG Consults?', subheading: "We combine expertise, global reach, and genuine care for every client's journey.", columns: '3', card_style: 'glass', items: [
    { icon: '🎯', title: 'Expert Guidance', text: 'Our experienced consultants will guide you through documentation, timelines, and visa requirements so that nothing is left to chance.' },
    { icon: '🌐', title: 'Global Reach', text: 'From Africa to Europe, North America, and beyond — we maintain up-to-date destination insights and visa intelligence across 15+ countries.' },
    { icon: '🤝', title: 'Customer-Centric Approach', text: 'Every itinerary and application is crafted around your story, your goals, and your comfort level. You are never just a file number.' },
    { icon: '🛡️', title: 'Fully Compliant', text: 'CAC registered and SCUML certified — you can trust that your money and personal data are handled with the highest level of integrity.' },
    { icon: '🤲', title: 'End-to-End Support', text: 'From your first enquiry to airport pickup at your destination, we are with you at every step of the journey.' },
    { icon: '🌱', title: 'Eco-Conscious Travel', text: 'We integrate sustainability into our packages, helping you experience the world responsibly and with cultural appreciation.' },
  ] }, { background: 'navy' }),
  S('services_grid', { eyebrow: 'What We Offer', heading: 'Our Core Services', subheading: 'From study abroad placements to bespoke travel packages — all under one roof.', show: 'all', limit: 6, columns: '3', layout: 'cards', button_label: 'View All Services', button_url: '/services', button_style: 'primary' }, { background: 'light' }),
  S('testimonials', { eyebrow: 'Client Stories', heading: 'Visas Approved, Journeys Unlocked', subheading: 'What our clients have to say about their PEAJEG experience.', show: 'all', limit: 4, length: 'short', columns: '2', button_label: 'Read All Testimonials', button_url: '/testimonials', button_style: 'primary' }),
  S('cta', { eyebrow: 'Ready to Begin?', heading: 'Your Journey Starts With One Step', subheading: "Whether you're planning to study abroad, travel for leisure, or reunite with family — PEAJEG Consults is here to make it happen.", button_label: 'Start Your Application', button_url: '/contact', button_style: 'gold', button2_label: '📅 Book a Free Consultation', button2_url: BOOK, button2_style: 'outline', button2_new_tab: true }, { background: 'gradient' }),
];

const ABOUT = [
  S('page_header', { eyebrow: 'Our Story', heading: 'About PEAJEG Consults', breadcrumbs: true }),
  S('text_image', { eyebrow: 'Who We Are', heading: 'A Premier Study & Travel Consulting Company',
    subheading: 'At PEAJEG Consults, we combine deep visa expertise, curated travel design, and a strong commitment to sustainability to deliver experiences that feel effortless and intentional.',
    body: '<p>PEAJEG Consults Limited is a premier study and travel consulting company built for students and travellers who expect more than a basic itinerary. We specialise in premium, carefully researched journeys that prioritise quality education, comfort, safety, and cultural immersion.</p><p>Our mission is to revolutionise the study abroad and tourism experience by blending personalised planning with responsible, eco-conscious practices. From handling complex visa documentation to tailored route planning, we take care of the details so you can focus on the experience.</p><p>Whether you are an individual, family, or corporate group, we will design your journey to align with your goals, timeline, and budget — without compromising on quality.</p><p><strong>🏛️ Company Registration</strong><br>Registered under the Corporate Affairs Commission (CAC) of Nigeria · Registration Number: RC: 7380488</p>',
    visual_icon: '🌍', visual_title: 'Global. Trusted. Compliant.', visual_text: 'Serving students and travellers since our founding', image_position: 'right',
    badges: [{ text: 'Study Abroad Consulting' }, { text: 'Visa Advisory Services' }, { text: 'Bespoke Leisure Tourism' }, { text: 'Eco-Tourism Packages' }, { text: 'Corporate Travel & Retreats' }, { text: 'End-to-End Coordination' }, { text: 'Flight Booking' }, { text: 'Airport Pickup' }],
    button_label: '🛡️ Verify Our SCUML Certificate', button_url: SCUML, button_style: 'teal' }, { align: 'left' }, 'Who we are + What we do at a glance'),
  S('two_column', { eyebrow: 'Our Direction', heading: 'Mission & Vision', items: [
    { icon: '🎯', title: 'Our Mission', body: '<p>To inspire and facilitate quality education and responsible tourism by offering innovative study and travel abroad solutions that prioritise sustainability, cultural appreciation, and exceptional service at every touchpoint.</p>' },
    { icon: '🔭', title: 'Our Vision', body: '<p>To become a leading force in global education and travel mobility, pioneering eco-conscious initiatives while delivering memorable experiences that open doors for the next generation.</p>' },
  ] }, { background: 'light' }),
  S('feature_grid', { eyebrow: 'What Drives Us', heading: 'Our Core Values', subheading: 'These principles guide every decision we make on behalf of our clients.', columns: '4', card_style: 'light', items: [
    { icon: '❤️', title: 'Customer-Centricity', text: 'Every client is unique. We listen, understand, and tailor our services entirely around your goals, budget, and comfort level.' },
    { icon: '⚖️', title: 'Integrity & Excellence', text: 'We operate with complete transparency and deliver nothing short of the highest professional standard in every engagement.' },
    { icon: '💡', title: 'Innovation', text: 'We continuously refine our processes, stay ahead of policy changes, and embrace technology to serve you better and faster.' },
    { icon: '🌏', title: 'Cultural Appreciation', text: 'We celebrate the richness of diverse cultures and build this appreciation into every travel experience we design.' },
  ] }),
  S('cta', { eyebrow: 'Ready to Begin?', heading: "Let's Plan Your Next Chapter", subheading: 'Our consultants are ready to map out your study or travel journey with expert precision and genuine care.', button_label: 'Contact Us Today', button_url: '/contact', button_style: 'gold', button2_label: '📅 Book a Free Consultation', button2_url: BOOK, button2_style: 'outline', button2_new_tab: true }, { background: 'gradient' }),
];

const SERVICES = [
  S('page_header', { eyebrow: 'What We Offer', heading: 'Our Services', breadcrumbs: true }),
  S('services_grid', { eyebrow: 'End-to-End Solutions', heading: 'Premium Consulting. Global Reach. Real Results.', subheading: 'From your first enquiry to touchdown at your destination — PEAJEG Consults handles every detail with expertise and care. Explore our full suite of services below.', show: 'all', limit: 12, columns: '3', layout: 'detailed' }),
  S('cta', { eyebrow: 'Take the First Step', heading: 'Not Sure Which Service You Need?', subheading: 'Our consultants will assess your situation and recommend the best path forward — completely free of charge on your initial consultation.', button_label: 'Send Us a Message', button_url: '/contact', button_style: 'gold', button2_label: '📅 Book a Free 30-Min Call', button2_url: BOOK, button2_style: 'outline', button2_new_tab: true }, { background: 'gradient' }),
];

const TESTIMONIALS = [
  S('page_header', { eyebrow: 'Real Stories', heading: 'Client Testimonials', subheading: 'Visas Approved, Journeys Unlocked — what our clients have to say.', breadcrumbs: true }),
  S('stats', { style: 'bar', items: [{ value: '200', suffix: '+', label: 'Visas Processed' }, { value: '10', suffix: '/10', label: 'Client Rating' }, { value: '15', suffix: '+', label: 'Destination Countries' }, { value: '98', suffix: '%', label: 'Satisfaction Rate' }] }, { background: 'gradient', padding_top: 'md', padding_bottom: 'md' }),
  S('testimonials', { eyebrow: 'Our Clients Speak', heading: 'What Our Clients Have To Say', subheading: 'These are real stories from real people whose lives changed because they chose PEAJEG Consults.', show: 'all', limit: 24, length: 'full', columns: '2' }),
  S('stats', { eyebrow: 'Our Track Record', heading: 'Why Clients Trust PEAJEG Consults', subheading: 'Every number below represents a real person whose journey we helped make possible.', style: 'cards', items: [
    { value: '200', suffix: '+', label: 'Visa applications', description: 'Visa applications successfully processed across Europe, North America, and beyond' },
    { value: '100', suffix: '%', label: 'Client satisfaction', description: 'Client feedback collected shows satisfaction with our consultation and follow-through' },
    { value: '20', suffix: ' Days', label: 'Family reunification', description: 'Average family reunification visa approval achieved for clients who followed our guidance' },
  ] }, { background: 'light' }),
  S('cta', { eyebrow: 'Your Story Is Next', heading: 'Ready to Write Your Own Success Story?', subheading: 'Join the growing number of Nigerian students and travellers who trusted PEAJEG Consults to open doors for them.', button_label: 'Start Your Application', button_url: '/contact', button_style: 'gold', button2_label: '📅 Book a Free Consultation', button2_url: BOOK, button2_style: 'outline', button2_new_tab: true }, { background: 'gradient' }),
];

const CONTACT = [
  S('page_header', { eyebrow: 'Reach Out', heading: 'Contact Us', subheading: 'Fill out the form below and our representative will reach out to you as soon as possible.', breadcrumbs: true }),
  S('contact_form', { eyebrow: 'Send Us a Message', heading: 'Start Your Consultation', subheading: 'Fill out this web form and our representative will reach out to you as soon as possible.', form_slug: 'general-enquiry', layout: 'with_info',
    side_title: '📅 Book a 1-on-1 Consultation', side_text: 'Schedule a 30-minute meeting with one of our representatives on Google Meet. Free, no-obligation.', side_button_label: 'Book a 1-on-1 Consultation', side_button_url: BOOK }),
  S('contact_info', { eyebrow: 'Get In Touch', heading: "We're here to help", use_settings: true, items: [
    { icon: '🌐', title: 'Website', text: 'peajegconsults.com', url: 'https://peajegconsults.com' },
    { icon: '🛡️', title: 'Verify Compliance', text: 'Check SCUML Status ↗', url: SCUML },
    { icon: '🏛️', title: 'CAC Registration', text: 'RC: 7380488', url: '' },
  ], note_title: '⏱️ Response Time', note: 'We aim to respond to all enquiries within 24 hours on business days. For urgent matters, please mention it in your message.' }, { background: 'light' }),
  S('cta', { eyebrow: "We're Here For You", heading: "Don't Wait — Start Your Journey Today", subheading: "Every great journey begins with a single step. Send us a message or book your free 30-minute consultation call and let's map out your path forward.", button_label: '📅 Book a Free Consultation', button_url: BOOK, button_style: 'gold', button2_label: 'View Our Services', button2_url: '/services', button2_style: 'outline' }, { background: 'gradient' }),
];

const li = (...x) => `<ul>${x.map((i) => `<li>${i}</li>`).join('')}</ul>`;
const PRIVACY_HTML = [
  '<p><strong>Last Updated: 2024 | Data Controller: PEAJEG Consults Limited | Contact: <a href="mailto:info@peajegconsults.com">info@peajegconsults.com</a></strong></p>',
  '<h2>1. Who We Are</h2><p>PEAJEG Consults Limited (referred to as "we", "us", or "our") is an educational and travel consulting company registered in Nigeria under the Corporate Affairs Commission (CAC) with Registration Number RC: 7380488. We take the privacy and security of your personal data seriously.</p>',
  `<h2>2. Data We Collect</h2><p>When you use our website or contact us, we may collect the following categories of personal data:</p>${li('Full name and contact details (email address, phone number)', 'Travel preferences and destination information', 'Purpose of travel and any relevant personal circumstances you share', 'IP address and browser information collected automatically via cookies')}`,
  `<h2>3. How We Use Your Data</h2><p>We use the personal data you provide to:</p>${li('Respond to your enquiries and provide consulting services', 'Process visa applications and travel arrangements on your behalf', 'Send you relevant updates, blog content, or service announcements (only with your consent)', 'Comply with our legal obligations under AML/CFT regulations as required by our SCUML certificate')}`,
  `<h2>4. Legal Basis for Processing</h2><p>We process your personal data on the following legal bases:</p>${li('<strong>Consent:</strong> You have given clear consent for us to process your data for the specific purpose stated', '<strong>Contractual necessity:</strong> Processing is necessary to deliver the consulting services you have requested', '<strong>Legal obligation:</strong> Processing is necessary to comply with applicable laws including AML/CFT regulations')}`,
  `<h2>5. Data Sharing</h2><p>We do not sell, rent, or trade your personal data to third parties. We may share your data with:</p>${li('Embassies and immigration authorities, where required as part of your visa application', 'Partner institutions (universities, airlines, hotels) strictly to fulfil your requested services', 'Regulatory authorities, where we are legally obligated to do so')}`,
  '<h2>6. Data Retention</h2><p>We retain your personal data only for as long as necessary to fulfil the purposes outlined in this Privacy Policy, or as required by applicable law. Enquiry data is typically retained for 12 months after your last interaction with us.</p>',
  `<h2>7. Your Rights</h2><p>You have the right to:</p>${li('Access the personal data we hold about you', 'Request correction of inaccurate data', 'Request erasure of your data (right to be forgotten)', 'Withdraw consent at any time, without affecting the lawfulness of prior processing', 'Lodge a complaint with the relevant data protection authority')}`,
  '<h2>8. Data Security</h2><p>We implement appropriate technical and organisational security measures to protect your personal data against unauthorised access, alteration, disclosure, or destruction.</p>',
  '<h2>9. Cookies</h2><p>Our website may use cookies to improve your browsing experience. You may disable cookies through your browser settings. Essential cookies required for the site to function cannot be disabled.</p>',
  '<h2>10. Contact Us About Privacy</h2><p>To exercise your rights or for any privacy-related questions, please contact us at: <a href="mailto:info@peajegconsults.com">info@peajegconsults.com</a></p>',
  '<p><em>PEAJEG Consults Limited reserves the right to update this Privacy Policy at any time. Changes will be posted on this page with an updated revision date.</em></p>',
].join('\n');

const PRIVACY = [
  S('page_header', { eyebrow: 'Data Protection', heading: 'Privacy Policy', subheading: 'PEAJEG Consults Limited is committed to protecting your personal data in accordance with applicable data protection regulations.', breadcrumbs: true }),
  S('rich_text', { body: PRIVACY_HTML }, { align: 'left', width: 'narrow' }),
];

// The previous website had no Terms page. This page is created as a DRAFT with a note for the
// business to supply its own terms — no legal text is invented.
const TERMS = [
  S('page_header', { heading: 'Terms & Conditions', breadcrumbs: true }),
  S('rich_text', { body: '<p><em>[Editor note: the previous website did not publish terms and conditions. Replace this text with PEAJEG Consults Limited\'s approved terms (for example, from your legal adviser) and then publish the page.]</em></p>' }, { align: 'left', width: 'narrow' }),
];

const PAGES = [
  { slug: 'home', title: 'Home', is_homepage: true, nav: '/', sections: HOME, seo_title: 'PEAJEG Consults – Study | Travel | Succeed', seo_description: 'PEAJEG Consults Limited — CAC registered (RC: 7380488) and SCUML compliant study abroad, visa advisory and travel consulting company in Nigeria.' },
  { slug: 'about', title: 'About Us', nav: '/about', sections: ABOUT, seo_description: 'PEAJEG Consults Limited is a premier study and travel consulting company — our story, mission, vision and core values.' },
  { slug: 'services', title: 'Our Services', nav: '/services', sections: SERVICES, seo_description: 'Study abroad, visa assistance, customised tour packages, flight booking, hotel reservation and airport pickup — end-to-end from PEAJEG Consults.' },
  { slug: 'testimonials', title: 'Client Testimonials', nav: '/testimonials', sections: TESTIMONIALS, seo_description: 'Real stories from PEAJEG Consults clients — visas approved, journeys unlocked.' },
  { slug: 'contact', title: 'Contact Us', nav: '/contact', sections: CONTACT, seo_description: 'Contact PEAJEG Consults — send us a message or book a free 30-minute consultation.' },
  { slug: 'privacy-policy', title: 'Privacy Policy', sections: PRIVACY, seo_description: 'How PEAJEG Consults Limited collects, uses and protects your personal data.' },
  { slug: 'terms', title: 'Terms & Conditions', sections: TERMS, draft: true, robots: 'noindex,follow' },
];

module.exports = {
  async up() {
    const m = require('../../models');
    const pageService = require('../../services/pageService');
    const header = await m.Menu.findOne({ where: { location: 'header' } });
    for (const def of PAGES) {
      if (await m.Page.findOne({ where: { slug: def.slug }, paranoid: false })) continue;
      const page = await m.Page.create({ title: def.title, slug: def.slug, status: 'draft', is_homepage: !!def.is_homepage, is_system: ['home', 'privacy-policy'].includes(def.slug), show_in_nav: !!def.nav, seo_title: def.seo_title || null, seo_description: def.seo_description || null, robots: def.robots || 'index,follow', has_unpublished_changes: true });
      let i = 0;
      for (const s of def.sections) await m.PageSection.create({ page_id: page.id, type: s.type, label: s.label, data: s.data, settings: s.settings, sort_order: i++ });
      if (!def.draft) await pageService.publish(page, null, { note: 'Imported from the previous website' });
      if (def.nav && header) await m.MenuItem.update({ css_class: `page-${page.id}` }, { where: { menu_id: header.id, url: def.nav } });
    }
  },
};
