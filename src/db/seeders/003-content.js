'use strict';
/**
 * Business content migrated verbatim from the existing static website (peajegconsults.com):
 * services, testimonials, destinations named on the site, the contact form, blog categories and
 * the six blog article titles/excerpts (which had no article bodies on the live site — they are
 * imported as DRAFTS so an editor can write and publish them; no article text is invented).
 */
const SCUML = 'https://scumlportal.efcc.gov.ng/view_general_status.php';
const p = (...paras) => paras.map((x) => `<p>${x}</p>`).join('\n');

const SERVICES = [
  {
    title: 'Study Abroad', slug: 'study-abroad', icon: '🎓', accent: 'blue', is_featured: true, cta_label: 'Start Your Study Journey', form: 'study-abroad-enquiry',
    summary: 'We have secured partnerships with international institutions in Europe and America to give you the best opportunities to learn in exciting destinations.',
    description: p('We care about giving you the best opportunities to learn in a new and exciting destination abroad — including the opportunity to work while studying. To ensure a stress-free study abroad experience, we have secured partnerships with several international institutions in Europe and America.',
      'Our study abroad consultants will assess your academic background, career goals, and financial capacity, then match you with the right programme and institution. We handle school applications, admission follow-ups, and pre-departure briefings so you arrive ready to thrive.'),
    features: ['🇬🇧 UK', '🇩🇪 Germany', '🇨🇿 Czech Republic', '🇺🇸 USA', '🇨🇦 Canada', '+ More Destinations'],
  },
  {
    title: 'Visa Assistance', slug: 'visa-assistance', icon: '🛂', accent: 'green', is_featured: true, cta_label: 'Speak With A Visa Consultant', form: 'visa-enquiry',
    summary: 'Dedicated visa advisory, document review, and timeline planning to maximise your approval chances and reduce stress.',
    description: p('We provide dedicated visa advisory, document review, and timeline planning to maximise your visa approval chances. Our consultants are well-versed in the requirements of embassies across Europe, North America, Asia, and beyond.',
      'From student visas and tourist visas to family reunification and work permits — we handle the paperwork, prepare you for interviews, and even file appeals if a refusal occurs. Our track record speaks for itself.'),
    features: ['📄 Document Review — We audit your documents for completeness and accuracy before submission.', '🗣️ Interview Preparation — Mock interview sessions and guidance to boost your confidence and readiness.', '⚖️ Refusal Appeals — We file compelling appeals on your behalf and advocate for your case.'],
  },
  {
    title: 'Customized Tour Packages', slug: 'customized-tour-packages', icon: '🏖️', accent: 'gold', is_featured: true, cta_label: 'Design Your Perfect Trip', form: 'tour-package-request',
    summary: 'Destination weddings, honeymoons, adventures, family tours — luxury escapes and cultural immersions designed around you.',
    description: p('At PEAJEG Consults, we bring you all the most mind-blowing places you could ever dream of and help you explore and enjoy paradise on earth. We provide our clients with specialised travel packages that suit individuals, couples, families, and groups.',
      'Be it destination weddings, honeymoons, adventures, solo or group tours — our tour packages offer luxury escapes and cultural immersions designed entirely around how you like to travel. Every detail, from accommodation to excursions, is handpicked for your comfort.'),
    features: ['💍 Destination Weddings', '💑 Honeymoons', '🏔️ Adventure Tours', '👨‍👩‍👧 Family Packages', '🧳 Group Travel'],
  },
  {
    title: 'Flight Booking', slug: 'flight-booking', icon: '✈️', accent: 'blue', cta_label: 'Get In Touch to Book Your Flight', form: 'flight-booking-request',
    summary: 'Access curated routes with trusted airlines. We find the best routes, pricing, and seats for your journey.',
    description: p('Access curated routes with trusted airlines. We will find the best routes, pricing, and seats for your journey — whether you are travelling economy, business, or first class.',
      'Our flight specialists compare options across multiple carriers to secure the most competitive fares without compromising on convenience or comfort. We handle multi-leg itineraries, layovers, and group bookings with ease.'),
    features: [],
  },
  {
    title: 'Hotel Reservation', slug: 'hotel-reservation', icon: '🏨', accent: 'green', cta_label: 'Reserve Your Accommodation', form: 'hotel-reservation-request',
    summary: 'Tell us where you are heading and we will secure the ideal accommodation at the best rates with VIP perks.',
    description: p('Just tell us where you are heading and we will secure the ideal accommodation at the best rates and with VIP perks wherever possible. From boutique guesthouses to five-star luxury hotels, we match your accommodation to your budget and travel style.',
      'Our hotel partnerships span major cities across Europe, North America, and beyond — giving you access to rates and room upgrades that are often unavailable to the general public.'),
    features: [],
  },
  {
    title: 'Airport Pickup', slug: 'airport-pickup', icon: '🚗', accent: 'gold', cta_label: 'Request Airport Pickup', form: 'airport-pickup-request',
    summary: 'On request, we will organise your pickup at the airport and drive you safely and comfortably to your destination.',
    description: p('On request, we will organise your pickup at the airport and drive you safely and comfortably to your destination. No more worrying about navigating an unfamiliar city after a long flight — our ground team will be waiting for you.',
      'This service is especially valued by our study abroad students arriving in a new country for the first time. A familiar, trusted face at the arrivals gate makes all the difference.'),
    features: [],
  },
];

