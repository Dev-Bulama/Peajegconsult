'use strict';
/**
 * FROZEN schema snapshot for migration 001 (initial schema).
 *
 * Both the initial migration and the Sequelize models are built from this file so the
 * two never drift on day one. Future schema changes MUST be made with a NEW migration
 * file in src/db/migrations (and the matching model attribute added in src/models),
 * never by editing this file once it has been deployed to production.
 */

module.exports = function schema(DataTypes) {
  const id = { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true };
  const fk = (table, opts = {}) => ({
    type: DataTypes.INTEGER.UNSIGNED,
    allowNull: opts.allowNull !== undefined ? opts.allowNull : true,
    references: { model: table, key: 'id' },
    onDelete: opts.onDelete || 'SET NULL',
    onUpdate: 'CASCADE',
  });
  const str = (len = 255, allowNull = true, defaultValue) => {
    const d = { type: DataTypes.STRING(len), allowNull };
    if (defaultValue !== undefined) d.defaultValue = defaultValue;
    return d;
  };
  const text = (allowNull = true) => ({ type: DataTypes.TEXT, allowNull });
  const longtext = () => ({ type: DataTypes.TEXT('long'), allowNull: true });
  const bool = (defaultValue = false) => ({ type: DataTypes.BOOLEAN, allowNull: false, defaultValue });
  const int = (defaultValue = 0) => ({ type: DataTypes.INTEGER, allowNull: false, defaultValue });
  const date = () => ({ type: DataTypes.DATE, allowNull: true });
  const json = () => ({ type: DataTypes.JSON, allowNull: true });
  const enumOf = (values, defaultValue) => ({ type: DataTypes.ENUM(...values), allowNull: false, defaultValue });
  const timestamps = {
    created_at: { type: DataTypes.DATE, allowNull: false },
    updated_at: { type: DataTypes.DATE, allowNull: false },
  };
  const createdOnly = { created_at: { type: DataTypes.DATE, allowNull: false } };
  const soft = { deleted_at: date() };
  const seo = {
    seo_title: str(255),
    seo_description: str(500),
    canonical_url: str(500),
    og_title: str(255),
    og_description: str(500),
    og_image_id: fk('media'),
    robots: str(60, false, 'index,follow'),
  };
  const PUBLISH = ['draft', 'published'];

  // Ordered: referenced tables come first.
  return [
    ['roles', {
      id, name: str(100, false), slug: str(100, false), description: str(255), is_system: bool(false), ...timestamps,
    }, { indexes: [{ unique: true, fields: ['slug'] }] }],

    ['permissions', {
      id, key: str(100, false), label: str(255, false), group: str(100, false, 'general'), description: str(255), ...timestamps,
    }, { indexes: [{ unique: true, fields: ['key'] }] }],

    ['role_permissions', {
      role_id: { ...fk('roles', { allowNull: false, onDelete: 'CASCADE' }), primaryKey: true },
      permission_id: { ...fk('permissions', { allowNull: false, onDelete: 'CASCADE' }), primaryKey: true },
      ...createdOnly,
    }],

    ['users', {
      id,
      name: str(150, false),
      email: str(191, false),
      password_hash: str(255, false),
      slug: str(191),
      bio: text(),
      avatar_media_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
      phone: str(50),
      status: enumOf(['active', 'disabled'], 'active'),
      last_login_at: date(),
      last_login_ip: str(64),
      failed_login_count: int(0),
      locked_until: date(),
      two_factor_secret: str(255),
      two_factor_enabled: bool(false),
      password_changed_at: date(),
      ...timestamps,
      ...soft,
    }, { indexes: [{ unique: true, fields: ['email'] }, { unique: true, fields: ['slug'] }] }],

    ['user_roles', {
      user_id: { ...fk('users', { allowNull: false, onDelete: 'CASCADE' }), primaryKey: true },
      role_id: { ...fk('roles', { allowNull: false, onDelete: 'CASCADE' }), primaryKey: true },
      ...createdOnly,
    }],

    ['password_resets', {
      id, user_id: fk('users', { allowNull: false, onDelete: 'CASCADE' }), token_hash: str(128, false),
      expires_at: { type: DataTypes.DATE, allowNull: false }, used_at: date(), ...createdOnly,
    }, { indexes: [{ fields: ['token_hash'] }] }],

    ['sessions', {
      sid: { type: DataTypes.STRING(64), primaryKey: true },
      expires: date(),
      data: { type: DataTypes.TEXT('medium'), allowNull: true },
      ...timestamps,
    }, { indexes: [{ fields: ['expires'] }] }],

    ['media', {
      id,
      filename: str(255, false),
      original_name: str(255, false),
      title: str(255),
      mime_type: str(120, false),
      extension: str(16, false),
      kind: enumOf(['image', 'video', 'document', 'other'], 'other'),
      size: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, defaultValue: 0 },
      width: { type: DataTypes.INTEGER, allowNull: true },
      height: { type: DataTypes.INTEGER, allowNull: true },
      path: str(500, false),
      variants: json(),
      alt_text: str(255),
      description: text(),
      visibility: enumOf(['public', 'private'], 'public'),
      uploaded_by: fk('users'),
      ...timestamps,
      ...soft,
    }, { indexes: [{ fields: ['kind'] }, { fields: ['visibility'] }, { fields: ['created_at'] }] }],

    ['website_settings', {
      id, group: str(60, false, 'general'), key: str(120, false), value: json(), ...timestamps,
    }, { indexes: [{ unique: true, fields: ['key'] }, { fields: ['group'] }] }],

    ['menus', {
      id, name: str(120, false), location: str(60, false), ...timestamps,
    }, { indexes: [{ unique: true, fields: ['location'] }] }],

    ['menu_items', {
      id,
      menu_id: fk('menus', { allowNull: false, onDelete: 'CASCADE' }),
      parent_id: fk('menu_items', { onDelete: 'CASCADE' }),
      label: str(150, false),
      url: str(500, false, '#'),
      target: enumOf(['_self', '_blank'], '_self'),
      is_hidden: bool(false),
      sort_order: int(0),
      css_class: str(120),
      ...timestamps,
    }, { indexes: [{ fields: ['menu_id', 'sort_order'] }] }],

    ['pages', {
      id,
      title: str(255, false),
      slug: str(191, false),
      status: enumOf(['draft', 'published', 'scheduled'], 'draft'),
      published_at: date(),
      template: str(40, false, 'default'),
      visibility: enumOf(['public', 'private', 'password'], 'public'),
      password_hash: str(255),
      excerpt: str(500),
      featured_image_id: fk('media'),
      show_in_nav: bool(false),
      is_homepage: bool(false),
      is_system: bool(false),
      has_unpublished_changes: bool(false),
      published_version_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
      author_id: fk('users'),
      updated_by: fk('users'),
      ...seo,
      ...timestamps,
      ...soft,
    }, { indexes: [{ unique: true, fields: ['slug'] }, { fields: ['status', 'published_at'] }] }],

    ['page_versions', {
      id,
      page_id: fk('pages', { allowNull: false, onDelete: 'CASCADE' }),
      version_number: int(1),
      snapshot: { type: DataTypes.JSON, allowNull: false },
      note: str(255),
      created_by: fk('users'),
      ...createdOnly,
    }, { indexes: [{ fields: ['page_id', 'version_number'] }] }],

    ['page_sections', {
      id,
      page_id: fk('pages', { allowNull: false, onDelete: 'CASCADE' }),
      type: str(60, false),
      label: str(150),
      data: json(),
      settings: json(),
      is_hidden: bool(false),
      sort_order: int(0),
      ...timestamps,
    }, { indexes: [{ fields: ['page_id', 'sort_order'] }] }],

    ['blog_categories', {
      id, name: str(150, false), slug: str(191, false), description: text(), seo_title: str(255), seo_description: str(500), sort_order: int(0), ...timestamps,
    }, { indexes: [{ unique: true, fields: ['slug'] }] }],

    ['blog_tags', {
      id, name: str(100, false), slug: str(191, false), ...timestamps,
    }, { indexes: [{ unique: true, fields: ['slug'] }] }],

    ['blog_posts', {
      id,
      title: str(255, false),
      slug: str(191, false),
      excerpt: str(600),
      content: longtext(),
      featured_image_id: fk('media'),
      gallery: json(),
      category_id: fk('blog_categories'),
      author_id: fk('users'),
      status: enumOf(['draft', 'published', 'scheduled'], 'draft'),
      published_at: date(),
      is_featured: bool(false),
      reading_time: { type: DataTypes.INTEGER, allowNull: true },
      show_related: bool(true),
      view_count: int(0),
      ...seo,
      ...timestamps,
      ...soft,
    }, { indexes: [{ unique: true, fields: ['slug'] }, { fields: ['status', 'published_at'] }, { fields: ['category_id'] }] }],

    ['blog_post_tags', {
      post_id: { ...fk('blog_posts', { allowNull: false, onDelete: 'CASCADE' }), primaryKey: true },
      tag_id: { ...fk('blog_tags', { allowNull: false, onDelete: 'CASCADE' }), primaryKey: true },
      ...createdOnly,
    }],

    ['forms', {
      id,
      name: str(150, false),
      slug: str(191, false),
      description: text(),
      submit_label: str(100, false, 'Submit'),
      success_message: text(),
      notify_emails: str(500),
      enquiry_type: str(100),
      create_enquiry: bool(true),
      status: enumOf(['active', 'inactive'], 'active'),
      ...timestamps,
    }, { indexes: [{ unique: true, fields: ['slug'] }] }],

    ['form_fields', {
      id,
      form_id: fk('forms', { allowNull: false, onDelete: 'CASCADE' }),
      name: str(100, false),
      label: str(255, false),
      type: str(30, false, 'text'),
      placeholder: str(255),
      help_text: str(500),
      options: json(),
      required: bool(false),
      validation: json(),
      condition: json(),
      width: enumOf(['full', 'half'], 'full'),
      maps_to: str(40),
      sort_order: int(0),
      ...timestamps,
    }, { indexes: [{ fields: ['form_id', 'sort_order'] }] }],

    ['services', {
      id,
      title: str(191, false),
      slug: str(191, false),
      icon: str(50),
      accent: str(20, false, 'blue'),
      summary: text(),
      description: longtext(),
      image_id: fk('media'),
      features: json(),
      faqs: json(),
      pricing_type: enumOf(['enquiry', 'fixed', 'from'], 'enquiry'),
      price: { type: DataTypes.DECIMAL(12, 2), allowNull: true },
      currency: str(3, false, 'NGN'),
      cta_label: str(100),
      cta_url: str(500),
      form_id: fk('forms'),
      sort_order: int(0),
      is_featured: bool(false),
      status: enumOf(PUBLISH, 'published'),
      ...seo,
      ...timestamps,
      ...soft,
    }, { indexes: [{ unique: true, fields: ['slug'] }, { fields: ['status', 'sort_order'] }] }],

    ['destinations', {
      id,
      name: str(150, false),
      slug: str(191, false),
      country_code: str(2),
      flag: str(16),
      image_id: fk('media'),
      summary: text(),
      description: longtext(),
      study_info: longtext(),
      travel_info: longtext(),
      visa_info: longtext(),
      requirements: longtext(),
      faqs: json(),
      sort_order: int(0),
      is_featured: bool(false),
      status: enumOf(PUBLISH, 'published'),
      ...seo,
      ...timestamps,
      ...soft,
    }, { indexes: [{ unique: true, fields: ['slug'] }] }],

    ['destination_services', {
      destination_id: { ...fk('destinations', { allowNull: false, onDelete: 'CASCADE' }), primaryKey: true },
      service_id: { ...fk('services', { allowNull: false, onDelete: 'CASCADE' }), primaryKey: true },
      ...createdOnly,
    }],

    ['institutions', {
      id,
      name: str(191, false),
      slug: str(191, false),
      destination_id: fk('destinations'),
      city: str(150),
      logo_id: fk('media'),
      website: str(500),
      description: longtext(),
      programmes: longtext(),
      admission_info: longtext(),
      enquiry_url: str(500),
      is_featured: bool(false),
      sort_order: int(0),
      status: enumOf(PUBLISH, 'published'),
      ...seo,
      ...timestamps,
      ...soft,
    }, { indexes: [{ unique: true, fields: ['slug'] }] }],

    ['testimonials', {
      id,
      name: str(150, false),
      subtitle: str(150),
      destination: str(150),
      short_quote: text(),
      content: text(false),
      rating: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 5 },
      score_label: str(30),
      avatar_id: fk('media'),
      service_id: fk('services'),
      is_featured: bool(false),
      sort_order: int(0),
      status: enumOf(PUBLISH, 'published'),
      ...timestamps,
    }],

    ['faqs', {
      id, question: str(500, false), answer: text(false), category: str(100), sort_order: int(0), status: enumOf(PUBLISH, 'published'), ...timestamps,
    }],

    ['team_members', {
      id, name: str(150, false), position: str(150), bio: text(), photo_id: fk('media'), email: str(191), linkedin_url: str(500),
      sort_order: int(0), status: enumOf(PUBLISH, 'published'), ...timestamps,
    }],

    ['customers', {
      id, name: str(191), email: str(191), phone: str(60), country: str(100), notes: text(), ...timestamps,
    }, { indexes: [{ fields: ['email'] }] }],

    ['form_submissions', {
      id,
      form_id: fk('forms'),
      customer_id: fk('customers'),
      data: json(),
      files: json(),
      page_url: str(500),
      ip_hash: str(64),
      user_agent: str(500),
      ...createdOnly,
    }, { indexes: [{ fields: ['form_id', 'created_at'] }] }],

    ['enquiries', {
      id,
      reference: str(32, false),
      customer_id: fk('customers'),
      form_submission_id: fk('form_submissions'),
      service_id: fk('services'),
      type: str(100),
      subject: str(255),
      message: text(),
      destination: str(150),
      status: enumOf(['new', 'contacted', 'in_progress', 'awaiting_documents', 'awaiting_payment', 'completed', 'cancelled'], 'new'),
      priority: enumOf(['low', 'normal', 'high'], 'normal'),
      assigned_to: fk('users'),
      follow_up_at: date(),
      last_contacted_at: date(),
      source: str(100),
      ...timestamps,
      ...soft,
    }, { indexes: [{ unique: true, fields: ['reference'] }, { fields: ['status'] }, { fields: ['created_at'] }, { fields: ['service_id'] }] }],

    ['enquiry_notes', {
      id,
      enquiry_id: fk('enquiries', { allowNull: false, onDelete: 'CASCADE' }),
      user_id: fk('users'),
      type: enumOf(['note', 'call', 'email', 'whatsapp', 'meeting', 'status'], 'note'),
      body: text(false),
      ...createdOnly,
    }],

    ['newsletter_subscribers', {
      id, email: str(191, false), name: str(150), status: enumOf(['subscribed', 'unsubscribed'], 'subscribed'),
      source: str(150), token: str(64, false), ...timestamps,
    }, { indexes: [{ unique: true, fields: ['email'] }, { unique: true, fields: ['token'] }] }],

    ['subscription_plans', {
      id,
      name: str(150, false),
      slug: str(191, false),
      description: text(),
      price: { type: DataTypes.DECIMAL(12, 2), allowNull: false, defaultValue: 0 },
      currency: str(3, false, 'NGN'),
      billing_interval: enumOf(['one_time', 'weekly', 'monthly', 'quarterly', 'biannually', 'annually', 'custom'], 'monthly'),
      interval_days: { type: DataTypes.INTEGER, allowNull: true },
      duration_cycles: { type: DataTypes.INTEGER, allowNull: true },
      trial_days: int(0),
      features: json(),
      paystack_plan_code: str(100),
      cta_label: str(100),
      is_active: bool(true),
      is_featured: bool(false),
      sort_order: int(0),
      ...timestamps,
      ...soft,
    }, { indexes: [{ unique: true, fields: ['slug'] }] }],

    ['subscriptions', {
      id,
      reference: str(64, false),
      customer_id: fk('customers'),
      plan_id: fk('subscription_plans'),
      status: enumOf(['pending', 'trialing', 'active', 'past_due', 'cancelled', 'expired', 'failed'], 'pending'),
      starts_at: date(),
      current_period_end: date(),
      trial_ends_at: date(),
      cancelled_at: date(),
      expired_at: date(),
      renewal_count: int(0),
      auto_renew: bool(false),
      provider: str(30, false, 'paystack'),
      provider_subscription_code: str(100),
      provider_email_token: str(100),
      provider_customer_code: str(100),
      expiry_notified_at: date(),
      ...timestamps,
    }, { indexes: [{ unique: true, fields: ['reference'] }, { fields: ['status', 'current_period_end'] }, { fields: ['provider_subscription_code'] }] }],

    ['payments', {
      id,
      reference: str(64, false),
      customer_id: fk('customers'),
      subscription_id: fk('subscriptions'),
      plan_id: fk('subscription_plans'),
      provider: str(30, false, 'paystack'),
      amount: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
      currency: str(3, false, 'NGN'),
      status: enumOf(['pending', 'success', 'failed', 'abandoned', 'refund_pending', 'refunded', 'partially_refunded'], 'pending'),
      purpose: str(40, false, 'subscription'),
      channel: str(40),
      provider_transaction_id: str(100),
      gateway_response: str(255),
      paid_at: date(),
      verified_at: date(),
      refunded_amount: { type: DataTypes.DECIMAL(12, 2), allowNull: true },
      metadata: json(),
      ...timestamps,
    }, { indexes: [{ unique: true, fields: ['reference'] }, { fields: ['status', 'created_at'] }] }],

    ['payment_webhooks', {
      id,
      provider: str(30, false),
      event: str(100, false),
      reference: str(100),
      payload_hash: str(64, false),
      signature_valid: bool(false),
      payload: json(),
      status: enumOf(['received', 'processed', 'ignored', 'failed', 'rejected'], 'received'),
      error: text(),
      processed_at: date(),
      ...createdOnly,
    }, { indexes: [{ unique: true, fields: ['payload_hash'] }, { fields: ['reference'] }] }],

    ['chat_conversations', {
      id,
      visitor_token_hash: str(64, false),
      visitor_name: str(150),
      visitor_email: str(191),
      visitor_phone: str(60),
      customer_id: fk('customers'),
      status: enumOf(['open', 'pending', 'closed'], 'open'),
      assigned_to: fk('users'),
      unread_admin: int(0),
      unread_visitor: int(0),
      last_message_at: date(),
      page_url: str(500),
      ...timestamps,
    }, { indexes: [{ unique: true, fields: ['visitor_token_hash'] }, { fields: ['status', 'last_message_at'] }] }],

    ['chat_messages', {
      id,
      conversation_id: fk('chat_conversations', { allowNull: false, onDelete: 'CASCADE' }),
      sender: enumOf(['visitor', 'staff', 'system'], 'visitor'),
      user_id: fk('users'),
      body: text(false),
      ...createdOnly,
    }, { indexes: [{ fields: ['conversation_id', 'id'] }] }],

    ['email_templates', {
      id, key: str(100, false), name: str(150, false), subject: str(255, false), body: longtext(), description: str(500), variables: json(), ...timestamps,
    }, { indexes: [{ unique: true, fields: ['key'] }] }],

    ['notifications', {
      id,
      channel: enumOf(['email', 'in_app'], 'email'),
      type: str(60, false),
      recipient: str(500),
      user_id: fk('users', { onDelete: 'CASCADE' }),
      subject: str(255),
      body: longtext(),
      link: str(500),
      status: enumOf(['queued', 'sent', 'failed', 'skipped', 'unread', 'read'], 'queued'),
      error: text(),
      attempts: int(0),
      sent_at: date(),
      read_at: date(),
      ...timestamps,
    }, { indexes: [{ fields: ['channel', 'status'] }, { fields: ['created_at'] }] }],

    ['script_integrations', {
      id,
      name: str(150, false),
      provider: str(60, false, 'custom'),
      placement: enumOf(['head', 'body_start', 'body_end'], 'body_end'),
      code: text(false),
      is_enabled: bool(true),
      sort_order: int(0),
      created_by: fk('users'),
      ...timestamps,
    }],

    ['audit_logs', {
      id,
      user_id: fk('users'),
      action: str(60, false),
      entity_type: str(60),
      entity_id: str(64),
      description: str(500),
      ip: str(64),
      user_agent: str(500),
      meta: json(),
      ...createdOnly,
    }, { indexes: [{ fields: ['entity_type', 'entity_id'] }, { fields: ['created_at'] }, { fields: ['user_id'] }] }],

    ['analytics_events', {
      id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
      type: str(40, false),
      path: str(500),
      entity_type: str(40),
      entity_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
      referrer_host: str(191),
      source: str(100),
      medium: str(100),
      campaign: str(150),
      session_hash: str(64),
      device: str(20),
      ...createdOnly,
    }, { indexes: [{ fields: ['type', 'created_at'] }, { fields: ['path'] }, { fields: ['entity_type', 'entity_id'] }] }],
  ];
};
