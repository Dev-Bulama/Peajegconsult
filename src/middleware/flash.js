'use strict';
/** Minimal session flash messages: req.flash('success', 'Saved') ; views read `flash`. */
module.exports = function flash(req, res, next) {
  res.locals.flash = (req.session && req.session.flash) || {};
  if (req.session) delete req.session.flash;
  req.flash = (type, msg) => { if (!req.session) return; req.session.flash = req.session.flash || {}; req.session.flash[type] = msg; };
  next();
};