const TESTIMONIALS = [
  { name: 'Victoria', subtitle: 'Nigerian Traveller', destination: 'Czech Republic', service: 'visa-assistance',
    short_quote: 'PEAJEG Consults prepared me thoroughly for my visa interview, stayed in touch and facilitated my pickup from the airport in Prague. I will give them a 10/10.',
    content: 'PEAJEG Consults prepared me thoroughly for my visa interview, stayed in touch throughout the entire process, and even facilitated my pickup from the airport when I arrived in Prague. The support did not end when the visa was approved — they saw me through to my destination. I will give them a 10/10 without hesitation.' },
  { name: 'Kennedy', subtitle: 'Nigerian Traveller', destination: 'Malta', service: 'visa-assistance',
    short_quote: 'PEAJEG Consults were true to their words. They provided me with every assistance that got my Visa approved. I will recommend them over and over again.',
    content: 'PEAJEG Consults were true to their words — every single promise they made was kept. They provided me with every assistance that led to my Visa being approved and ensured the process was as seamless as possible. The professionalism and commitment they showed is unmatched. I will recommend them over and over again to anyone seeking travel support.' },
  { name: 'Azeez', subtitle: 'Nigerian Student', destination: 'Czech Republic', service: 'study-abroad',
    short_quote: 'The Czech Embassy initially refused my student visa application. However, a friend referred me to PEAJEG Consults. They filed an appeal on my behalf, and my visa was finally approved.',
    content: 'The Czech Embassy initially refused my student visa application, which was devastating. However, a friend referred me to PEAJEG Consults and everything changed. They reviewed my case, identified the gaps in my initial application, filed a professional appeal on my behalf, and my visa was finally approved. I am now studying in Czech Republic. PEAJEG Consults gave me a second chance.' },
  { name: 'Chioma', subtitle: 'Nigerian Family Reunification', destination: 'Czech Republic', service: 'visa-assistance',
    short_quote: 'Our family reunification visa application process was seamless. PEAJEG Consults assisted with our documentation and prepared me thoroughly for the visa interview. I got my approval within 20 days.',
    content: 'Our family reunification visa application process was entirely seamless thanks to PEAJEG Consults. They assisted with every piece of documentation, leaving nothing to chance, and prepared me thoroughly for the visa interview. I received my approval within just 20 days and have since joined my husband in Czech Republic. This is a company that genuinely cares about outcomes.' },
];

