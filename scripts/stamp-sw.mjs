#!/usr/bin/env node
/**
 * Stamps www/sw.js with:
 *   1. A deterministic per-build SHELL_CACHE version hash over all app-shell files.
 *   2. A complete PRECACHE_URLS array generated from the files in www/ (excluding
 *      sw.js, audio/, and dotfiles) so no script, style, font, icon, or data file
 *      can ever be missed.
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const ROOT = process.cwd();
const WWW = path.join(ROOT, 'www');
const SW_PATH = path.join(WWW, 'sw.js');

function collectFiles(dir, out = []) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    if (ent.name.startsWith('.')) continue;
    if (dir === WWW && (ent.name === 'sw.js' || ent.name === 'audio' || ent.name === 'dict')) continue;
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) collectFiles(full, out);
    else if (ent.isFile()) out.push(full);
  }
  return out;
}

const files = collectFiles(WWW);
const relPaths = files
  .map((file) => path.relative(WWW, file).split(path.sep).join('/'))
  .sort((a, b) => a.localeCompare(b));

const precacheUrls = ['./', ...relPaths.map((p) => `./${p}`)];

const hash = crypto.createHash('sha256');
for (let i = 0; i < files.length; i++) {
  const full = path.join(WWW, relPaths[i]);
  hash.update(relPaths[i]);
  hash.update('\0');
  hash.update(fs.readFileSync(full));
  hash.update('\0');
}
const version = hash.digest('hex').slice(0, 10);

const src = fs.readFileSync(SW_PATH, 'utf8');
const cacheRe = /const SHELL_CACHE = 'farsiflow-shell-[^']*';/;
const listRe = /const PRECACHE_URLS = \[[\s\S]*?\];/;

if (!cacheRe.test(src)) {
  throw new Error('Could not find SHELL_CACHE declaration in www/sw.js');
}
if (!listRe.test(src)) {
  throw new Error('Could not find PRECACHE_URLS declaration in www/sw.js');
}

const formattedUrls = `const PRECACHE_URLS = [\n${precacheUrls.map((u) => `  '${u.replace(/'/g, "\\'")}'`).join(',\n')}\n];`;

const next = src
  .replace(cacheRe, `const SHELL_CACHE = 'farsiflow-shell-${version}';`)
  .replace(listRe, formattedUrls);

fs.writeFileSync(SW_PATH, next, 'utf8');
console.log(`Stamped www/sw.js -> farsiflow-shell-${version} (${precacheUrls.length} precached URLs)`);
