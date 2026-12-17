'use strict';
/**
 * 007: online payments. Adds the payment permissions to existing roles and the payment
 * email templates. No fees are created: prices are set by the business in
 * Admin → Payments → Fees, so nothing here invents an amount. Idempotent.
 */
const { TEMPLATES } = require('./003-content');

module.exports = {
  async up() {
    const m = require('../../models');
    await require('./001-roles-permissions').up(); // creates the new permissions, syncs default roles
    const grant = async (slug, keys) => {
      const role = await m.Role.findOne({ where: { slug } });
      if (!role) return;
      await role.addPermissions(await m.Permission.findAll({ where: { key: keys } }));
    };
    await grant('administrator', ['payments.view', 'payments.request', 'payments.manage']);
    await grant('customer-support', ['payments.view', 'payments.request']);
    for (const [key, name, subject, body, variables] of TEMPLATES.filter((t) => t[0].startsWith('payment.'))) {
      await m.EmailTemplate.findOrCreate({ where: { key }, defaults: { key, name, subject, body, variables } });
    }
  },
};
