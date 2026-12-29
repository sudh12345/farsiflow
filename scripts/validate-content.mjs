#!/usr/bin/env node
/**
 * Comprehensive content validator for FarsiFlow.
 * Checks curriculum, stable IDs, migration map, alphabet, reference data,
 * poets & artwork, dictionary shards & licensing, internal HTML links,
 * and (with --check-audio) full Piper audio manifest coverage.
 */

import fs from 'node:fs';
import path from 'node:path';
import { normalizePersianForSearch } from '../www/js/domain/persian-text.js';

const ROOT = process.cwd();
const checkAudio = process.argv.includes('--check-audio');

const curriculum = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/data/curriculum.json'), 'utf8'));
const alphabet = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/data/alphabet.json'), 'utf8'));

const errors = [];
const warnings = [];
const uniqueFa = new Set();

const VALID_CEFR = new Set(['A1', 'A2', 'B1', 'B2', 'C1', 'C2']);
const VALID_REGISTERS = new Set(['neutral', 'formal', 'spoken', 'literary', undefined]);

if (!Array.isArray(curriculum.levels) || curriculum.levels.length === 0) {
  errors.push('curriculum.levels must be a non-empty array');
} else {
  for (const lv of curriculum.levels) {
    if (!VALID_CEFR.has(lv.code)) {
      errors.push(`Invalid CEFR code: ${lv.code}`);
    }
  }
}
if (!Array.isArray(curriculum.units) || curriculum.units.length === 0) {
  errors.push('curriculum.units must be a non-empty array');
}

const seenUnitIds = new Set();
const seenItemIds = new Set();
const seenWordFa = new Map();
let duplicateVocabCount = 0;
let wordCount = 0;
let sentenceCount = 0;
let dialogueLineCount = 0;

curriculum.units.forEach((unit, idx) => {
  if (!unit.title) errors.push(`Unit #${idx} missing title`);
  if (!unit.stableId) {
    errors.push(`Unit #${idx} ("${unit.title}") missing stableId`);
  } else if (seenUnitIds.has(unit.stableId)) {
    errors.push(`Duplicate unit stableId: ${unit.stableId}`);
  } else {
    seenUnitIds.add(unit.stableId);
  }

  if (typeof unit.level !== 'number' || !curriculum.levels[unit.level]) {
    errors.push(`Unit "${unit.title}" has invalid level index: ${unit.level}`);
  }
  if (!unit.grammarNote) warnings.push(`Unit "${unit.title}" is missing grammarNote`);
  const wLen = (unit.words || []).length;
  const sLen = (unit.sentences || []).length;
  if (wLen === 0 && sLen === 0) errors.push(`Unit "${unit.title}" has no words or sentences`);

  for (const w of unit.words || []) {
    if (!w.fa || !w.tr || !w.en) errors.push(`Incomplete word in "${unit.title}": ${JSON.stringify(w)}`);
    if (!w.id) errors.push(`Word "${w.fa}" in "${unit.title}" missing stable id`);
    else if (seenItemIds.has(w.id)) errors.push(`Duplicate stable item id: ${w.id}`);
    else seenItemIds.add(w.id);

    if (!VALID_REGISTERS.has(w.register)) errors.push(`Invalid register "${w.register}" on word "${w.fa}"`);
    const normFa = normalizePersianForSearch(w.fa);
    if (seenWordFa.has(normFa)) {
      duplicateVocabCount++;
    } else {
      seenWordFa.set(normFa, unit.title);
    }
    uniqueFa.add(w.fa.trim());
    wordCount++;
  }
  for (const s of unit.sentences || []) {
    if (!s.fa || !s.tr || !s.en) errors.push(`Incomplete sentence in "${unit.title}": ${JSON.stringify(s)}`);
    if (!s.id) errors.push(`Sentence "${s.fa}" in "${unit.title}" missing stable id`);
    else if (seenItemIds.has(s.id)) errors.push(`Duplicate stable item id: ${s.id}`);
    else seenItemIds.add(s.id);

    if (!VALID_REGISTERS.has(s.register)) errors.push(`Invalid register "${s.register}" on sentence "${s.fa}"`);
    uniqueFa.add(s.fa.trim());
    sentenceCount++;
  }
  for (const d of unit.dialogue || []) {
    if (!d.speaker || !d.fa || !d.tr || !d.en) errors.push(`Incomplete dialogue line in "${unit.title}": ${JSON.stringify(d)}`);
    if (!VALID_REGISTERS.has(d.register)) errors.push(`Invalid register "${d.register}" on dialogue line "${d.fa}"`);
    uniqueFa.add(d.fa.trim());
    dialogueLineCount++;
  }
});

