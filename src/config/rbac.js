'use strict';
/** Granular permissions and default role grants. Super Administrator implicitly has every permission. */

const PERMISSIONS = [
  ['dashboard.view', 'View dashboard', 'General'],
  ['pages.view', 'View pages', 'Pages'],
  ['pages.create', 'Create & edit pages', 'Pages'],
  ['pages.publish', 'Publish / unpublish pages', 'Pages'],
  ['pages.delete', 'Delete pages', 'Pages'],
  ['sections.html', 'Use Custom HTML / embed sections', 'Pages'],
  ['blog.manage', 'Manage all blog posts & categories', 'Blog'],
  ['blog.author', 'Write own blog posts', 'Blog'],
  ['blog.publish', 'Publish blog posts', 'Blog'],
  ['media.manage', 'Upload & manage media', 'Media'],
  ['media.delete', 'Delete media', 'Media'],
  ['catalog.manage', 'Manage services, destinations, institutions', 'Content'],
  ['testimonials.manage', 'Manage testimonials, FAQs & team', 'Content'],
  ['menus.manage', 'Manage navigation menus', 'Appearance'],
  ['appearance.manage', 'Manage branding, theme, header & footer', 'Appearance'],
  ['settings.manage', 'Manage website settings & SEO', 'Settings'],
  ['scripts.manage', 'Add chat widgets, analytics & other scripts', 'Settings'],
  ['forms.manage', 'Build & edit forms', 'CRM'],
  ['enquiries.view', 'View enquiries & submissions', 'CRM'],
  ['enquiries.manage', 'Update, assign & annotate enquiries', 'CRM'],
  ['enquiries.delete', 'Delete enquiries', 'CRM'],
  ['enquiries.export', 'Export enquiries to CSV', 'CRM'],
  ['payments.view', 'View online payments & receipts', 'Payments'],
  ['payments.request', 'Send payment links to clients', 'Payments'],
  ['payments.manage', 'Manage fees, payment settings & refunds', 'Payments'],
  ['appointments.view', 'View consultation bookings', 'CRM'],
  ['appointments.manage', 'Confirm, cancel & manage bookings and booking settings', 'CRM'],
  ['resources.manage', 'Manage downloadable checklists & see who downloaded them', 'Content'],
  ['newsletter.manage', 'Manage blog email subscribers & subscription settings', 'Blog'],
  ['email.manage', 'Edit email templates & SMTP options', 'Notifications'],
  ['notifications.view', 'View notification history', 'Notifications'],
  ['analytics.view', 'View analytics & reports', 'Reports'],
  ['users.manage', 'Manage users', 'Users'],
  ['roles.manage', 'Manage roles & permissions', 'Users'],
  ['audit.view', 'View audit logs', 'Users'],
];

const ROLES = [
  { slug: 'super-admin', name: 'Super Administrator', description: 'Full, unrestricted access to everything.', perms: '*' },
  {
    slug: 'administrator', name: 'Administrator', description: 'Manages the website, CRM, bookings, payments, downloads, blog subscribers and scripts (no role editing).',
    perms: PERMISSIONS.map((p) => p[0]).filter((k) => !['roles.manage', 'sections.html'].includes(k)),
  },
  {
    slug: 'content-editor', name: 'Content Editor', description: 'Creates and publishes pages, blog posts and website content.',
    perms: ['dashboard.view', 'pages.view', 'pages.create', 'pages.publish', 'blog.manage', 'blog.author', 'blog.publish', 'media.manage',
      'catalog.manage', 'testimonials.manage', 'menus.manage', 'newsletter.manage', 'resources.manage'],
  },
  {
    slug: 'blog-author', name: 'Blog Author', description: 'Writes blog posts and submits them as drafts.',
    perms: ['dashboard.view', 'blog.author', 'media.manage'],
  },
  {
    slug: 'customer-support', name: 'Customer Support', description: 'Handles enquiries, the CRM, consultation bookings and payment links.',
    perms: ['dashboard.view', 'enquiries.view', 'enquiries.manage', 'newsletter.manage', 'payments.view', 'payments.request', 'appointments.view', 'appointments.manage'],
  },
];

module.exports = { PERMISSIONS, ROLES };
