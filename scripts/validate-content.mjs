#!/usr/bin/env node
/**
 * Validates FarsiFlow curriculum & alphabet datasets and reports stats.
 * Pass --check-audio to verify www/audio/manifest.json covers every item.
 */

import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const checkAudio = process.argv.includes('--check-audio');

const curriculum = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/data/curriculum.json'), 'utf8'));
const alphabet = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/data/alphabet.json'), 'utf8'));

const errors = [];
const warnings = [];
const uniqueFa = new Set();

if (!Array.isArray(curriculum.levels) || curriculum.levels.length === 0) {
  errors.push('curriculum.levels must be a non-empty array');
}
if (!Array.isArray(curriculum.units) || curriculum.units.length === 0) {
  errors.push('curriculum.units must be a non-empty array');
}

let wordCount = 0;
let sentenceCount = 0;

curriculum.units.forEach((unit, idx) => {
  if (!unit.title) errors.push(`Unit #${idx} missing title`);
  if (typeof unit.level !== 'number' || !curriculum.levels[unit.level]) {
    errors.push(`Unit "${unit.title}" has invalid level index: ${unit.level}`);
  }
  if (!unit.grammarNote) warnings.push(`Unit "${unit.title}" is missing grammarNote`);
  const wLen = (unit.words || []).length;
  const sLen = (unit.sentences || []).length;
  if (wLen === 0 && sLen === 0) errors.push(`Unit "${unit.title}" has no words or sentences`);

  for (const w of unit.words || []) {
    if (!w.fa || !w.tr || !w.en) errors.push(`Incomplete word in "${unit.title}": ${JSON.stringify(w)}`);
    uniqueFa.add(w.fa.trim());
    wordCount++;
  }
  for (const s of unit.sentences || []) {
    if (!s.fa || !s.tr || !s.en) errors.push(`Incomplete sentence in "${unit.title}": ${JSON.stringify(s)}`);
    uniqueFa.add(s.fa.trim());
    sentenceCount++;
  }
});

if (!Array.isArray(alphabet) || alphabet.length !== 33) {
  warnings.push(`Expected 33 alphabet entries (32 letters + آ), got ${alphabet?.length}`);
}

const seenChars = new Set();
for (const l of alphabet) {
  if (seenChars.has(l.char)) errors.push(`Duplicate alphabet char: ${l.char}`);
  seenChars.add(l.char);
  if (!l.forms?.iso || !l.forms?.ini || !l.forms?.med || !l.forms?.fin) {
    errors.push(`Missing contextual forms for letter ${l.char}`);
  }
  uniqueFa.add(l.char.trim());
  if (l.example?.fa) uniqueFa.add(l.example.fa.trim());
}

if (checkAudio) {
  const manifestPath = path.join(ROOT, 'www/audio/manifest.json');
  if (!fs.existsSync(manifestPath)) {
    errors.push('www/audio/manifest.json not found');
  } else {
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    const items = manifest.items || manifest;
    const missing = [...uniqueFa].filter((fa) => !items[fa]);
    if (missing.length) {
      errors.push(`Audio manifest missing ${missing.length} items (e.g. ${missing.slice(0, 5).join(', ')})`);
    }
  }
}

console.log(`Curriculum summary:`);
console.log(`  Levels:          ${curriculum.levels.length}`);
console.log(`  Units:           ${curriculum.units.length}`);
console.log(`  Alphabet cards:  ${alphabet.length}`);
console.log(`  Word entries:    ${wordCount}`);
console.log(`  Sentences:       ${sentenceCount}`);
console.log(`  Unique audio:    ${uniqueFa.size}`);

if (warnings.length) {
  console.warn('\nWarnings:');
  warnings.forEach((w) => console.warn(`  - ${w}`));
}
if (errors.length) {
  console.error('\nErrors:');
  errors.forEach((e) => console.error(`  - ${e}`));
  process.exit(1);
}
console.log('\nValidation passed.');
