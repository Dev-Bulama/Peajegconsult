'use strict';
const path = require('path');
require('dotenv').config({ path: process.env.DOTENV_PATH || path.join(__dirname, '../../.env'), quiet: true });

const env = process.env.NODE_ENV || 'development';
const root = path.join(__dirname, '../..');
const bool = (v, d = false) => (v === undefined || v === '' ? d : ['1', 'true', 'yes', 'on'].includes(String(v).toLowerCase()));

const config = {
  env,
  isProd: env === 'production',
  isTest: env === 'test',
  root,
  port: parseInt(process.env.PORT || '3000', 10),
  appUrl: (process.env.APP_URL || 'http://localhost:3000').replace(/\/$/, ''),
  trustProxy: process.env.TRUST_PROXY || (env === 'production' ? '1' : '0'),
  sessionSecret: process.env.SESSION_SECRET || '',
  sessionIdleMinutes: parseInt(process.env.SESSION_IDLE_MINUTES || '120', 10),
  secureCookies: bool(process.env.SECURE_COOKIES, env === 'production'),
  db: {
    host: process.env.DB_HOST || '127.0.0.1',
    port: parseInt(process.env.DB_PORT || '3306', 10),
    name: env === 'test' ? (process.env.DB_NAME_TEST || 'peajeg_cms_test') : (process.env.DB_NAME || 'peajeg_cms'),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    logging: bool(process.env.DB_LOGGING, false),
    socketPath: process.env.DB_SOCKET || undefined,
  },
  uploads: {
    publicDir: path.resolve(root, process.env.UPLOAD_DIR || 'storage/uploads'),
    privateDir: path.resolve(root, process.env.PRIVATE_UPLOAD_DIR || 'storage/private'),
    publicUrl: '/uploads',
    maxSizeMb: parseInt(process.env.UPLOAD_MAX_MB || '20', 10),
  },
  mail: {
    host: process.env.SMTP_HOST || '',
    port: parseInt(process.env.SMTP_PORT || '465', 10),
    secure: bool(process.env.SMTP_SECURE, true),
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASSWORD || '',
    from: process.env.MAIL_FROM || 'PEAJEG Consults <info@peajegconsults.com>',
    transport: process.env.MAIL_TRANSPORT || 'smtp', // smtp | json (testing) | log
  },
  paystack: {
    secretKey: process.env.PAYSTACK_SECRET_KEY || '',
    publicKey: process.env.PAYSTACK_PUBLIC_KEY || '',
    baseUrl: (process.env.PAYSTACK_BASE_URL || 'https://api.paystack.co').replace(/\/$/, ''),
  },
  cronToken: process.env.CRON_TOKEN || '',
  enableInternalScheduler: bool(process.env.ENABLE_INTERNAL_SCHEDULER, env !== 'test'),
  // On start: create/upgrade tables and import the original content (each step runs once).
  autoSetup: bool(process.env.AUTO_SETUP, env !== 'test'),
  // First Super Administrator, created only while no Super Administrator exists.
  initialAdmin: { email: (process.env.INITIAL_ADMIN_EMAIL || '').trim().toLowerCase(), password: process.env.INITIAL_ADMIN_PASSWORD || '', name: process.env.INITIAL_ADMIN_NAME || 'Site Administrator', reset: /^(1|true|yes)$/i.test(process.env.ADMIN_PASSWORD_RESET || '') },
};

if (!config.sessionSecret) {
  if (config.isProd) throw new Error('SESSION_SECRET must be set in production');
  config.sessionSecret = 'dev-only-insecure-session-secret-change-me';
}

module.exports = config;