if (duplicateVocabCount > 0) {
  warnings.push(`${duplicateVocabCount} Persian word forms appear in multiple units (homographs or cross-level review — preserved).`);
}

// Validate legacy -> stable ID migration map
const migPath = path.join(ROOT, 'www/data/id-migration.json');
if (!fs.existsSync(migPath)) {
  errors.push('www/data/id-migration.json missing');
} else {
  const mig = JSON.parse(fs.readFileSync(migPath, 'utf8'));
  const unitValues = new Set(Object.values(mig.units || {}));
  const itemValues = new Set(Object.values(mig.items || {}));
  const lessonValues = new Set(Object.values(mig.lessons || {}));
  if (unitValues.size !== curriculum.units.length) {
    errors.push(`id-migration.json unit count mismatch (${unitValues.size} vs ${curriculum.units.length})`);
  }
  if (itemValues.size !== wordCount + sentenceCount) {
    errors.push(`id-migration.json item count mismatch (${itemValues.size} vs ${wordCount + sentenceCount})`);
  }
  if (lessonValues.size < curriculum.units.length) {
    errors.push(`id-migration.json lesson map appears incomplete (${lessonValues.size})`);
  }
  for (const id of seenItemIds) {
    if (!itemValues.has(id)) errors.push(`Stable item id ${id} missing from id-migration.json`);
  }
}

// Alphabet validation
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

// Reference validation
const refPath = path.join(ROOT, 'www/data/reference.json');
if (fs.existsSync(refPath)) {
  const ref = JSON.parse(fs.readFileSync(refPath, 'utf8'));
  for (const grp of Object.values(ref.vowels || {})) {
    for (const v of grp || []) {
      for (const ex of v.examples || []) {
        if (!ex.tr || !ex.en) errors.push(`Incomplete vowel example: ${JSON.stringify(ex)}`);
        if (ex.plain || ex.fa) uniqueFa.add((ex.plain || ex.fa).trim());
      }
    }
  }
  for (const s of ref.specialLetters || []) {
    if (s.char) uniqueFa.add(s.char.trim());
    for (const p of s.pairs || []) {
      if (!p.fa || !p.tr || !p.en) errors.push(`Incomplete minimal pair for ${s.char}`);
      if (p.fa) uniqueFa.add(p.fa.trim());
    }
  }
  const seenJoin = new Set();
  for (const j of ref.letterJoining || []) {
    if (!j.word || !j.tr || !j.en || !Array.isArray(j.parts)) {
      errors.push(`Incomplete letterJoining entry: ${JSON.stringify(j)}`);
      continue;
    }
    if (seenJoin.has(j.word)) errors.push(`Duplicate letterJoining word: ${j.word}`);
    seenJoin.add(j.word);
    if (j.parts.join('') !== j.word) errors.push(`letterJoining parts mismatch for ${j.word}`);
    const normWord = normalizePersianForSearch(j.word);
    for (const d of j.distractors || []) {
      if (normalizePersianForSearch(d) === normWord) {
        errors.push(`letterJoining distractor matches target "${j.word}": "${d}"`);
      }
    }
    uniqueFa.add(j.word.trim());
  }
  for (const v of ref.verbStems || []) {
    if (!v.inf || !v.past || !v.pres || !v.en || !v.tr) {
      errors.push(`Incomplete verbStem entry: ${JSON.stringify(v)}`);
    }
    if (v.inf) uniqueFa.add(v.inf.trim());
    if (v.exPres) uniqueFa.add(v.exPres.split('/')[0].trim());
  }
  for (const g of ref.grammarGuide || []) {
    if (!g.title || !g.rule) errors.push(`Incomplete grammarGuide card: ${JSON.stringify(g)}`);
    for (const ex of g.examples || []) if (ex.fa) uniqueFa.add(ex.fa.trim());
  }
}

