#!/usr/bin/env node
/**
 * Inventories every piece of user-visible content in www/data (and JS strings)
 * so refactors can prove zero content loss.
 *
 * Usage:
 *   node scripts/inventory-content.mjs --save baseline.json
 *   node scripts/inventory-content.mjs --compare baseline.json
 */

import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const args = process.argv.slice(2);
const flagVal = (flag) => {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1] : null;
};

const readJson = (rel) => JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));

function extractJsStrings(dir) {
  const found = [];
  const walk = (d) => {
    for (const ent of fs.readdirSync(d, { withFileTypes: true })) {
      const full = path.join(d, ent.name);
      if (ent.isDirectory()) walk(full);
      else if (ent.name.endsWith('.js')) {
        const src = fs.readFileSync(full, 'utf8');
        const rel = path.relative(ROOT, full);
        const re = /(['"`])((?:\\.|(?!\1)[^\\]){3,})\1/g;
        let m;
        while ((m = re.exec(src))) {
          const s = m[2].replace(/\s+/g, ' ').trim();
          if (/[A-Za-z\u0600-\u06FF]/.test(s) && !s.startsWith('data:') && !s.includes('${') && !/^[a-z0-9_.:/-]+$/.test(s)) {
            found.push({ file: rel, text: s });
          }
        }
      }
    }
  };
  walk(dir);
  return found;
}

function buildInventory() {
  const curr = readJson('www/data/curriculum.json');
  const alpha = readJson('www/data/alphabet.json');
  const ref = readJson('www/data/reference.json');

  const itemIds = [];
  const lessonIds = [];
  const words = [];
  const sentences = [];
  const dialogues = [];
  const unitMeta = [];

  curr.units.forEach((u, ui) => {
    unitMeta.push({
      index: ui,
      level: u.level,
      title: u.title,
      icon: u.icon,
      kind: u.kind,
      summary: u.summary,
      grammarNote: u.grammarNote
    });
    const wList = u.words || [];
    const sList = u.sentences || [];
    wList.forEach((w, j) => {
      itemIds.push(`u${ui}w${j}`);
      words.push({ id: `u${ui}w${j}`, fa: w.fa, tr: w.tr, en: w.en, note: w.note || '', register: w.register || 'neutral' });
    });
    sList.forEach((s, j) => {
      itemIds.push(`u${ui}s${j}`);
      sentences.push({ id: `u${ui}s${j}`, fa: s.fa, tr: s.tr, en: s.en, note: s.note || '', register: s.register || 'neutral' });
    });
    (u.dialogue || []).forEach((d, j) => {
      dialogues.push({ unit: u.title, idx: j, speaker: d.speaker, fa: d.fa, tr: d.tr, en: d.en });
    });

    // Mirror exact lesson ID generation from www/js/data.js
    const half = Math.ceil(wList.length / 2);
    let li = 0;
    if (wList.length) {
      lessonIds.push(`u${ui}l${li++}`);
      if (wList.length > half) lessonIds.push(`u${ui}l${li++}`);
    }
    if (sList.length) {
      if (!wList.length && sList.length > 4) {
        lessonIds.push(`u${ui}l${li++}`);
        lessonIds.push(`u${ui}l${li++}`);
      } else {
        lessonIds.push(`u${ui}l${li++}`);
      }
    }
    lessonIds.push(`u${ui}l${li++}`);
  });

  const vowels = [];
  for (const [grp, list] of Object.entries(ref.vowels || {})) {
    for (const v of list) {
      vowels.push({ grp, mark: v.mark, name: v.name, faName: v.faName, sound: v.sound, note: v.note, examples: v.examples });
    }
  }

  const jsStrings = extractJsStrings(path.join(ROOT, 'www/js'));

  return {
    counts: {
      levels: curr.levels.length,
      units: curr.units.length,
      lessons: lessonIds.length,
      words: words.length,
      sentences: sentences.length,
      dialogues: dialogues.length,
      alphabet: alpha.length,
      vowels: vowels.length,
      vowelExamples: vowels.reduce((a, v) => a + (v.examples || []).length, 0),
      specialLetters: (ref.specialLetters || []).length,
      specialPairs: (ref.specialLetters || []).reduce((a, s) => a + (s.pairs || []).length, 0),
      letterJoining: (ref.letterJoining || []).length,
      verbStems: (ref.verbStems || []).length,
      grammarGuide: (ref.grammarGuide || []).length,
      cognates: Object.keys(ref.cognates || {}).length,
      history: (ref.history || []).length,
      itemIds: itemIds.length,
      lessonIds: lessonIds.length,
      jsStrings: jsStrings.length
    },
    levels: curr.levels,
    units: unitMeta,
    itemIds,
    lessonIds,
    words,
    sentences,
    dialogues,
    alphabet: alpha,
    vowels,
    specialLetters: ref.specialLetters || [],
    letterJoining: ref.letterJoining || [],
    verbStems: ref.verbStems || [],
    grammarGuide: ref.grammarGuide || [],
    cognates: ref.cognates || {},
    history: ref.history || [],
    jsStrings
  };
}

function compare(base, cur) {
  const issues = [];
  const checkSet = (label, aArr, bArr, keyFn = (x) => JSON.stringify(x)) => {
    const bSet = new Set(bArr.map(keyFn));
    const missing = aArr.filter((x) => !bSet.has(keyFn(x)));
    if (missing.length) {
      issues.push(`${label}: ${missing.length} missing (e.g. ${missing.slice(0, 5).map(keyFn).join(' | ')})`);
    }
  };

  checkSet('levels', base.levels, cur.levels, (l) => `${l.code}:${l.name}`);
  checkSet('unit indices', base.units, cur.units, (u) => `${u.index}:${u.title}`);
  checkSet('itemIds', base.itemIds, cur.itemIds, (x) => x);
  checkSet('lessonIds', base.lessonIds, cur.lessonIds, (x) => x);
  checkSet('words (id+fa+en)', base.words, cur.words, (w) => `${w.id}|${w.fa}|${w.en}`);
  checkSet('sentences (id+fa+en)', base.sentences, cur.sentences, (s) => `${s.id}|${s.fa}|${s.en}`);
  checkSet('dialogues (unit+fa)', base.dialogues, cur.dialogues, (d) => `${d.unit}|${d.fa}`);
  checkSet('alphabet chars', base.alphabet, cur.alphabet, (l) => l.char);
  checkSet('vowels', base.vowels, cur.vowels, (v) => `${v.grp}|${v.name}`);
  checkSet('vowelExamples', base.vowels.flatMap((v) => v.examples), cur.vowels.flatMap((v) => v.examples), (e) => `${e.fa}|${e.en}`);
  checkSet('specialLetters', base.specialLetters, cur.specialLetters, (s) => s.char);
  checkSet('specialPairs', base.specialLetters.flatMap((s) => s.pairs), cur.specialLetters.flatMap((s) => s.pairs), (p) => `${p.fa}|${p.en}`);
  checkSet('letterJoining', base.letterJoining, cur.letterJoining, (j) => j.word);
  checkSet('verbStems', base.verbStems, cur.verbStems, (v) => `${v.inf}|${v.past}|${v.pres}`);
  checkSet('grammarGuide', base.grammarGuide, cur.grammarGuide, (g) => g.title);
  checkSet('cognates', Object.entries(base.cognates), Object.entries(cur.cognates), ([k, v]) => `${k}=${v}`);
  checkSet('history', base.history, cur.history, (h) => h.era);

  console.log('=== Content Inventory Comparison ===');
  for (const [k, bv] of Object.entries(base.counts)) {
    const cv = cur.counts[k];
    const delta = cv - bv;
    console.log(`  ${k.padEnd(16)} ${String(bv).padStart(4)} -> ${String(cv).padStart(4)} (${delta >= 0 ? '+' : ''}${delta})`);
  }

  // Note removed JS strings (filtering out Gemini/dev text is reviewed manually)
  const curJsSet = new Set(cur.jsStrings.map((x) => x.text));
  const droppedJs = [...new Set(base.jsStrings.map((x) => x.text))].filter((t) => !curJsSet.has(t));
  console.log(`\nChanged/removed JS strings (for manual check, Gemini/dev text excepted): ${droppedJs.length}`);
  if (droppedJs.length) {
    droppedJs.slice(0, 40).forEach((s) => console.log(`  - ${s}`));
    if (droppedJs.length > 40) console.log(`  ... and ${droppedJs.length - 40} more`);
  }

  if (issues.length) {
    console.error('\nCONTENT LOSS DETECTED:');
    issues.forEach((i) => console.error(`  ! ${i}`));
    process.exit(1);
  }
  console.log('\nPASS: Zero data content lost; all item and lesson IDs preserved.');
}

const inv = buildInventory();
const savePath = flagVal('--save');
const cmpPath = flagVal('--compare');

if (savePath) {
  fs.mkdirSync(path.dirname(path.resolve(savePath)), { recursive: true });
  fs.writeFileSync(savePath, JSON.stringify(inv, null, 2), 'utf8');
  console.log(`Saved inventory to ${savePath}`);
  console.log(JSON.stringify(inv.counts, null, 2));
} else if (cmpPath) {
  const base = JSON.parse(fs.readFileSync(cmpPath, 'utf8'));
  compare(base, inv);
} else {
  console.log(JSON.stringify(inv.counts, null, 2));
}
