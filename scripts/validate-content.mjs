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
let dialogueLineCount = 0;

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
  for (const d of unit.dialogue || []) {
    if (!d.speaker || !d.fa || !d.tr || !d.en) errors.push(`Incomplete dialogue line in "${unit.title}": ${JSON.stringify(d)}`);
    uniqueFa.add(d.fa.trim());
    dialogueLineCount++;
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

const refPath = path.join(ROOT, 'www/data/reference.json');
if (fs.existsSync(refPath)) {
  const ref = JSON.parse(fs.readFileSync(refPath, 'utf8'));
  for (const grp of Object.values(ref.vowels || {})) {
    for (const v of grp || []) {
      for (const ex of v.examples || []) {
        if (ex.plain || ex.fa) uniqueFa.add((ex.plain || ex.fa).trim());
      }
    }
  }
  for (const s of ref.specialLetters || []) {
    if (s.char) uniqueFa.add(s.char.trim());
    for (const p of s.pairs || []) if (p.fa) uniqueFa.add(p.fa.trim());
  }
  for (const j of ref.letterJoining || []) {
    if (j.word) uniqueFa.add(j.word.trim());
  }
  for (const v of ref.verbStems || []) {
    if (v.inf) uniqueFa.add(v.inf.trim());
    if (v.exPres) uniqueFa.add(v.exPres.split('/')[0].trim());
  }
  for (const g of ref.grammarGuide || []) {
    for (const ex of g.examples || []) if (ex.fa) uniqueFa.add(ex.fa.trim());
  }
}
const poetsPath = path.join(ROOT, 'www/data/poets.json');
if (fs.existsSync(poetsPath)) {
  const poets = JSON.parse(fs.readFileSync(poetsPath, 'utf8'));
  for (const p of poets) {
    for (const c of p.couplets || []) if (c.fa) uniqueFa.add(c.fa.trim());
  }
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
console.log(`  Dialogue lines:  ${dialogueLineCount}`);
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
