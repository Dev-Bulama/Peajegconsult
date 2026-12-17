'use strict';
const express = require('express');
const multer = require('multer');
const { rateLimit } = require('express-rate-limit');
const config = require('../config');
const models = require('../models');
const csrf = require('../middleware/csrf');
const { requireAuth, can } = require('../middleware/auth');

const auth = require('../controllers/admin/authController');
const overview = require('../controllers/admin/overviewController');
const pages = require('../controllers/admin/pagesController');
const media = require('../controllers/admin/mediaController');
const blog = require('../controllers/admin/blogController');
const resources = require('../controllers/admin/resourceController');
const forms = require('../controllers/admin/formsController');
const enquiries = require('../controllers/admin/enquiriesController');
const subscribers = require('../controllers/admin/subscribersController');
const paymentsAdmin = require('../controllers/admin/paymentsController');
const settings = require('../controllers/admin/settingsController');
const users = require('../controllers/admin/usersController');

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: config.uploads.maxSizeMb * 1024 * 1024, files: 1 } });
const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: config.isTest ? 1000 : 20, standardHeaders: 'draft-7', legacyHeaders: false, message: 'Too many sign-in attempts. Please wait a few minutes and try again.' });
const { Op } = models;

router.use((req, res, next) => { res.set('Cache-Control', 'no-store'); res.set('X-Robots-Tag', 'noindex, nofollow'); next(); });
router.use(csrf);

/* ---------- Authentication (public) ---------- */
router.get('/login', auth.loginPage);
router.post('/login', loginLimiter, auth.login);
router.post('/login/2fa', loginLimiter, auth.verify2fa);
router.get('/forgot-password', auth.forgotPage);
router.post('/forgot-password', loginLimiter, auth.forgot);
router.get('/reset-password/:token', auth.resetPage);
router.post('/reset-password/:token', loginLimiter, auth.reset);
router.post('/logout', auth.logout);

/* ---------- Everything below needs a signed-in staff user ---------- */
router.use(requireAuth);

// Header badges & notification dropdown.
router.use(async (req, res, next) => {
  if (req.method !== 'GET' || req.xhr || req.path.endsWith('/messages') || req.path.includes('/api')) return next();
  const u = req.user;
  const counts = {};
  const jobs = [];
  if (u.can('enquiries.view')) jobs.push(models.Enquiry.count({ where: { status: 'new' } }).then((n) => { counts.newEnquiries = n; }));
  if (u.can('appointments.view')) {
    const now = new Date();
    jobs.push(models.Appointment.count({ where: { status: { [Op.in]: ['confirmed', 'pending_payment'] }, starts_at: { [Op.gte]: now, [Op.lt]: new Date(now.getTime() + 7 * 86400000) } } }).then((n) => { counts.upcomingBookings = n; }));
  }
  const mine = { channel: 'in_app', [Op.or]: [{ user_id: u.id }, { user_id: null }] };
  jobs.push(models.Notification.count({ where: { ...mine, status: 'unread' } }).then((n) => { counts.notifications = n; }));
  jobs.push(models.Notification.findAll({ where: mine, order: [['created_at', 'DESC']], limit: 8 }).then((r) => { res.locals.adminNotifications = r; }));
  await Promise.all(jobs);
  res.locals.adminCounts = counts;
  next();
});

router.get('/', can('dashboard.view'), overview.dashboard);
router.get('/analytics', can('analytics.view'), overview.analyticsPage);
router.get('/search', overview.search);
router.get('/notifications', can('notifications.view', 'dashboard.view'), overview.notifications);
router.post('/notifications/read-all', overview.readAll);
router.get('/notifications/:id/open', overview.openNotification);
router.post('/notifications/:id/retry', can('email.manage'), overview.retryEmail);
router.get('/audit', can('audit.view'), overview.audit);

