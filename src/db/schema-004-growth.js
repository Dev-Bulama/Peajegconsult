'use strict';
/**
 * Schema for migration 004 (website growth features):
 *  - resources:          downloadable checklists/guides (PDF kept in PRIVATE storage), optionally gated by a lead form
 *  - resource_downloads: one row per visitor who asked for a download (lead), with a single-use-ish token link
 *  - appointments:       consultation bookings made on the website (optionally paid through a payment link)
 * plus new columns on existing tables (destination guide fields, video testimonials).
 */
module.exports = function schema(DataTypes) {
  const id = { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true };
  const fk = (table, onDelete = 'SET NULL') => ({ type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: table, key: 'id' }, onDelete, onUpdate: 'CASCADE' });
  const str = (len = 255, allowNull = true, defaultValue) => ({ type: DataTypes.STRING(len), allowNull, ...(defaultValue !== undefined ? { defaultValue } : {}) });
  const text = () => ({ type: DataTypes.TEXT, allowNull: true });
  const date = () => ({ type: DataTypes.DATE, allowNull: true });
  const bool = (d) => ({ type: DataTypes.BOOLEAN, allowNull: false, defaultValue: d });
  const int = (d = 0) => ({ type: DataTypes.INTEGER, allowNull: false, defaultValue: d });
  const enumOf = (values, defaultValue) => ({ type: DataTypes.ENUM(...values), allowNull: false, defaultValue });
  const timestamps = { created_at: { type: DataTypes.DATE, allowNull: false }, updated_at: { type: DataTypes.DATE, allowNull: false } };

  const tables = [
    ['resources', {
      id,
      title: str(191, false),
      slug: str(191, false),
      summary: text(),
      description: { type: DataTypes.TEXT('long'), allowNull: true },
      file_id: fk('media'),
      image_id: fk('media'),
      destination_id: fk('destinations'),
      is_gated: bool(true),
      button_label: str(80),
      download_count: int(0),
      is_featured: bool(false),
      sort_order: int(0),
      status: enumOf(['draft', 'published'], 'published'),
      ...timestamps,
    }, { indexes: [{ unique: true, fields: ['slug'] }] }],

    ['resource_downloads', {
      id,
      resource_id: fk('resources', 'CASCADE'),
      customer_id: fk('customers'),
      enquiry_id: fk('enquiries'),
      name: str(150),
      email: str(191, false),
      phone: str(40),
      token: str(64, false),
      newsletter: bool(false),
      expires_at: date(),
      downloads: int(0),
      last_downloaded_at: date(),
      ip_hash: str(64),
      ...timestamps,
    }, { indexes: [{ unique: true, fields: ['token'] }, { fields: ['resource_id'] }, { fields: ['email'] }] }],

    ['appointments', {
      id,
      reference: str(32, false),
      customer_id: fk('customers'),
      enquiry_id: fk('enquiries'),
      service_id: fk('services'),
      payment_request_id: fk('payment_requests'),
      starts_at: { type: DataTypes.DATE, allowNull: false },
      ends_at: { type: DataTypes.DATE, allowNull: false },
      // Holds the slot while the booking is active; NULL once cancelled, so the unique index frees it.
      slot_key: str(40),
      mode: str(40, false, 'phone'),
      topic: str(191),
      name: str(150, false),
      email: str(191, false),
      phone: str(40),
      notes: text(),
      status: enumOf(['pending_payment', 'confirmed', 'completed', 'cancelled', 'no_show'], 'confirmed'),
      manage_token: str(64, false),
      hold_expires_at: date(),
      reminder_sent_at: date(),
      cancelled_at: date(),
      cancel_reason: str(255),
      ...timestamps,
    }, { indexes: [{ unique: true, fields: ['reference'] }, { unique: true, fields: ['slot_key'] }, { unique: true, fields: ['manage_token'] }, { fields: ['starts_at'] }, { fields: ['status'] }] }],
  ];

  /** Columns added to tables created by earlier migrations. */
  const columns = {
    destinations: {
      tagline: str(120),
      timeline: { type: DataTypes.JSON, allowNull: true },
      costs_info: { type: DataTypes.TEXT('long'), allowNull: true },
      appeal_info: { type: DataTypes.TEXT('long'), allowNull: true },
    },
    testimonials: {
      video_url: str(500),
      proof_image_id: fk('media'),
    },
  };

  return { tables, columns };
};
