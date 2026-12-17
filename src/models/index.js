'use strict';
const { DataTypes, Model, Op } = require('sequelize');
const sequelize = require('../config/database');
const schema = require('../db/schema-v1');
const paymentsSchema = require('../db/schema-003-payments');
const growthSchema = require('../db/schema-004-growth');

// table name -> model name
const MODEL_NAMES = {
  roles: 'Role', permissions: 'Permission', role_permissions: 'RolePermission', users: 'User', user_roles: 'UserRole',
  password_resets: 'PasswordReset', sessions: 'Session', media: 'Media', website_settings: 'Setting', menus: 'Menu',
  menu_items: 'MenuItem', pages: 'Page', page_versions: 'PageVersion', page_sections: 'PageSection',
  blog_categories: 'BlogCategory', blog_tags: 'BlogTag', blog_posts: 'BlogPost', blog_post_tags: 'BlogPostTag',
  forms: 'Form', form_fields: 'FormField', services: 'Service', destinations: 'Destination',
  destination_services: 'DestinationService', institutions: 'Institution', testimonials: 'Testimonial', faqs: 'Faq',
  team_members: 'TeamMember', customers: 'Customer', form_submissions: 'FormSubmission', enquiries: 'Enquiry',
  enquiry_notes: 'EnquiryNote', newsletter_subscribers: 'NewsletterSubscriber', email_templates: 'EmailTemplate',
  notifications: 'Notification', script_integrations: 'ScriptIntegration', audit_logs: 'AuditLog',
  analytics_events: 'AnalyticsEvent',
  payment_items: 'PaymentItem', payment_requests: 'PaymentRequest', payments: 'Payment', payment_webhooks: 'PaymentWebhook',
  resources: 'Resource', resource_downloads: 'ResourceDownload', appointments: 'Appointment',
};

const db = { sequelize, Op };

const growth = growthSchema(DataTypes);
const allTables = [...schema(DataTypes), ...paymentsSchema(DataTypes), ...growth.tables]
  .map(([table, attrs, opts]) => [table, growth.columns[table] ? { ...attrs, ...growth.columns[table] } : attrs, opts]);
for (const [table, attrs] of allTables) {
  const modelName = MODEL_NAMES[table];
  const hasUpdated = !!attrs.updated_at;
  const hasCreated = !!attrs.created_at;
  const paranoid = !!attrs.deleted_at;
  const attributes = {};
  for (const [k, v] of Object.entries(attrs)) {
    if (['created_at', 'updated_at', 'deleted_at'].includes(k)) continue;
    const copy = { ...v };
    delete copy.references; delete copy.onDelete; delete copy.onUpdate; // associations define FKs
    attributes[k] = copy;
  }
  class M extends Model {}
  Object.defineProperty(M, 'name', { value: modelName });
  M.init(attributes, {
    sequelize,
    modelName,
    tableName: table,
    underscored: true,
    timestamps: hasCreated,
    createdAt: hasCreated ? 'created_at' : false,
    updatedAt: hasUpdated ? 'updated_at' : false,
    paranoid,
    deletedAt: paranoid ? 'deleted_at' : undefined,
  });
  db[modelName] = M;
}

const {
  Role, Permission, RolePermission, User, UserRole, PasswordReset, Media, Menu, MenuItem, Page, PageVersion, PageSection,
  BlogCategory, BlogTag, BlogPost, BlogPostTag, Form, FormField, Service, Destination, DestinationService, Institution,
  Testimonial, TeamMember, Customer, FormSubmission, Enquiry, EnquiryNote, Notification, ScriptIntegration, AuditLog,
  PaymentItem, PaymentRequest, Payment, Resource, ResourceDownload, Appointment,
} = db;

// ── RBAC
Role.belongsToMany(Permission, { through: RolePermission, foreignKey: 'role_id', otherKey: 'permission_id', as: 'permissions' });
Permission.belongsToMany(Role, { through: RolePermission, foreignKey: 'permission_id', otherKey: 'role_id', as: 'roles' });
User.belongsToMany(Role, { through: UserRole, foreignKey: 'user_id', otherKey: 'role_id', as: 'roles' });
Role.belongsToMany(User, { through: UserRole, foreignKey: 'role_id', otherKey: 'user_id', as: 'users' });
User.belongsTo(Media, { foreignKey: 'avatar_media_id', as: 'avatar', constraints: false });
PasswordReset.belongsTo(User, { foreignKey: 'user_id', as: 'user' });

