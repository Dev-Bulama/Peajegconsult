'use strict';
/**
 * Schema for online payments (migration 003). Kept apart from the frozen schema-v1 so
 * fresh installs and upgraded databases are built from the same definitions.
 *
 *  - payment_items:    fees visitors can pay online (consultation fee, visa assistance fee…)
 *  - payment_requests: one-off payment links staff send to a client, usually from an enquiry
 *  - payments:         every Paystack transaction, pending until verified with Paystack
 *  - payment_webhooks: log of Paystack webhook deliveries (signature result, duplicates)
 */
module.exports = function schema(DataTypes) {
  const id = { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true };
  const fk = (table, onDelete = 'SET NULL') => ({ type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: table, key: 'id' }, onDelete, onUpdate: 'CASCADE' });
  const str = (len = 255, allowNull = true, defaultValue) => ({ type: DataTypes.STRING(len), allowNull, ...(defaultValue !== undefined ? { defaultValue } : {}) });
  const money = (allowNull = true) => ({ type: DataTypes.DECIMAL(12, 2), allowNull });
  const date = () => ({ type: DataTypes.DATE, allowNull: true });
  const enumOf = (values, defaultValue) => ({ type: DataTypes.ENUM(...values), allowNull: false, defaultValue });
  const timestamps = { created_at: { type: DataTypes.DATE, allowNull: false }, updated_at: { type: DataTypes.DATE, allowNull: false } };

  return [
    ['payment_items', {
      id,
      name: str(191, false),
      slug: str(191, false),
      description: { type: DataTypes.TEXT, allowNull: true },
      service_id: fk('services'),
      amount_type: enumOf(['fixed', 'custom'], 'fixed'),
      amount: money(),
      min_amount: money(),
      currency: str(3, false, 'NGN'),
      button_label: str(100),
      is_active: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
      sort_order: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      ...timestamps,
    }, { indexes: [{ unique: true, fields: ['slug'] }, { fields: ['is_active', 'sort_order'] }] }],

    ['payment_requests', {
      id,
      token: str(64, false),
      enquiry_id: fk('enquiries'),
      customer_id: fk('customers'),
      payment_item_id: fk('payment_items'),
      description: str(255, false),
      amount: money(false),
      currency: str(3, false, 'NGN'),
      name: str(191),
      email: str(191, false),
      phone: str(60),
      status: enumOf(['open', 'paid', 'cancelled'], 'open'),
      expires_at: date(),
      paid_at: date(),
      created_by: fk('users'),
      ...timestamps,
    }, { indexes: [{ unique: true, fields: ['token'] }, { fields: ['status'] }, { fields: ['enquiry_id'] }] }],

    ['payments', {
      id,
      reference: str(64, false),
      provider: str(30, false, 'paystack'),
      payment_item_id: fk('payment_items'),
      payment_request_id: fk('payment_requests'),
      enquiry_id: fk('enquiries'),
      customer_id: fk('customers'),
      service_id: fk('services'),
      description: str(255, false),
      payer_name: str(191),
      payer_email: str(191, false),
      payer_phone: str(60),
      note: { type: DataTypes.TEXT, allowNull: true },
      amount: money(false),
      currency: str(3, false, 'NGN'),
      status: enumOf(['pending', 'success', 'failed', 'abandoned', 'refunded'], 'pending'),
      channel: str(40),
      provider_transaction_id: str(100),
      gateway_response: str(255),
      paid_at: date(),
      verified_at: date(),
      refunded_at: date(),
      refund_note: str(255),
      ip_hash: str(64),
      metadata: { type: DataTypes.JSON, allowNull: true },
      ...timestamps,
    }, { indexes: [{ unique: true, fields: ['reference'] }, { fields: ['status', 'created_at'] }, { fields: ['enquiry_id'] }, { fields: ['payer_email'] }] }],

    ['payment_webhooks', {
      id,
      event: str(100, false),
      reference: str(100),
      payload_hash: str(64, false),
      signature_valid: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
      result: str(255),
      created_at: { type: DataTypes.DATE, allowNull: false },
    }, { indexes: [{ fields: ['payload_hash'] }, { fields: ['reference'] }] }],
  ];
};