// Destinations named on the live site (study destinations on the Services page, testimonial destinations,
// and the contact form's country list). Only names/flags are imported; descriptions are left for editors.
const DESTINATIONS = [
  ['Czech Republic', 'CZ', '🇨🇿', true], ['Malta', 'MT', '🇲🇹', true], ['United Kingdom', 'GB', '🇬🇧', true], ['Germany', 'DE', '🇩🇪', true],
  ['Canada', 'CA', '🇨🇦', true], ['United States of America', 'US', '🇺🇸', true], ['France', 'FR', '🇫🇷', false], ['Netherlands', 'NL', '🇳🇱', false],
  ['Portugal', 'PT', '🇵🇹', false], ['Italy', 'IT', '🇮🇹', false], ['Spain', 'ES', '🇪🇸', false], ['Australia', 'AU', '🇦🇺', false],
];
const STUDY_DESTINATIONS = ['United Kingdom', 'Germany', 'Czech Republic', 'United States of America', 'Canada'];

const COUNTRY_OPTIONS = ['Czech Republic', 'Malta', 'United Kingdom', 'Germany', 'Canada', 'United States of America', 'France', 'Netherlands', 'Portugal', 'Italy', 'Spain', 'Australia', 'Other (please specify in message)'];
const PURPOSE_OPTIONS = ['Study Abroad', 'Tourism / Leisure', 'Family Reunification', 'Relocation', 'Work / Employment', 'Destination Wedding / Honeymoon', 'Corporate Travel / Retreat', 'Other'];
const CONSENT = 'I have read and understood the Privacy Policy. I consent to PEAJEG Consults Limited processing my personal data to respond to my enquiry.';
const SUCCESS = 'Thank you! Your message has been received. We aim to respond to all enquiries within 24 hours on business days. Your reference number is shown below.';

const base = () => [
  { name: 'full_name', label: 'Full Name', type: 'text', required: true, width: 'half', maps_to: 'name' },
  { name: 'mobile', label: 'Mobile Number', type: 'phone', required: true, width: 'half', maps_to: 'phone' },
  { name: 'email', label: 'Email Address', type: 'email', required: true, width: 'full', maps_to: 'email' },
];
const consent = { name: 'consent', label: CONSENT, type: 'consent', required: true };
const msg = (label = 'Message', required = false) => ({ name: 'message', label, type: 'textarea', required, maps_to: 'message' });
const country = (label = 'Which Country Are You Planning For?', required = true) => ({ name: 'country', label, type: 'select', options: COUNTRY_OPTIONS, required, width: 'half', maps_to: 'destination', placeholder: 'Select a destination country…' });