// ── Media
Media.belongsTo(User, { foreignKey: 'uploaded_by', as: 'uploader', constraints: false });

// ── Menus
Menu.hasMany(MenuItem, { foreignKey: 'menu_id', as: 'items' });
MenuItem.belongsTo(Menu, { foreignKey: 'menu_id', as: 'menu' });
MenuItem.hasMany(MenuItem, { foreignKey: 'parent_id', as: 'children' });
MenuItem.belongsTo(MenuItem, { foreignKey: 'parent_id', as: 'parent' });

// ── Pages
Page.hasMany(PageSection, { foreignKey: 'page_id', as: 'sections' });
PageSection.belongsTo(Page, { foreignKey: 'page_id', as: 'page' });
Page.hasMany(PageVersion, { foreignKey: 'page_id', as: 'versions' });
PageVersion.belongsTo(Page, { foreignKey: 'page_id', as: 'page' });
Page.belongsTo(PageVersion, { foreignKey: 'published_version_id', as: 'publishedVersion', constraints: false });
PageVersion.belongsTo(User, { foreignKey: 'created_by', as: 'creator', constraints: false });
Page.belongsTo(Media, { foreignKey: 'featured_image_id', as: 'featuredImage', constraints: false });
Page.belongsTo(Media, { foreignKey: 'og_image_id', as: 'ogImage', constraints: false });
Page.belongsTo(User, { foreignKey: 'author_id', as: 'author', constraints: false });
Page.belongsTo(User, { foreignKey: 'updated_by', as: 'editor', constraints: false });

// ── Blog
BlogPost.belongsTo(BlogCategory, { foreignKey: 'category_id', as: 'category' });
BlogCategory.hasMany(BlogPost, { foreignKey: 'category_id', as: 'posts' });
BlogPost.belongsTo(User, { foreignKey: 'author_id', as: 'author' });
BlogPost.belongsTo(Media, { foreignKey: 'featured_image_id', as: 'featuredImage', constraints: false });
BlogPost.belongsTo(Media, { foreignKey: 'og_image_id', as: 'ogImage', constraints: false });
BlogPost.belongsToMany(BlogTag, { through: BlogPostTag, foreignKey: 'post_id', otherKey: 'tag_id', as: 'tags' });
BlogTag.belongsToMany(BlogPost, { through: BlogPostTag, foreignKey: 'tag_id', otherKey: 'post_id', as: 'posts' });

// ── Forms
Form.hasMany(FormField, { foreignKey: 'form_id', as: 'fields' });
FormField.belongsTo(Form, { foreignKey: 'form_id', as: 'form' });
Form.hasMany(FormSubmission, { foreignKey: 'form_id', as: 'submissions' });
FormSubmission.belongsTo(Form, { foreignKey: 'form_id', as: 'form' });
FormSubmission.belongsTo(Customer, { foreignKey: 'customer_id', as: 'customer' });

// ── Catalogue
Service.belongsTo(Media, { foreignKey: 'image_id', as: 'image', constraints: false });
Service.belongsTo(Media, { foreignKey: 'og_image_id', as: 'ogImage', constraints: false });
Service.belongsTo(Form, { foreignKey: 'form_id', as: 'form' });
Destination.belongsTo(Media, { foreignKey: 'image_id', as: 'image', constraints: false });
Destination.belongsTo(Media, { foreignKey: 'og_image_id', as: 'ogImage', constraints: false });
Destination.belongsToMany(Service, { through: DestinationService, foreignKey: 'destination_id', otherKey: 'service_id', as: 'services' });
Service.belongsToMany(Destination, { through: DestinationService, foreignKey: 'service_id', otherKey: 'destination_id', as: 'destinations' });
Destination.hasMany(Institution, { foreignKey: 'destination_id', as: 'institutions' });
Institution.belongsTo(Destination, { foreignKey: 'destination_id', as: 'destination' });
Institution.belongsTo(Media, { foreignKey: 'logo_id', as: 'logo', constraints: false });
Institution.belongsTo(Media, { foreignKey: 'og_image_id', as: 'ogImage', constraints: false });
Testimonial.belongsTo(Media, { foreignKey: 'avatar_id', as: 'avatar', constraints: false });
Testimonial.belongsTo(Service, { foreignKey: 'service_id', as: 'service' });
TeamMember.belongsTo(Media, { foreignKey: 'photo_id', as: 'photo', constraints: false });