/* Pages & builder */
router.get('/pages', can('pages.view'), pages.index);
router.post('/pages', can('pages.create'), pages.create);
router.get('/pages/:id/builder', can('pages.view'), pages.builder);
router.get('/pages/:id/preview', can('pages.view'), pages.preview);
router.put('/pages/:id/sections', can('pages.create'), pages.saveSections);
router.put('/pages/:id/meta', can('pages.create'), pages.saveMeta);
router.post('/pages/:id/publish', can('pages.publish'), pages.publish);
router.post('/pages/:id/unpublish', can('pages.publish'), pages.unpublish);
router.post('/pages/:id/versions/:versionId/restore', can('pages.create'), pages.restore);
router.post('/pages/:id/duplicate', can('pages.create'), pages.duplicate);
router.post('/pages/:id/homepage', can('pages.publish'), pages.setHomepage);
router.post('/pages/:id/delete', can('pages.delete'), pages.destroy);

/* Media */
router.get('/media', can('media.manage'), media.index);
router.get('/media/api', can('media.manage', 'blog.author', 'pages.create', 'catalog.manage'), media.api);
router.post('/media/upload', can('media.manage'), upload.single('file'), media.upload);
router.get('/media/:id/download', can('media.manage', 'enquiries.view'), media.download);
router.post('/media/:id', can('media.manage'), media.update);
router.post('/media/:id/delete', can('media.delete'), media.destroy);

/* Blog */
router.get('/blog/posts', can('blog.manage', 'blog.author'), blog.index);
router.get('/blog/posts/new', can('blog.manage', 'blog.author'), blog.form);
router.post('/blog/posts', can('blog.manage', 'blog.author'), blog.save);
router.get('/blog/posts/:id/edit', can('blog.manage', 'blog.author'), blog.form);
router.post('/blog/posts/:id', can('blog.manage', 'blog.author'), blog.save);
router.post('/blog/posts/:id/delete', can('blog.manage', 'blog.author'), blog.destroy);
router.get('/blog/tags', can('blog.manage'), blog.tags);
router.post('/blog/tags/:id/delete', can('blog.manage'), blog.deleteTag);

/* Generic content resources (services, destinations, testimonials, plans, email templates …) — permission checked per resource */
router.get('/r/:resource', resources.list);
router.get('/r/:resource/new', resources.form);
router.post('/r/:resource/upload-file', upload.single('file'), resources.uploadPrivate);
router.post('/r/:resource', resources.save);
router.get('/r/:resource/:id/edit', resources.form);
router.post('/r/:resource/:id', resources.save);
router.post('/r/:resource/:id/duplicate', resources.duplicate);
router.post('/r/:resource/:id/delete', resources.destroy);

/* Forms & CRM */
router.get('/forms', can('forms.manage'), forms.index);
router.get('/forms/new', can('forms.manage'), forms.edit);
router.post('/forms', can('forms.manage'), forms.save);
router.get('/forms/:id/edit', can('forms.manage'), forms.edit);
router.post('/forms/:id', can('forms.manage'), forms.save);
router.post('/forms/:id/delete', can('forms.manage'), forms.destroy);
router.get('/forms/:id/submissions', can('enquiries.view'), forms.submissions);

router.get('/enquiries', can('enquiries.view'), enquiries.index);
router.get('/enquiries/export.csv', can('enquiries.export'), enquiries.exportCsv);
router.get('/enquiries/:id', can('enquiries.view'), enquiries.show);
router.post('/enquiries/:id', can('enquiries.manage'), enquiries.update);
router.post('/enquiries/:id/notes', can('enquiries.manage'), enquiries.addNote);
router.post('/enquiries/:id/delete', can('enquiries.delete'), enquiries.destroy);

