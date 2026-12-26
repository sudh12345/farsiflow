#!/usr/bin/env node
/**
 * Builds the optional offline Persian-English & English-Persian dictionary from
 * Wiktionary data extracted by kaikki.org (CC BY-SA 4.0).
 *
 * Usage:
 *   node scripts/build-dict.mjs --input=/path/to/kaikki-persian.jsonl
 *
 * Outputs sharded chunks under www/dict/:
 *   - manifest.json (metadata, word count, exact total byte size, shard lists, license)
 *   - fa-<key>.json (Persian -> English shards keyed by normalized first letter)
 *   - en-<a-z>.json (English -> Persian inverted index shards)
 *
 * Filters out offensive, vulgar, derogatory, slur, and adult entries so the
 * dictionary remains safe for all learners, including children.
 */

import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';

const args = process.argv.slice(2);
const flagVal = (name, def) => {
  const hit = args.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : def;
};

const INPUT = flagVal('input', '');
const OUT_DIR = path.resolve('www/dict');

if (!INPUT || !fs.existsSync(INPUT)) {
  console.error('Usage: node scripts/build-dict.mjs --input=/path/to/kaikki-persian.jsonl');
  process.exit(1);
}

// Keep in sync with normalizeDictText() in www/js/dict.js
export function normalizeFa(s) {
  return String(s || '')
    .replace(/[\u064b-\u065f\u0670\u06d6-\u06ed\u0640]/g, '') // diacritics & tatweel
    .replace(/[\u200c\u200d\u200e\u200f]/g, '') // ZWNJ / bidi controls
    .replace(/[يیى]/g, 'ی')
    .replace(/[كک]/g, 'ک')
    .replace(/[أإٱآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

const BAD_TAG_RE = /^(vulgar|offensive|derogatory|slur|profan|obscene|taboo|nsfw|ethnic-slur|pejorative|sex|sexual|erotic|pornographic|crude|rude|scatological|dysphemistic)/i;
const BAD_CAT_RE = /(vulgarit|profanit|slur|swear|sexual|erotic|pornograph|obscenity|prostitution|genital|reproductive|fetish|rape|incest)/i;
const BAD_TEXT_RE = /\b(fuck\w*|shit\w*|bitch\w*|bastard\w*|cunt\w*|cock\b|dick\w*|pussy|asshole\w*|arsehole\w*|whore\w*|slut\w*|prostitut\w*|brothel\w*|pimp\w*|rape\w*|rapist\w*|sodomy|sodomiz\w*|orgasm\w*|masturbat\w*|penis\w*|phallus|vagina\w*|clitoris|testicle\w*|scrotum|vulva|genital\w*|porn\w*|erotic\w*|fellatio|cunnilingus|semen|sperm|erection|dildo\w*|faggot\w*|nigger\w*|kike\b|spic\b|chink\b|wetback|retarded|motherfuck\w*|bullshit|goddamn|fornicat\w*|copulat\w*|intercourse|anal sex|oral sex|anus\b|rectum|buttock\w*|nipple\w*|boob\w*|incest\w*|bestiality|pedophil\w*|paedophil\w*|excrement|defecat\w*|urinate|urine\b|feces|faeces|fart\w*|turd\b|piss\w*|condom\w*|abort\w*|syphilis|gonorrhea|herpes|suicid\w*|self-harm)\b/i;

// Common offensive/vulgar Persian lemmas (safety net alongside English tags & glosses)
const BAD_FA = new Set([
  'کیر', 'کس', 'کون', 'جنده', 'گاییدن', 'گایدن', 'کص', 'جاکش', 'قحبه', 'لاشی', 'دیوث',
  'مادرجنده', 'حرومزاده', 'حرامزاده', 'عن', 'گه', 'گوز', 'گوزیدن', 'شاش', 'شاشیدن', 'ریدن',
  'سکس', 'لخت', 'فاحشه', 'فحش', 'ممه', 'بیضه', 'خایه', 'کونی', 'اوبنه', 'پفیوز', 'کثافت'
]);

const POS_LABELS = {
  noun: 'n.',
  verb: 'v.',
  adj: 'adj.',
  adv: 'adv.',
  pron: 'pron.',
  prep: 'prep.',
  conj: 'conj.',
  intj: 'interj.',
  num: 'num.',
  particle: 'part.',
  phrase: 'phr.',
  suffix: 'suf.',
  prefix: 'pref.',
  name: 'proper n.',
  det: 'det.',
  proverb: 'prov.'
};

function isUnsafeEntry(o) {
  const wNorm = normalizeFa(o.word || '');
  if (BAD_FA.has(wNorm)) return true;
  for (const c of o.categories || []) {
    const name = typeof c === 'string' ? c : c?.name || '';
    if (BAD_CAT_RE.test(name)) return true;
  }
  for (const t of o.tags || []) {
    if (BAD_TAG_RE.test(t)) return true;
  }
  return false;
}

function isUnsafeSense(s) {
  for (const t of s.tags || []) {
    if (BAD_TAG_RE.test(t)) return true;
  }
  for (const t of s.raw_tags || []) {
    if (BAD_TAG_RE.test(t)) return true;
  }
  for (const c of s.categories || []) {
    const name = typeof c === 'string' ? c : c?.name || '';
    if (BAD_CAT_RE.test(name)) return true;
  }
  const glossText = (s.glosses || []).join(' ');
  if (BAD_TEXT_RE.test(glossText)) return true;
  return false;
}

function isFormOfOnly(s) {
  const tags = s.tags || [];
  if (tags.includes('form-of') || tags.includes('alt-of') || tags.includes('inflection-of')) return true;
  const g = (s.glosses || [])[0] || '';
  return /^(alternative|archaic|obsolete|nonstandard|dated|misspelling|plural|past|present|imperative|inflection|variant|short|contraction|clipping|synonym)\s+(form|spelling|of)\b/i.test(g);
}

// Keep Persian-script words cleanly (reject Hebrew, Cyrillic, Latin-only, or pure punctuation)
function isValidPersianWord(w) {
  if (!w || w.length > 48) return false;
  if (!/[\u0621-\u064A\u067E\u0686\u0698\u06A9\u06AF\u06CC\u0622]/.test(w)) return false;
  if (/[\u0590-\u05FF\u0400-\u04FFa-zA-Z]/.test(w)) return false;
  if (/^[\u0600-\u06FF]/.test(w) === false && /^ـ/.test(w) === false) return false;
  return true;
}

// Group Persian first characters into 12 balanced shards
const FA_BUCKETS = [
  ['0', 'ابپ'],
  ['1', 'تثجچ'],
  ['2', 'حخ'],
  ['3', 'دذر'],
  ['4', 'زژس'],
  ['5', 'شصض'],
  ['6', 'طظعغ'],
  ['7', 'فق'],
  ['8', 'کگ'],
  ['9', 'لم'],
  ['10', 'نه'],
  ['11', 'وی']
];

function faBucket(word) {
  const n = normalizeFa(word).replace(/^ـ+/, '');
  const ch = n[0] || '';
  for (const [key, chars] of FA_BUCKETS) {
    if (chars.includes(ch)) return `fa-${key}`;
  }
  return 'fa-11';
}

const STOP_EN = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'into', 'used', 'form', 'one', 'who',
  'what', 'when', 'where', 'have', 'has', 'had', 'are', 'was', 'were', 'not', 'but', 'all',
  'any', 'can', 'may', 'its', 'his', 'her', 'our', 'your', 'some', 'more', 'most', 'very',
  'than', 'then', 'only', 'also', 'such', 'like', 'make', 'made', 'something', 'someone',
  'person', 'thing', 'especially', 'relating', 'pertaining', 'similar', 'usually', 'often'
]);

async function main() {
  fs.rmSync(OUT_DIR, { recursive: true, force: true });
  fs.mkdirSync(OUT_DIR, { recursive: true });

  const rl = readline.createInterface({
    input: fs.createReadStream(INPUT),
    crlfDelay: Infinity
  });

  const faShards = new Map(); // shardKey -> Array<[word, tr, pos, meanings, ex?]>
  const enShards = new Map(); // 'a'..'z' -> Map<wordKey, Array<[fa, tr, pos, gloss]>>
  const seenKeys = new Set();

  let totalRaw = 0;
  let skippedUnsafe = 0;
  let skippedForm = 0;
  let kept = 0;

  for await (const line of rl) {
    if (!line) continue;
    totalRaw++;
    let o;
    try { o = JSON.parse(line); } catch { continue; }
    if (!isValidPersianWord(o.word)) continue;
    if (isUnsafeEntry(o)) { skippedUnsafe++; continue; }

    const word = o.word.trim();
    const pos = POS_LABELS[o.pos] || o.pos || '';
    const tr = ((o.forms || []).find((f) => (f.tags || []).includes('romanization'))?.form || '').trim();

    const meanings = [];
    let example = null;
    for (const s of o.senses || []) {
      if (isUnsafeSense(s)) { skippedUnsafe++; continue; }
      if (isFormOfOnly(s)) continue;
      const g = (s.glosses || [])[0]?.trim();
      if (!g || g.length > 120) continue;
      if (!meanings.includes(g)) meanings.push(g);
      if (!example && Array.isArray(s.examples)) {
        const ex = s.examples.find((e) => e.type === 'example' && e.text && (e.translation || e.english) && e.text.length <= 100 && (e.translation || e.english).length <= 120 && !BAD_TEXT_RE.test(e.translation || e.english));
        if (ex) {
          example = [ex.text.replace(/\s+/g, ' ').trim(), (ex.translation || ex.english).replace(/\s+/g, ' ').trim()];
        }
      }
      if (meanings.length >= 3) break;
    }

    if (!meanings.length) { skippedForm++; continue; }
    const dedupKey = `${word}|${pos}`;
    if (seenKeys.has(dedupKey)) continue;
    seenKeys.add(dedupKey);

    const shard = faBucket(word);
    if (!faShards.has(shard)) faShards.set(shard, []);
    // Compact tuple: [word, tr, pos, meanings] or [word, tr, pos, meanings, [exFa, exEn]]
    const tuple = example ? [word, tr, pos, meanings, example] : [word, tr, pos, meanings];
    faShards.get(shard).push(tuple);
    kept++;

    // Build English -> Persian inverted shard entries from concise keywords
    const enTokens = new Set();
    for (const m of meanings) {
      const cleaned = m.toLowerCase().replace(/\([^)]*\)/g, ' ');
      for (const tok of cleaned.split(/[^a-z]+/)) {
        if (tok.length < 3 || tok.length > 24 || STOP_EN.has(tok)) continue;
        enTokens.add(tok);
      }
      // Keep first 3 keywords per meaning so English index stays compact
      if (enTokens.size >= 4) break;
    }
    const shortMeaning = meanings[0].length > 72 ? meanings[0].slice(0, 69) + '…' : meanings[0];
    for (const tok of enTokens) {
      const first = tok[0];
      if (!/[a-z]/.test(first)) continue;
      if (!enShards.has(first)) enShards.set(first, new Map());
      const map = enShards.get(first);
      if (!map.has(tok)) map.set(tok, []);
      const bucket = map.get(tok);
      // Cap per-keyword list to keep shards compact and snappy
      if (bucket.length < 24 && !bucket.some((x) => x[0] === word)) {
        bucket.push([word, tr, pos, shortMeaning]);
      }
    }
  }

  const filesMeta = [];
  let totalBytes = 0;

  // Sort & write Persian shards
  for (const [key] of FA_BUCKETS) {
    const shardName = `fa-${key}`;
    const list = (faShards.get(shardName) || []).sort((a, b) => a[0].localeCompare(b[0], 'fa'));
    const fileName = `${shardName}.json`;
    const json = JSON.stringify(list);
    fs.writeFileSync(path.join(OUT_DIR, fileName), json, 'utf8');
    const bytes = Buffer.byteLength(json, 'utf8');
    totalBytes += bytes;
    filesMeta.push({ file: fileName, bytes, count: list.length });
  }

  // Write English shards
  const enLetters = [];
  for (const ch of 'abcdefghijklmnopqrstuvwxyz') {
    const map = enShards.get(ch);
    if (!map || !map.size) continue;
    const obj = {};
    for (const k of [...map.keys()].sort()) obj[k] = map.get(k);
    const fileName = `en-${ch}.json`;
    const json = JSON.stringify(obj);
    fs.writeFileSync(path.join(OUT_DIR, fileName), json, 'utf8');
    const bytes = Buffer.byteLength(json, 'utf8');
    totalBytes += bytes;
    filesMeta.push({ file: fileName, bytes, count: map.size });
    enLetters.push(ch);
  }

  const manifest = {
    version: 1,
    source: 'Wiktionary via kaikki.org',
    sourceUrl: 'https://kaikki.org/dictionary/Persian/index.html',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    entryCount: kept,
    totalBytes,
    faBuckets: FA_BUCKETS.map(([k, chars]) => ({ file: `fa-${k}.json`, chars })),
    enLetters,
    files: filesMeta.map((f) => f.file)
  };
  fs.writeFileSync(path.join(OUT_DIR, 'manifest.json'), JSON.stringify(manifest), 'utf8');

  console.log({
    totalRaw,
    kept,
    skippedUnsafe,
    skippedForm,
    shards: filesMeta.length,
    totalMB: (totalBytes / (1024 * 1024)).toFixed(2)
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
