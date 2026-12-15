'use strict';
const { AuditLog } = require('../models');

async function log(req, action, entityType, entityId, description, meta) {
  try {
    await AuditLog.create({
      user_id: req && req.user ? req.user.id : null,
      action, entity_type: entityType || null, entity_id: entityId !== undefined && entityId !== null ? String(entityId) : null,
      description: description ? String(description).slice(0, 500) : null,
      ip: req ? (req.ip || '').slice(0, 64) : null,
      user_agent: req ? String(req.get ? req.get('user-agent') || '' : '').slice(0, 500) : null,
      meta: meta || null,
    });
  } catch (e) { console.error('[audit] failed', e.message); }
}

module.exports = { log };
