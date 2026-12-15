'use strict';
/**
 * Minimal RFC 6238 TOTP (HMAC-SHA1, 6 digits, 30 s) using only Node's crypto — compatible with
 * Google Authenticator, Microsoft Authenticator, Authy and 1Password. No ESM-only dependencies.
 */
const crypto = require('crypto');

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function base32Encode(buf) {
  let bits = 0; let value = 0; let out = '';
  for (const byte of buf) {
    value = (value << 8) | byte; bits += 8;
    while (bits >= 5) { out += ALPHABET[(value >>> (bits - 5)) & 31]; bits -= 5; }
  }
  if (bits > 0) out += ALPHABET[(value << (5 - bits)) & 31];
  return out;
}

function base32Decode(str) {
  const clean = String(str || '').toUpperCase().replace(/=+$|\s+/g, '');
  let bits = 0; let value = 0; const out = [];
  for (const ch of clean) {
    const idx = ALPHABET.indexOf(ch);
    if (idx < 0) throw new Error('Invalid base32 secret');
    value = (value << 5) | idx; bits += 5;
    if (bits >= 8) { out.push((value >>> (bits - 8)) & 255); bits -= 8; }
  }
  return Buffer.from(out);
}

function generateSecret(bytes = 20) { return base32Encode(crypto.randomBytes(bytes)); }

function hotp(secret, counter) {
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64BE(BigInt(counter));
  const h = crypto.createHmac('sha1', base32Decode(secret)).update(buf).digest();
  const off = h[h.length - 1] & 0xf;
  const code = ((h[off] & 0x7f) << 24) | (h[off + 1] << 16) | (h[off + 2] << 8) | h[off + 3];
  return String(code % 1e6).padStart(6, '0');
}

function generate(secret, time = Date.now()) { return hotp(secret, Math.floor(time / 30000)); }

/** Accepts the current code and ±`window` steps for clock drift. Constant-time comparison. */
function verify(secret, token, window = 1, time = Date.now()) {
  const t = String(token || '').replace(/\s/g, '');
  if (!/^\d{6}$/.test(t) || !secret) return false;
  const step = Math.floor(time / 30000);
  for (let i = -window; i <= window; i++) {
    if (crypto.timingSafeEqual(Buffer.from(hotp(secret, step + i)), Buffer.from(t))) return true;
  }
  return false;
}

function keyUri(secret, label, issuer) {
  const l = encodeURIComponent(issuer ? `${issuer}:${label}` : label);
  return `otpauth://totp/${l}?secret=${secret}${issuer ? `&issuer=${encodeURIComponent(issuer)}` : ''}&algorithm=SHA1&digits=6&period=30`;
}

module.exports = { generateSecret, generate, verify, keyUri, base32Encode, base32Decode };
