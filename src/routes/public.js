'use strict';
const express = require('express');
const multer = require('multer');
const { rateLimit } = require('express-rate-limit');
const config = require('../config');
const c = require('../controllers/publicController');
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
router.post('/newsletter/subscribe', limiter(20), sameOrigin, c.newsletter);
router.get('/newsletter/unsubscribe/:token', c.unsubscribe);

router.get('/plans/:slug/checkout', c.checkoutForm);
router.post('/plans/:slug/checkout', limiter(15), sameOrigin, c.checkout);
router.get('/payments/callback', c.paymentCallback);
router.get('/subscriptions/:ref/pay', limiter(15), c.renewSubscription);

router.post('/chat/start', limiter(10), sameOrigin, c.chatStart);
router.post('/chat/send', limiter(120), sameOrigin, c.chatSend);
router.get('/chat/poll', limiter(600), c.chatPoll);

router.post('/page-unlock/:slug', limiter(20), sameOrigin, c.unlockPage);
router.get('/:slug', c.page);

module.exports = router;
