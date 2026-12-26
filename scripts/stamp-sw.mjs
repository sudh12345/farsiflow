#!/usr/bin/env node
/**
 * Stamps www/sw.js with a deterministic per-build cache version derived from
 * the contents of all precached app-shell files (HTML, CSS, JS, JSON, fonts).
 * Guarantees a service worker update never mixes old and new JS/CSS/HTML.
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const ROOT = process.cwd();
const WWW = path.join(ROOT, 'www');
const SW_PATH = path.join(WWW, 'sw.js');

function collectFiles(dir, out = []) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    if (ent.name === 'sw.js' || ent.name === 'audio') continue;
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) collectFiles(full, out);
    else out.push(full);
  }
  return out;
}

const hash = crypto.createHash('sha256');
for (const file of collectFiles(WWW)) {
  hash.update(path.relative(WWW, file));
  hash.update(fs.readFileSync(file));
}
const version = hash.digest('hex').slice(0, 10);

const src = fs.readFileSync(SW_PATH, 'utf8');
const next = src.replace(
  /const SHELL_CACHE = 'farsiflow-shell-[^']*';/,
  `const SHELL_CACHE = 'farsiflow-shell-${version}';`
);

if (next === src && !src.includes(`farsiflow-shell-${version}`)) {
  throw new Error('Could not find SHELL_CACHE declaration in www/sw.js');
}

fs.writeFileSync(SW_PATH, next, 'utf8');
console.log(`Stamped www/sw.js -> farsiflow-shell-${version}`);
