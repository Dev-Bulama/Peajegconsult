#!/usr/bin/env node
'use strict';
/**
 * Rebuilds public/css with Tailwind when it is installed (development).
 * On a production install (NODE_ENV=production, no devDependencies) Tailwind is absent:
 * the precompiled CSS committed in public/css is used as is, and the build succeeds.
 */
const { spawnSync } = require('child_process');
const path = require('path');
const fs = require('fs');

const root = path.join(__dirname, '..');
const bin = path.join(root, 'node_modules', '.bin', process.platform === 'win32' ? 'tailwindcss.cmd' : 'tailwindcss');
if (!fs.existsSync(bin)) {
  console.log('Tailwind is not installed (production install): using the precompiled CSS in public/css.');
  process.exit(0);
}
for (const [config, input, output] of [
  ['tailwind.config.js', 'src/styles/site.css', 'public/css/site.css'],
  ['tailwind.admin.config.js', 'src/styles/admin.css', 'public/css/admin.css'],
]) {
  const r = spawnSync(bin, ['-c', config, '-i', input, '-o', output, '--minify'], { cwd: root, stdio: 'inherit', shell: process.platform === 'win32' });
  if (r.status !== 0) process.exit(r.status || 1);
}
