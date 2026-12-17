'use strict';
const express = require('express');
const multer = require('multer');
const { rateLimit } = require('express-rate-limit');
const config = require('../config');
const c = require('../controllers/publicController');
const pay = require('../controllers/paymentsController');
const g = require('../controllers/growthController');
const sameOrigin = require('../middleware/sameOrigin');

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: config.uploads.maxSizeMb * 1024 * 1024, files: 5 } });
const limiter = (max, minutes = 15) => rateLimit({ windowMs: minutes * 60000, limit: config.isTest ? 10000 : max, standardHeaders: 'draft-7', legacyHeaders: false, message: { ok: false, error: 'Too many requests. Please try again later.' } });

router.get('/sitemap.xml', c.sitemap);
router.get('/robots.txt', c.robots);

router.get('/', c.home);
router.get('/services', c.servicesIndexFallback);
router.get('/services/:slug', c.serviceDetail);
router.get('/destinations', c.destinationIndexFallback);
router.get('/destinations/:slug', c.destinationDetail);
router.get('/institutions', c.institutionsIndexFallback);
router.get('/institutions/:slug', c.institutionDetail);

router.get('/blog', c.blogIndex);
router.get('/blog/category/:category', c.blogIndex);
router.get('/blog/tag/:tag', c.blogIndex);
router.get('/blog/author/:author', c.blogIndex);
router.get('/blog/:slug', c.blogPost);

router.post('/forms/:slug/submit', limiter(20), sameOrigin, upload.any(), c.submitForm);
router.post('/newsletter/subscribe', limiter(20), sameOrigin, upload.none(), c.newsletter); // site.js posts FormData (multipart)
router.get('/newsletter/confirm/:token', limiter(30), c.confirmSubscription);
router.get('/newsletter/unsubscribe/:token', limiter(30), c.unsubscribePage);
// No same-origin check: one-click unsubscribe is POSTed by the recipient's mail provider. The secret token authorises it.
router.post('/newsletter/unsubscribe/:token', limiter(30), c.unsubscribe);

// Online payments (Paystack). Checkout forms are same-origin POSTs; the amount is decided on the server.
router.get('/pay', pay.index);
router.get('/pay/r/:token', limiter(60), pay.requestCheckout);
router.post('/pay/r/:token', limiter(15), sameOrigin, pay.startRequest);
router.get('/pay/:slug', pay.itemCheckout);
router.post('/pay/:slug', limiter(15), sameOrigin, pay.startItem);
router.get('/payments/callback', limiter(60), pay.callback);
router.get('/payments/receipt/:reference', limiter(60), pay.receipt);

// Consultation booking (slots held by a unique key; optional fee through a payment link).
router.get('/book', g.bookShow);
router.post('/book', limiter(10), sameOrigin, g.bookSubmit);
router.get('/book/manage/:token', limiter(60), g.manage);
router.post('/book/manage/:token/cancel', limiter(10), sameOrigin, g.manageCancel);
router.get('/book/manage/:token/calendar.ics', limiter(60), g.calendar);

// Free downloads (checklists). Gated files are only served through an emailed token link.
router.get('/resources', g.resourcesIndex);
router.get('/resources/download/:token', limiter(60), g.resourceDownload);
router.get('/resources/:slug', g.resourceShow);
router.post('/resources/:slug', limiter(15), sameOrigin, upload.none(), g.resourceRequest);
router.get('/resources/:slug/file', limiter(60), g.resourceFile);

router.post('/page-unlock/:slug', limiter(20), sameOrigin, c.unlockPage);
router.get('/:slug', c.page);

module.exports = router;