// ── CRM
Customer.hasMany(Enquiry, { foreignKey: 'customer_id', as: 'enquiries' });
Enquiry.belongsTo(Customer, { foreignKey: 'customer_id', as: 'customer' });
Enquiry.belongsTo(Service, { foreignKey: 'service_id', as: 'service' });
Enquiry.belongsTo(User, { foreignKey: 'assigned_to', as: 'assignee' });
Enquiry.belongsTo(FormSubmission, { foreignKey: 'form_submission_id', as: 'submission' });
Enquiry.hasMany(EnquiryNote, { foreignKey: 'enquiry_id', as: 'notes' });
EnquiryNote.belongsTo(Enquiry, { foreignKey: 'enquiry_id', as: 'enquiry' });
EnquiryNote.belongsTo(User, { foreignKey: 'user_id', as: 'user' });

// ── Growth: downloads and bookings
Resource.belongsTo(Media, { foreignKey: 'file_id', as: 'file', constraints: false });
Resource.belongsTo(Media, { foreignKey: 'image_id', as: 'image', constraints: false });
Resource.belongsTo(Destination, { foreignKey: 'destination_id', as: 'destination' });
Destination.hasMany(Resource, { foreignKey: 'destination_id', as: 'resources' });
ResourceDownload.belongsTo(Resource, { foreignKey: 'resource_id', as: 'resource' });
ResourceDownload.belongsTo(Customer, { foreignKey: 'customer_id', as: 'customer' });
ResourceDownload.belongsTo(Enquiry, { foreignKey: 'enquiry_id', as: 'enquiry' });
Resource.hasMany(ResourceDownload, { foreignKey: 'resource_id', as: 'downloads' });
Appointment.belongsTo(Customer, { foreignKey: 'customer_id', as: 'customer' });
Appointment.belongsTo(Enquiry, { foreignKey: 'enquiry_id', as: 'enquiry' });
Appointment.belongsTo(Service, { foreignKey: 'service_id', as: 'service' });
Appointment.belongsTo(PaymentRequest, { foreignKey: 'payment_request_id', as: 'paymentRequest' });
Enquiry.hasMany(Appointment, { foreignKey: 'enquiry_id', as: 'appointments' });
Testimonial.belongsTo(Media, { foreignKey: 'proof_image_id', as: 'proofImage', constraints: false });

// ── Payments
PaymentItem.belongsTo(Service, { foreignKey: 'service_id', as: 'service' });
Service.hasMany(PaymentItem, { foreignKey: 'service_id', as: 'paymentItems' });
PaymentRequest.belongsTo(Enquiry, { foreignKey: 'enquiry_id', as: 'enquiry' });
PaymentRequest.belongsTo(Customer, { foreignKey: 'customer_id', as: 'customer' });
PaymentRequest.belongsTo(PaymentItem, { foreignKey: 'payment_item_id', as: 'item' });
PaymentRequest.belongsTo(User, { foreignKey: 'created_by', as: 'creator' });
Enquiry.hasMany(PaymentRequest, { foreignKey: 'enquiry_id', as: 'paymentRequests' });
Payment.belongsTo(PaymentItem, { foreignKey: 'payment_item_id', as: 'item' });
Payment.belongsTo(PaymentRequest, { foreignKey: 'payment_request_id', as: 'request' });
Payment.belongsTo(Enquiry, { foreignKey: 'enquiry_id', as: 'enquiry' });
Payment.belongsTo(Customer, { foreignKey: 'customer_id', as: 'customer' });
Payment.belongsTo(Service, { foreignKey: 'service_id', as: 'service' });
Enquiry.hasMany(Payment, { foreignKey: 'enquiry_id', as: 'payments' });
Customer.hasMany(Payment, { foreignKey: 'customer_id', as: 'payments' });

// ── System
Notification.belongsTo(User, { foreignKey: 'user_id', as: 'user' });
ScriptIntegration.belongsTo(User, { foreignKey: 'created_by', as: 'creator' });
AuditLog.belongsTo(User, { foreignKey: 'user_id', as: 'user' });

// ── Helpers on User
User.prototype.toSafeJSON = function toSafeJSON() {
  const { password_hash, two_factor_secret, ...rest } = this.get({ plain: true });
  return rest;
};

module.exports = db;
