'use strict';
/**
 * 005: blog email subscriptions replace paid plans, and chat widgets move to Scripts & chat widgets.
 * Brings databases seeded before this change in line with a fresh install. Idempotent.
 */
const { PERMISSIONS } = require('../../config/rbac');
const { TEMPLATES } = require('./003-content');

const REMOVED_TEMPLATES = ['subscription.created', 'payment.success', 'subscription.renewed', 'payment.failed', 'payment.admin', 'subscription.cancelled',
  'subscription.expired', 'subscription.renewal_reminder', 'chat.new_message', 'chat.reply'];

module.exports = {
  async up() {
    const m = require('../../models');
    const { Op } = m;

    // Permissions: add/rename current ones, remove the payment & chat ones.
    await require('./001-roles-permissions').up();
    const keys = PERMISSIONS.map((p) => p[0]);
    const stale = await m.Permission.findAll({ where: { key: { [Op.notIn]: keys } } });
    if (stale.length) {
      await m.RolePermission.destroy({ where: { permission_id: stale.map((p) => p.id) } });
      await m.Permission.destroy({ where: { id: stale.map((p) => p.id) } });
    }
    const grant = async (slug, permKeys) => {
      const role = await m.Role.findOne({ where: { slug } });
      if (!role) return;
      const perms = await m.Permission.findAll({ where: { key: permKeys } });
      await role.addPermissions(perms);
    };
    await grant('administrator', ['scripts.manage', 'newsletter.manage']);
    await grant('content-editor', ['newsletter.manage']);
    const finance = await m.Role.findOne({ where: { slug: 'finance-manager' } });
    if (finance) {
      const members = await m.UserRole.count({ where: { role_id: finance.id } });
      if (!members) await finance.destroy();
    }
    await m.Role.update({ description: 'Handles enquiries and the CRM.' }, { where: { slug: 'customer-support' } });
    await m.Role.update({ description: 'Manages the website, blog subscribers, CRM and scripts (no role editing).' }, { where: { slug: 'administrator' } });

    // Email templates
    await m.EmailTemplate.destroy({ where: { key: REMOVED_TEMPLATES } });
    for (const [key, name, subject, body, variables] of TEMPLATES) {
      await m.EmailTemplate.findOrCreate({ where: { key }, defaults: { key, name, subject, body, variables } });
    }

    // Settings: keep the WhatsApp button and an existing Tawk.to set-up, drop the rest of the old chat & payment settings.
    const get = async (key) => { const r = await m.Setting.findOne({ where: { key } }); return r ? r.value : undefined; };
    const waButton = await get('chat.whatsapp_button');
    const waMode = await get('chat.mode');
    if (waButton === true || waMode === 'whatsapp') {
      await m.Setting.upsert({ key: 'contact.whatsapp_button', value: true, group: 'contact' });
      const msg = await get('chat.whatsapp_message');
      if (msg) await m.Setting.upsert({ key: 'contact.whatsapp_message', value: msg, group: 'contact' });
    }
    const tawkId = await get('chat.tawk_property_id');
    if (waMode === 'tawk' && tawkId && !(await m.ScriptIntegration.count({ where: { provider: 'tawk' } }))) {
      const widget = (await get('chat.tawk_widget_id')) || 'default';
      const id = String(tawkId).replace(/[^\w-]/g, ''); const w = String(widget).replace(/[^\w-]/g, '');
      await m.ScriptIntegration.create({
        name: 'Tawk.to live chat', provider: 'tawk', placement: 'body_end', is_enabled: true, sort_order: 0,
        code: `<script>var Tawk_API=Tawk_API||{},Tawk_LoadStart=new Date();(function(){var s1=document.createElement("script"),s0=document.getElementsByTagName("script")[0];s1.async=true;s1.src='https://embed.tawk.to/${id}/${w}';s1.charset='UTF-8';s1.setAttribute('crossorigin','*');s0.parentNode.insertBefore(s1,s0);})();</script>`,
      });
    }
    await m.Setting.destroy({ where: { [Op.or]: [{ key: { [Op.like]: 'chat.%' } }, { key: { [Op.like]: 'payments.%' } }] } });

    // Pricing-table sections no longer exist.
    await m.PageSection.destroy({ where: { type: 'pricing' } });
  },
};