/* Online payments (Paystack). Fees are the "fees" resource under /admin/r/fees. */
const growth = require('../controllers/admin/growthController');
router.get('/appointments', can('appointments.view'), growth.appointments);
router.get('/appointments/:id', can('appointments.view'), growth.appointment);
router.post('/appointments/:id/status', can('appointments.manage'), growth.appointmentStatus);
router.get('/downloads', can('resources.manage'), growth.downloads);
router.get('/payments', can('payments.view'), paymentsAdmin.index);
router.get('/payments/links', can('payments.request', 'payments.view'), paymentsAdmin.requests);
router.post('/payments/links', can('payments.request'), paymentsAdmin.createRequest);
router.post('/payments/links/:id/resend', can('payments.request'), paymentsAdmin.resendRequest);
router.post('/payments/links/:id/cancel', can('payments.request'), paymentsAdmin.cancelRequest);
router.get('/payments/:id', can('payments.view'), paymentsAdmin.show);
router.post('/payments/:id/verify', can('payments.view'), paymentsAdmin.verify);
router.post('/payments/:id/refunded', can('payments.manage'), paymentsAdmin.markRefunded);

/* Blog email subscribers */
router.get('/subscribers', can('newsletter.manage'), subscribers.index);
router.post('/subscribers', can('newsletter.manage'), subscribers.create);
router.post('/subscribers/send-now', can('newsletter.manage'), subscribers.sendNow);
router.post('/subscribers/:id/unsubscribe', can('newsletter.manage'), subscribers.unsubscribe);
router.post('/subscribers/:id/resend', can('newsletter.manage'), subscribers.resend);
router.post('/subscribers/:id/delete', can('newsletter.manage'), subscribers.destroy);
router.get('/newsletter', (req, res) => res.redirect(301, '/admin/subscribers'));

/* Settings, appearance, menus, scripts */
router.get('/settings', settings.settingsPage);
router.post('/settings/email/test', can('email.manage'), settings.testEmail);
router.get('/settings/:tab', settings.settingsPage);
router.post('/settings/:tab', settings.saveSettings);
router.get('/appearance', can('appearance.manage'), settings.appearance);
router.get('/appearance/:tab', can('appearance.manage'), settings.appearance);
router.post('/appearance/:tab', can('appearance.manage'), settings.saveAppearance);
router.get('/menus', can('menus.manage'), settings.menus);
router.post('/menus', can('menus.manage'), settings.createMenu);
router.get('/menus/:id', can('menus.manage'), settings.menus);
router.post('/menus/:id', can('menus.manage'), settings.saveMenu);
router.post('/menus/:id/delete', can('menus.manage'), settings.deleteMenu);
router.get('/scripts', can('scripts.manage'), settings.scripts);
router.post('/scripts', can('scripts.manage'), settings.saveScript);
router.get('/scripts/:id/edit', can('scripts.manage'), settings.scripts);
router.post('/scripts/:id', can('scripts.manage'), settings.saveScript);
router.post('/scripts/:id/toggle', can('scripts.manage'), settings.toggleScript);
router.post('/scripts/:id/delete', can('scripts.manage'), settings.deleteScript);

/* Users, roles, profile */
router.get('/users', can('users.manage', 'roles.manage'), users.index);
router.get('/users/new', can('users.manage'), users.form);
router.post('/users', can('users.manage'), users.save);
router.get('/users/:id/edit', can('users.manage'), users.form);
router.post('/users/:id', can('users.manage'), users.save);
router.post('/users/:id/delete', can('users.manage'), users.destroy);
router.get('/roles/new', can('roles.manage'), users.roleForm);
router.post('/roles', can('roles.manage'), users.roleSave);
router.get('/roles/:id/edit', can('roles.manage'), users.roleForm);
router.post('/roles/:id', can('roles.manage'), users.roleSave);
router.post('/roles/:id/delete', can('roles.manage'), users.roleDelete);
router.get('/profile', users.profile);
router.post('/profile', users.profileSave);
router.post('/profile/password', users.passwordSave);
router.post('/profile/2fa/start', users.twoFactorStart);
router.post('/profile/2fa/confirm', users.twoFactorConfirm);
router.post('/profile/2fa/disable', users.twoFactorDisable);

module.exports = router;