// Poets & attribution validation
const poetsPath = path.join(ROOT, 'www/data/poets.json');
if (fs.existsSync(poetsPath)) {
  const poets = JSON.parse(fs.readFileSync(poetsPath, 'utf8'));
  const seenPoets = new Set();
  for (const p of poets) {
    if (seenPoets.has(p.id)) errors.push(`Duplicate poet id: ${p.id}`);
    seenPoets.add(p.id);
    if (!p.sourceUrl) errors.push(`Poet ${p.id} missing sourceUrl attribution`);
    if (!p.artwork?.src || !fs.existsSync(path.join(ROOT, 'www', p.artwork.src))) {
      errors.push(`Missing poet artwork for ${p.id}: ${p.artwork?.src}`);
    }
    if (!p.artwork?.license || !p.artwork?.credit) {
      errors.push(`Missing artwork license/credit for ${p.id}`);
    }
    for (const c of p.couplets || []) {
      if (!c.fa || !c.tr || !c.en || !c.sourceUrl) {
        errors.push(`Incomplete couplet or missing source attribution for ${p.id}`);
      }
      if (c.fa) uniqueFa.add(c.fa.trim());
    }
  }
}

// Dictionary shard & licensing validation
const dictManifestPath = path.join(ROOT, 'www/dict/manifest.json');
if (fs.existsSync(dictManifestPath)) {
  const dm = JSON.parse(fs.readFileSync(dictManifestPath, 'utf8'));
  if (!dm.source || !dm.license || !dm.licenseUrl) {
    errors.push('Dictionary manifest missing source or license attribution');
  }
  let byteSum = 0;
  for (const f of dm.files || []) {
    const fp = path.join(ROOT, 'www/dict', f);
    if (!fs.existsSync(fp)) {
      errors.push(`Missing dictionary shard: www/dict/${f}`);
      continue;
    }
    byteSum += fs.statSync(fp).size;
  }
  if (byteSum !== dm.totalBytes) {
    errors.push(`Dictionary manifest totalBytes mismatch (manifest=${dm.totalBytes}, disk=${byteSum})`);
  }
  for (const b of dm.faBuckets || []) {
    const fp = path.join(ROOT, 'www/dict', b.file);
    if (!fs.existsSync(fp)) continue;
    const rows = JSON.parse(fs.readFileSync(fp, 'utf8'));
    const seen = new Set();
    for (const r of rows) {
      const k = `${r[0]}|${r[2]}`;
      if (seen.has(k)) errors.push(`Duplicate dictionary entry in ${b.file}: ${k}`);
      seen.add(k);
    }
  }
}

// Check internal HTML references exist
for (const htmlFile of ['index.html', 'about.html', 'privacy.html']) {
  const hp = path.join(ROOT, 'www', htmlFile);
  if (!fs.existsSync(hp)) {
    errors.push(`Missing HTML file: www/${htmlFile}`);
    continue;
  }
  const src = fs.readFileSync(hp, 'utf8');
  for (const m of src.matchAll(/(?:href|src)="([^"#?]+)"/g)) {
    const ref = m[1];
    if (/^(https?:|data:|mailto:|javascript:|\.)/.test(ref)) continue;
    const fp = path.join(ROOT, 'www', ref);
    if (!fs.existsSync(fp)) {
      errors.push(`Broken internal reference in www/${htmlFile}: ${ref}`);
    }
  }
}

// Audio manifest coverage validation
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
    const missingFiles = Object.values(items)
      .map((v) => (typeof v === 'string' ? v : v?.file))
      .filter((f) => f && !fs.existsSync(path.join(ROOT, 'www/audio', f)));
    if (missingFiles.length) {
      errors.push(`Audio manifest references ${missingFiles.length} missing MP3 files (e.g. ${missingFiles.slice(0, 5).join(', ')})`);
    }
  }
}

console.log('Curriculum summary:');
console.log(`  Levels:          ${curriculum.levels.length}`);
console.log(`  Units:           ${curriculum.units.length}`);
console.log(`  Alphabet cards:  ${alphabet.length}`);
console.log(`  Word entries:    ${wordCount}`);
console.log(`  Sentences:       ${sentenceCount}`);
console.log(`  Dialogue lines:  ${dialogueLineCount}`);
console.log(`  Stable IDs:      ${seenUnitIds.size} units, ${seenItemIds.size} items`);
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