const FORMS = [
  { slug: 'general-enquiry', name: 'Contact form', description: 'Fill out this web form and our representative will reach out to you as soon as possible.', submit_label: 'Send Message ✈️', fields: [
    ...base(), country(), { name: 'purpose', label: 'For What Purpose?', type: 'select', options: PURPOSE_OPTIONS, required: true, width: 'half', maps_to: 'service', placeholder: 'Select purpose of travel…' },
    msg('Message', true), consent] },
  { slug: 'study-abroad-enquiry', name: 'Study abroad enquiry', enquiry_type: 'study-abroad', submit_label: 'Start My Study Journey', fields: [
    ...base(), country('Preferred study destination'),
    { name: 'level', label: 'Level of study', type: 'select', options: ['Undergraduate', 'Postgraduate (Masters)', 'Doctorate (PhD)', 'Diploma / Certificate', 'Language course'], width: 'half' },
    { name: 'course', label: 'Course or field of interest', type: 'text', width: 'half' },
    { name: 'intake', label: 'Preferred intake', type: 'text', width: 'half', placeholder: 'e.g. September 2026' },
    { name: 'qualification', label: 'Highest qualification obtained', type: 'text', width: 'full' },
    { name: 'documents', label: 'Upload transcripts or CV (optional)', type: 'file', validation: { accept: 'document' }, help_text: 'PDF, Word or image. Max 10 MB. Files are stored privately.' },
    msg('Anything else we should know?'), consent] },
  { slug: 'visa-enquiry', name: 'Visa application request', enquiry_type: 'visa-assistance', submit_label: 'Request Visa Assistance', fields: [
    ...base(), country('Destination country'),
    { name: 'visa_type', label: 'Visa type', type: 'select', options: ['Student visa', 'Tourist / visit visa', 'Family reunification', 'Work permit', 'Business visa', 'Other'], required: true, width: 'half' },
    { name: 'previous_refusal', label: 'Have you been refused a visa before?', type: 'radio', options: ['No', 'Yes'], width: 'half' },
    { name: 'refusal_details', label: 'Tell us about the refusal (country, date, reason given)', type: 'textarea', condition: { field: 'previous_refusal', equals: 'Yes' } },
    { name: 'travel_date', label: 'Intended travel date', type: 'date', width: 'half' },
    { name: 'documents', label: 'Upload refusal letter or documents (optional)', type: 'file', validation: { accept: 'document' } },
    msg('Message'), consent] },
  { slug: 'flight-booking-request', name: 'Flight booking request', enquiry_type: 'flight-booking', submit_label: 'Request Flight Options', fields: [
    ...base(),
    { name: 'trip_type', label: 'Trip type', type: 'radio', options: ['Return', 'One way', 'Multi-city'], required: true },
    { name: 'from', label: 'Flying from', type: 'text', required: true, width: 'half' },
    { name: 'to', label: 'Flying to', type: 'text', required: true, width: 'half', maps_to: 'destination' },
    { name: 'depart', label: 'Departure date', type: 'date', required: true, width: 'half' },
    { name: 'return_date', label: 'Return date', type: 'date', width: 'half', condition: { field: 'trip_type', equals: 'Return' } },
    { name: 'passengers', label: 'Number of passengers', type: 'number', width: 'half', validation: { min: 1, max: 50 } },
    { name: 'cabin', label: 'Cabin class', type: 'select', options: ['Economy', 'Premium economy', 'Business', 'First'], width: 'half' },
    msg('Additional requests'), consent] },
  { slug: 'hotel-reservation-request', name: 'Hotel reservation request', enquiry_type: 'hotel-reservation', submit_label: 'Request Hotel Options', fields: [
    ...base(),
    { name: 'city', label: 'City / destination', type: 'text', required: true, width: 'half', maps_to: 'destination' },
    { name: 'guests', label: 'Number of guests', type: 'number', width: 'half', validation: { min: 1, max: 50 } },
    { name: 'check_in', label: 'Check-in date', type: 'date', required: true, width: 'half' },
    { name: 'check_out', label: 'Check-out date', type: 'date', required: true, width: 'half' },
    { name: 'budget', label: 'Budget per night', type: 'select', options: ['Budget', 'Mid-range', 'Luxury', 'Flexible'], width: 'half' },
    msg('Special requests'), consent] },
  { slug: 'tour-package-request', name: 'Tour package request', enquiry_type: 'customized-tour-packages', submit_label: 'Design My Trip', fields: [
    ...base(),
    { name: 'package_type', label: 'Type of trip', type: 'select', options: ['Destination Wedding', 'Honeymoon', 'Adventure Tour', 'Family Package', 'Group Travel', 'Solo Trip', 'Corporate Retreat'], required: true, width: 'half' },
    { name: 'destination', label: 'Destination(s) in mind', type: 'text', width: 'half', maps_to: 'destination' },
    { name: 'travel_dates', label: 'Preferred travel dates', type: 'text', width: 'half' },
    { name: 'travellers', label: 'Number of travellers', type: 'number', width: 'half', validation: { min: 1, max: 200 } },
    msg('Tell us about your dream trip'), consent] },
  { slug: 'airport-pickup-request', name: 'Airport pickup request', enquiry_type: 'airport-pickup', submit_label: 'Request Pickup', fields: [
    ...base(),
    { name: 'airport', label: 'Arrival airport', type: 'text', required: true, width: 'half', maps_to: 'destination' },
    { name: 'arrival', label: 'Arrival date', type: 'date', required: true, width: 'half' },
    { name: 'flight_number', label: 'Flight number', type: 'text', width: 'half' },
    { name: 'drop_off', label: 'Drop-off address', type: 'text', width: 'half' },
    msg('Notes'), consent] },
  { slug: 'consultation-booking', name: 'Consultation booking request', submit_label: 'Request a Consultation', description: 'Prefer to choose a time yourself? Use our online booking link instead.', fields: [
    ...base(),
    { name: 'purpose', label: 'What would you like to discuss?', type: 'select', options: PURPOSE_OPTIONS, required: true, width: 'half', maps_to: 'service' },
    { name: 'preferred_time', label: 'Preferred day and time', type: 'text', width: 'half' },
    { name: 'mode', label: 'Meeting preference', type: 'radio', options: ['Google Meet', 'Phone call', 'WhatsApp'] },
    msg('Message'), consent] },
];

