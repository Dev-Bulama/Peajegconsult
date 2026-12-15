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
  ['scripts.manage', 'Manage header/footer scripts & integrations', 'Settings'],
  ['forms.manage', 'Build & edit forms', 'CRM'],
  ['enquiries.view', 'View enquiries & submissions', 'CRM'],
  ['enquiries.manage', 'Update, assign & annotate enquiries', 'CRM'],
  ['enquiries.delete', 'Delete enquiries', 'CRM'],
  ['enquiries.export', 'Export enquiries to CSV', 'CRM'],
  ['newsletter.manage', 'Manage newsletter subscribers', 'CRM'],
  ['chat.manage', 'Answer chats in the inbox', 'Chat'],
  ['chat.settings', 'Configure chat widget & providers', 'Chat'],
  ['plans.manage', 'Manage subscription plans', 'Commerce'],
  ['subscriptions.manage', 'View & manage subscriptions', 'Commerce'],
  ['payments.view', 'View payments & transactions', 'Commerce'],
  ['payments.settings', 'Configure payment gateway', 'Commerce'],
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
    slug: 'administrator', name: 'Administrator', description: 'Manages the website and business modules (no scripts or role editing).',
    perms: PERMISSIONS.map((p) => p[0]).filter((k) => !['scripts.manage', 'roles.manage', 'sections.html'].includes(k)),
  },
  {
    slug: 'content-editor', name: 'Content Editor', description: 'Creates and publishes pages, blog posts and website content.',
    perms: ['dashboard.view', 'pages.view', 'pages.create', 'pages.publish', 'blog.manage', 'blog.author', 'blog.publish', 'media.manage',
      'catalog.manage', 'testimonials.manage', 'menus.manage'],
  },
  {
    slug: 'blog-author', name: 'Blog Author', description: 'Writes blog posts and submits them as drafts.',
    perms: ['dashboard.view', 'blog.author', 'media.manage'],
  },
  {
    slug: 'customer-support', name: 'Customer Support', description: 'Handles enquiries, CRM and chat.',
    perms: ['dashboard.view', 'enquiries.view', 'enquiries.manage', 'chat.manage', 'newsletter.manage'],
  },
  {
    slug: 'finance-manager', name: 'Finance Manager', description: 'Manages plans, subscriptions and payments.',
    perms: ['dashboard.view', 'plans.manage', 'subscriptions.manage', 'payments.view', 'analytics.view'],
  },
];

module.exports = { PERMISSIONS, ROLES };
