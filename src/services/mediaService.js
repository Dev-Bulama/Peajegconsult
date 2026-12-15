'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const config = require('../config');
const { Media } = require('../models');
const { AppError } = require('../utils/errors');

let sharp = null;
try { sharp = require('sharp'); } catch { sharp = null; } // optional: falls back to storing originals only

/** Whitelist: extension -> { kind, mimes, magic check } */
const TYPES = {
  jpg: { kind: 'image', mime: 'image/jpeg', magic: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  jpeg: { kind: 'image', mime: 'image/jpeg', magic: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  png: { kind: 'image', mime: 'image/png', magic: (b) => b.slice(0, 4).toString('hex') === '89504e47' },
  gif: { kind: 'image', mime: 'image/gif', magic: (b) => b.slice(0, 4).toString('ascii') === 'GIF8' },
  webp: { kind: 'image', mime: 'image/webp', magic: (b) => b.slice(0, 4).toString('ascii') === 'RIFF' && b.slice(8, 12).toString('ascii') === 'WEBP' },
  ico: { kind: 'image', mime: 'image/x-icon', magic: (b) => b[0] === 0 && b[1] === 0 && b[2] === 1 && b[3] === 0 },
  mp4: { kind: 'video', mime: 'video/mp4', magic: (b) => b.slice(4, 8).toString('ascii') === 'ftyp' },
  mov: { kind: 'video', mime: 'video/quicktime', magic: (b) => b.slice(4, 8).toString('ascii') === 'ftyp' },
  webm: { kind: 'video', mime: 'video/webm', magic: (b) => b.slice(0, 4).toString('hex') === '1a45dfa3' },
  pdf: { kind: 'document', mime: 'application/pdf', magic: (b) => b.slice(0, 4).toString('ascii') === '%PDF' },
  docx: { kind: 'document', mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', magic: (b) => b.slice(0, 4).toString('hex') === '504b0304' },
  xlsx: { kind: 'document', mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', magic: (b) => b.slice(0, 4).toString('hex') === '504b0304' },
  pptx: { kind: 'document', mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', magic: (b) => b.slice(0, 4).toString('hex') === '504b0304' },
  doc: { kind: 'document', mime: 'application/msword', magic: (b) => b.slice(0, 4).toString('hex') === 'd0cf11e0' },
  xls: { kind: 'document', mime: 'application/vnd.ms-excel', magic: (b) => b.slice(0, 4).toString('hex') === 'd0cf11e0' },
  txt: { kind: 'document', mime: 'text/plain', magic: (b) => !b.includes(0) },
  csv: { kind: 'document', mime: 'text/csv', magic: (b) => !b.includes(0) },
};
const IMAGE_SIZES = { thumb: 320, medium: 800, large: 1600 };
const RASTER = ['jpg', 'jpeg', 'png', 'webp'];

const extOf = (name) => path.extname(String(name || '')).slice(1).toLowerCase();

function validateFile(file, allowedKinds = null) {
  if (!file || !file.buffer || !file.buffer.length) throw new AppError('The file is empty.', 422);
  const ext = extOf(file.originalname);
  const type = TYPES[ext];
  if (!type) throw new AppError(`Files of type ".${ext || '?'}" are not allowed.`, 422);
  if (allowedKinds && !allowedKinds.includes(type.kind)) throw new AppError(`Only ${allowedKinds.join(', ')} files are allowed here.`, 422);
  if (!type.magic(file.buffer.slice(0, 4100))) throw new AppError('The file content does not match its extension.', 422);
  if (file.size > config.uploads.maxSizeMb * 1024 * 1024) throw new AppError(`Files must be smaller than ${config.uploads.maxSizeMb} MB.`, 422);
  return { ext, ...type };
}

function datedDir() {
  const d = new Date();
  return path.join(String(d.getUTCFullYear()), String(d.getUTCMonth() + 1).padStart(2, '0'));
}

function safeBase(name) {
  return path.basename(name, path.extname(name)).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'file';
}

/** Store an uploaded file (multer memory file) and create a Media record. */
async function store(file, { userId = null, visibility = 'public', allowedKinds = null, alt = null, title = null } = {}) {
  const type = validateFile(file, allowedKinds);
  const baseDir = visibility === 'private' ? config.uploads.privateDir : config.uploads.publicDir;
  const rel = datedDir();
  const dir = path.join(baseDir, rel);
  fs.mkdirSync(dir, { recursive: true });
  const stem = `${safeBase(file.originalname)}-${crypto.randomBytes(5).toString('hex')}`;
  const filename = `${stem}.${type.ext}`;
  let buffer = file.buffer;
  let width = null; let height = null; const variants = {};

  if (sharp && type.kind === 'image' && RASTER.includes(type.ext)) {
    try {
      const img = sharp(buffer, { failOn: 'error' }).rotate();
      const meta = await img.metadata();
      // Compress the original (keeping format) and cap absurd dimensions at 2560px.
      let pipeline = sharp(buffer).rotate();
      if ((meta.width || 0) > 2560) pipeline = pipeline.resize({ width: 2560, withoutEnlargement: true });
      if (type.ext === 'png') pipeline = pipeline.png({ compressionLevel: 9, palette: false });
      else if (type.ext === 'webp') pipeline = pipeline.webp({ quality: 85 });
      else pipeline = pipeline.jpeg({ quality: 85, mozjpeg: true });
      const out = await pipeline.toBuffer({ resolveWithObject: true });
      if (out.data.length < buffer.length) buffer = out.data;
      width = out.info.width; height = out.info.height;
      if (visibility === 'public') {
        for (const [name, w] of Object.entries(IMAGE_SIZES)) {
          if (width && width <= w && name !== 'thumb') continue;
          const vName = `${stem}-${name}.webp`;
          await sharp(buffer).resize({ width: w, withoutEnlargement: true }).webp({ quality: 80 }).toFile(path.join(dir, vName));
          variants[name] = path.posix.join(rel.split(path.sep).join('/'), vName);
        }
      }
    } catch (e) {
      throw new AppError('This image could not be processed. It may be corrupt.', 422);
    }
  }

  fs.writeFileSync(path.join(dir, filename), buffer);
  return Media.create({
    filename,
    original_name: String(file.originalname).slice(0, 255),
    title: title || safeBase(file.originalname).replace(/-/g, ' '),
    mime_type: type.mime,
    extension: type.ext,
    kind: type.kind,
    size: buffer.length,
    width, height,
    path: path.posix.join(rel.split(path.sep).join('/'), filename),
    variants,
    alt_text: alt,
    visibility,
    uploaded_by: userId,
  });
}

function url(media, size = null) {
  if (!media) return null;
  if (typeof media === 'string') return media;
  if (media.visibility === 'private') return `/admin/media/${media.id}/download`;
  const v = media.variants || {};
  const p = (size && v[size]) || media.path;
  return `${config.uploads.publicUrl}/${p}`;
}

function srcset(media) {
  if (!media || media.visibility === 'private' || !media.variants) return '';
  const v = media.variants;
  const parts = [];
  for (const [name, w] of Object.entries(IMAGE_SIZES)) if (v[name]) parts.push(`${config.uploads.publicUrl}/${v[name]} ${w}w`);
  if (media.width) parts.push(`${config.uploads.publicUrl}/${media.path} ${media.width}w`);
  return parts.join(', ');
}

function absolutePath(media) {
  const base = media.visibility === 'private' ? config.uploads.privateDir : config.uploads.publicDir;
  const full = path.resolve(base, media.path);
  if (!full.startsWith(path.resolve(base))) throw new AppError('Invalid path', 400);
  return full;
}

async function remove(media) {
  const files = [media.path, ...Object.values(media.variants || {})];
  const base = media.visibility === 'private' ? config.uploads.privateDir : config.uploads.publicDir;
  for (const f of files) {
    const full = path.resolve(base, f);
    if (full.startsWith(path.resolve(base))) fs.rmSync(full, { force: true });
  }
  await media.destroy({ force: true });
}

/** Map of media ids -> Media, for resolving ids stored in section JSON. */
async function byIds(ids) {
  const clean = [...new Set(ids.filter((x) => Number.isInteger(Number(x)) && Number(x) > 0).map(Number))];
  if (!clean.length) return {};
  const rows = await Media.findAll({ where: { id: clean } });
  return Object.fromEntries(rows.map((m) => [m.id, m]));
}

const ACCEPT = Object.keys(TYPES).map((e) => `.${e}`).join(',');

module.exports = { store, url, srcset, absolutePath, remove, byIds, validateFile, TYPES, ACCEPT, hasSharp: () => !!sharp };