const BLOG_CATEGORIES = [['Visa Tips', 'visa-tips'], ['Study Abroad', 'study-abroad'], ['Eco-Tourism', 'eco-tourism'], ['Family Travel', 'family-travel'], ['Visa Appeals', 'visa-appeals']];
const BLOG_DRAFTS = [
  ['How to Prepare for a Student Visa Interview', 'visa-tips', 'The visa interview is the most critical stage of your application. Our consultants share insider tips on what embassy officers look for and how to project confidence and credibility.'],
  ['Top Study Abroad Destinations for Nigerian Students', 'study-abroad', 'From Czech Republic to Malta, Germany to Canada — we break down the best countries for Nigerian students considering affordability, quality of education, and visa success rates.'],
  ['What Documents You Need Before Applying for a Visa', 'visa-tips', 'Missing even one document can derail a well-prepared visa application. This definitive checklist covers the essentials for student, tourist, and family reunification visa types.'],
  ['Why Eco-Conscious Travel Matters in 2025', 'eco-tourism', 'Sustainable tourism is no longer a niche choice — it is the responsible standard. Learn how PEAJEG integrates eco-consciousness into every package we design.'],
  ['How to Plan a Stress-Free Family Reunification Journey', 'family-travel', 'Family reunification visa processes can be emotionally complex. We walk you through every stage — from gathering documents to interview preparation — based on real client outcomes.'],
  ['Student Visa Appeal: What To Do After a Refusal', 'visa-appeals', 'A visa refusal is not the end of your journey. Our team has successfully overturned multiple refusals through well-structured appeals. Here is what you need to know and do next.'],
];
const DRAFT_NOTE = '<p><em>[Draft imported from the previous website — only the title and summary existed there. Write the full article, then publish.]</em></p>';

