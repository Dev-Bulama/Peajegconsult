'use strict';
/** Roles & permissions. Re-runnable: adds missing permissions/roles without touching customised grants. */
const { PERMISSIONS, ROLES } = require('../../config/rbac');

module.exports = {
  async up() {
    const { Role, Permission } = require('../../models');
    for (const [key, label, group] of PERMISSIONS) {
      const [p] = await Permission.findOrCreate({ where: { key }, defaults: { key, label, group } });
      if (p.label !== label || p.group !== group) await p.update({ label, group });
    }
    const all = await Permission.findAll();
    for (const r of ROLES) {
      const [role, created] = await Role.findOrCreate({ where: { slug: r.slug }, defaults: { name: r.name, slug: r.slug, description: r.description, is_system: true } });
      if (created || r.perms === '*') {
        await role.setPermissions(r.perms === '*' ? all : all.filter((p) => r.perms.includes(p.key)));
      }
    }
  },
};