const EMAIL = (title, inner, cta) => `<h2 style="margin:0 0 12px">${title}</h2>${inner}${cta ? `<p style="margin:24px 0"><a href="${cta[1]}" style="background:#1A6FB5;color:#fff;padding:12px 22px;border-radius:8px;text-decoration:none;font-weight:600">${cta[0]}</a></p>` : ''}`;
const TEMPLATES = [
  ['enquiry.admin', 'New enquiry (staff alert)', 'New {{form_name}} — {{name}} ({{reference}})', EMAIL('New website enquiry', '<p>Reference: <strong>{{reference}}</strong></p>{{summary_html}}', ['Open in CRM', '{{admin_url}}']), ['form_name', 'reference', 'name', 'email', 'phone', 'summary_html', 'admin_url']],
  ['enquiry.customer', 'Enquiry received (to customer)', 'We received your enquiry — {{reference}}', EMAIL('Thank you, {{name}}!', '<p>We have received your enquiry and our representative will reach out to you as soon as possible. We aim to respond to all enquiries within 24 hours on business days.</p><p>Your reference number is <strong>{{reference}}</strong>. Please quote it if you contact us.</p><p>Here is a copy of what you sent:</p>{{summary_html}}'), ['name', 'reference', 'summary_html']],
  ['enquiry.status', 'Enquiry status update (to customer)', 'Update on your enquiry {{reference}}: {{status}}', EMAIL('Hello {{name}},', '<p>The status of your enquiry <strong>{{reference}}</strong> is now: <strong>{{status}}</strong>.</p><p>Reply to this email if you have any questions.</p>'), ['name', 'reference', 'status']],
  ['auth.password_reset', 'Password reset', 'Reset your {{site_name}} CMS password', EMAIL('Reset your password', '<p>Hi {{name}}, someone asked to reset the password for your CMS account. The link below is valid for 1 hour. If this wasn\'t you, ignore this email.</p>', ['Choose a new password', '{{reset_url}}']), ['name', 'reset_url']],
  ['newsletter.confirm', 'Confirm blog subscription', 'Please confirm your subscription to the {{site_name}} blog', EMAIL('Confirm your subscription', '<p>Hi {{name}}, thanks for subscribing to the {{site_name}} blog. Please confirm your email address so we can send you new articles.</p><p style="color:#8a95a3;font-size:13px">If you did not sign up, simply ignore this email: you will not be subscribed.</p>', ['Yes, subscribe me', '{{confirm_url}}']), ['name', 'confirm_url']],
  ['newsletter.welcome', 'Blog subscription confirmed', 'You are subscribed to the {{site_name}} blog', EMAIL('You are subscribed!', '<p>Hi {{name}}, you will now receive an email whenever we publish a new article on study abroad, visas and travel.</p>', ['Read the blog', '{{blog_url}}']) + '<p style="color:#8a95a3;font-size:12px">Changed your mind? <a href="{{unsubscribe_url}}" style="color:#8a95a3">Unsubscribe</a></p>', ['name', 'blog_url', 'unsubscribe_url']],
  ['blog.new_post', 'New blog post (to subscribers)', 'New on {{site_name}}: {{post_title}}', '{{post_image_html}}' + EMAIL('{{post_title}}', '<p>{{post_excerpt}}</p>', ['Read the article', '{{post_url}}']) + '<p style="color:#8a95a3;font-size:12px">You are receiving this because you subscribed to the {{site_name}} blog. <a href="{{unsubscribe_url}}" style="color:#8a95a3">Unsubscribe</a></p>', ['name', 'post_title', 'post_excerpt', 'post_url', 'post_image_html', 'author_name', 'unsubscribe_url']],
  ['payment.receipt', 'Payment receipt (to customer)', 'Payment received — {{amount}} ({{reference}})', EMAIL('Thank you, {{name}}!', '<p>We have received your payment. Please keep this email as your receipt.</p><table style="width:100%;border-collapse:collapse;font-size:14px"><tr><td style="padding:6px 0;color:#5b6b7b">Payment for</td><td style="padding:6px 0;text-align:right"><strong>{{description}}</strong></td></tr><tr><td style="padding:6px 0;color:#5b6b7b">Amount</td><td style="padding:6px 0;text-align:right"><strong>{{amount}}</strong></td></tr><tr><td style="padding:6px 0;color:#5b6b7b">Reference</td><td style="padding:6px 0;text-align:right">{{reference}}</td></tr><tr><td style="padding:6px 0;color:#5b6b7b">Date</td><td style="padding:6px 0;text-align:right">{{paid_at}}</td></tr><tr><td style="padding:6px 0;color:#5b6b7b">Paid with</td><td style="padding:6px 0;text-align:right">{{channel}}</td></tr></table><p>Our team will be in touch about the next steps.</p>', ['View receipt', '{{receipt_url}}']), ['name', 'amount', 'description', 'reference', 'paid_at', 'channel', 'receipt_url', 'enquiry_reference']],
  ['payment.staff', 'Payment received (staff alert)', 'Payment received: {{amount}} from {{name}}', EMAIL('New online payment', '<p><strong>{{name}}</strong> paid <strong>{{amount}}</strong> for <strong>{{description}}</strong>.</p><p>Email: {{email}}<br>Phone: {{phone}}<br>Enquiry: {{enquiry_reference}}<br>Paystack reference: {{reference}}<br>Paid: {{paid_at}} ({{channel}})</p>', ['Open in the CMS', '{{admin_url}}']), ['name', 'amount', 'description', 'reference', 'paid_at', 'channel', 'email', 'phone', 'enquiry_reference', 'admin_url']],
  ['payment.request', 'Payment link (to customer)', 'Payment request from {{site_name}}: {{description}}', EMAIL('Hello {{name}},', '<p>Please use the secure link below to pay <strong>{{amount}}</strong> for <strong>{{description}}</strong>. You can pay with your card, bank transfer or USSD through Paystack.</p><p style="color:#8a95a3;font-size:13px">This link expires on {{expires_at}}. If you have any questions, simply reply to this email.</p>', ['Pay {{amount}} securely', '{{pay_url}}']), ['name', 'amount', 'description', 'pay_url', 'expires_at']],
  ['booking.confirmed', 'Consultation booked (to client)', 'Your consultation with {{site_name}} is booked: {{when}}', EMAIL('Hello {{name}},', '<p>Your consultation is confirmed for <strong>{{when}}</strong> ({{timezone}} time).</p><p><strong>How:</strong> {{mode}}<br><strong>Topic:</strong> {{topic}}<br><strong>Booking reference:</strong> {{reference}}</p><p>A consultant will contact you at the time you chose on {{phone}}. <a href="{{calendar_url}}">Add it to your calendar</a>.</p><p style="color:#8a95a3;font-size:13px">Need to cancel? Use the button below so the time can be offered to someone else.</p>', ['Manage or cancel', '{{manage_url}}']), ['name', 'when', 'timezone', 'mode', 'topic', 'reference', 'phone', 'calendar_url', 'manage_url']],
  ['booking.pending_payment', 'Consultation held, payment needed (to client)', 'Complete your booking with {{site_name}}: {{when}}', EMAIL('Hello {{name}},', '<p>We are holding <strong>{{when}}</strong> ({{timezone}} time) for your consultation. Please pay the consultation fee of <strong>{{amount}}</strong> before {{hold_until}} to confirm it. Unpaid bookings are released after that.</p><p><strong>Booking reference:</strong> {{reference}}</p>', ['Pay {{amount}} and confirm', '{{pay_url}}']), ['name', 'when', 'timezone', 'amount', 'hold_until', 'reference', 'pay_url']],
  ['booking.staff', 'New consultation booking (staff alert)', 'New consultation booking: {{name}}, {{when}}', EMAIL('New consultation booking', '<p><strong>{{name}}</strong> ({{email}}, {{phone}}) booked <strong>{{when}}</strong> ({{timezone}}).</p><p><strong>How:</strong> {{mode}}<br><strong>Topic:</strong> {{topic}}<br><strong>Status:</strong> {{status}}</p><p>{{notes}}</p>', ['Open booking', '{{admin_url}}']), ['name', 'email', 'phone', 'when', 'timezone', 'mode', 'topic', 'status', 'notes', 'admin_url']],
  ['booking.reminder', 'Consultation reminder (to client)', 'Reminder: your consultation with {{site_name}} is on {{when}}', EMAIL('See you soon, {{name}}', '<p>This is a reminder of your consultation on <strong>{{when}}</strong> ({{timezone}} time) by <strong>{{mode}}</strong>.</p><p>Have your passport details, academic documents and any visa letters ready so we can make the most of the time.</p>', ['Manage or cancel', '{{manage_url}}']), ['name', 'when', 'timezone', 'mode', 'manage_url']],
  ['booking.cancelled', 'Consultation cancelled (to client)', 'Your consultation on {{when}} has been cancelled', EMAIL('Hello {{name}},', '<p>Your consultation on <strong>{{when}}</strong> ({{timezone}} time) has been cancelled. {{reason}}</p><p>You can book another time whenever you are ready.</p>', ['Book another time', '{{book_url}}']), ['name', 'when', 'timezone', 'reason', 'book_url']],
  ['resource.download', 'Free download link (to visitor)', 'Your download from {{site_name}}: {{title}}', EMAIL('Hello {{name}},', '<p>Thank you for your interest. Here is your copy of <strong>{{title}}</strong>. The link works for {{days}} days.</p><p>Questions about your study, visa or travel plans? Reply to this email or book a free consultation.</p>', ['Download {{title}}', '{{download_url}}']), ['name', 'title', 'days', 'download_url']],
  ['system.test', 'Test email', 'Test email from {{site_name}}', EMAIL('It works!', '<p>Hi {{name}}, this test email confirms that your SMTP settings are working.</p>'), ['name']],
];

module.exports = {
  TEMPLATES,
  async up() {
    const m = require('../../models');
    // Forms
    const formIds = {};
    for (const f of FORMS) {
      let form = await m.Form.findOne({ where: { slug: f.slug } });
      if (!form) {
        form = await m.Form.create({ name: f.name, slug: f.slug, description: f.description || null, submit_label: f.submit_label, success_message: SUCCESS, enquiry_type: f.enquiry_type || null, create_enquiry: true, status: 'active' });
        let i = 0;
        for (const fd of f.fields) await m.FormField.create({ form_id: form.id, width: 'full', ...fd, sort_order: i++ });
      }
      formIds[f.slug] = form.id;
    }
    // Services
    const svcIds = {};
    let order = 0;
    for (const s of SERVICES) {
      const { form, ...data } = s;
      const [row] = await m.Service.findOrCreate({ where: { slug: s.slug }, defaults: { ...data, cta_url: '#enquire', form_id: formIds[form], sort_order: order, status: 'published', pricing_type: 'enquiry' } });
      svcIds[s.slug] = row.id;
      order += 1;
    }
    // Testimonials
    if (!(await m.Testimonial.count())) {
      let i = 0;
      for (const t of TESTIMONIALS) await m.Testimonial.create({ ...t, service: undefined, service_id: svcIds[t.service] || null, rating: 5, score_label: '10/10', is_featured: true, sort_order: i++, status: 'published' });
    }
    // Destinations
    let d = 0;
    for (const [name, code, flag, featured] of DESTINATIONS) {
      const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
      const [dest, created] = await m.Destination.findOrCreate({ where: { slug }, defaults: { name, slug, country_code: code, flag, is_featured: featured, sort_order: d++, status: 'published' } });
      if (created) {
        const svc = [svcIds['visa-assistance'], svcIds['flight-booking'], svcIds['hotel-reservation']];
        if (STUDY_DESTINATIONS.includes(name)) svc.unshift(svcIds['study-abroad']);
        await dest.setServices(svc.filter(Boolean));
      }
    }
    // Blog categories + draft posts (titles/excerpts from the old blog page)
    const catIds = {};
    let c = 0;
    for (const [name, slug] of BLOG_CATEGORIES) { const [cat] = await m.BlogCategory.findOrCreate({ where: { slug }, defaults: { name, slug, sort_order: c++ } }); catIds[slug] = cat.id; }
    for (const [title, cat, excerpt] of BLOG_DRAFTS) {
      const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
      await m.BlogPost.findOrCreate({ where: { slug }, defaults: { title, slug, excerpt, content: `<p>${excerpt}</p>${DRAFT_NOTE}`, category_id: catIds[cat], status: 'draft' }, paranoid: false });
    }
    // Email templates
    for (const [key, name, subject, body, variables] of TEMPLATES) {
      await m.EmailTemplate.findOrCreate({ where: { key }, defaults: { key, name, subject, body, variables } });
    }
    // Existing chat widget from the live site (SkillyChat), imported as-is so behaviour is unchanged after migration.
    if (!(await m.ScriptIntegration.count())) {
      await m.ScriptIntegration.create({ name: 'SkillyChat chatbot (from previous website)', provider: 'chat_widget', placement: 'body_end', is_enabled: true, sort_order: 0,
        code: '<script src="https://skillychat.com.ng/widget.js" data-chatbot-id="2846c370-095b-453b-8565-279bec324b34" data-api-url="https://skillychat.com.ng/api/chatbot"></script>' });
    }
  },
  SCUML,
};
