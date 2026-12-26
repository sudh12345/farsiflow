import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const { normalizeFa } = await import('../www/js/dict.js');

const ref = JSON.parse(fs.readFileSync('www/data/reference.json', 'utf8'));
const poets = JSON.parse(fs.readFileSync('www/data/poets.json', 'utf8'));
const dictManifest = JSON.parse(fs.readFileSync('www/dict/manifest.json', 'utf8'));

test('letterJoining has 100+ graded 2-5 letter words with valid distractors and all 7 non-connectors', () => {
  const list = ref.letterJoining;
  assert.ok(list.length >= 100, `Expected >= 100 words, got ${list.length}`);

  let prevLen = 0;
  const seen = new Set();
  for (const e of list) {
    assert.ok(Array.isArray(e.parts) && e.parts.length >= 2 && e.parts.length <= 5, `Bad parts length for ${e.word}`);
    assert.ok(e.parts.length >= prevLen, `Not ordered by length at ${e.word} (${e.parts.length} < ${prevLen})`);
    prevLen = e.parts.length;
    assert.equal(e.parts.join(''), e.word, `parts do not join to word for ${e.word}`);
    assert.ok(!seen.has(e.word), `Duplicate word ${e.word}`);
    seen.add(e.word);
    assert.ok(e.tr && e.en && e.tip, `Missing metadata for ${e.word}`);
    assert.equal(e.distractors.length, 3, `Expected 3 distractors for ${e.word}`);
    assert.equal(new Set(e.distractors).size, 3, `Duplicate distractors for ${e.word}`);
    const normWord = normalizeFa(e.word);
    for (const d of e.distractors) {
      assert.notEqual(d, e.word, `Distractor matches word ${e.word}`);
      assert.notEqual(normalizeFa(d), normWord, `Normalized distractor matches word ${e.word}: ${d}`);
    }
  }

  for (const nc of ['ا', 'د', 'ذ', 'ر', 'ز', 'ژ', 'و']) {
    assert.ok(list.some((e) => e.parts.includes(nc)), `Missing non-connector ${nc}`);
  }
});

test('poets.json includes all 8 classical poets with Ganjoor sources and PD offline artwork', () => {
  const ids = poets.map((p) => p.id);
  for (const want of ['rudaki', 'ferdowsi', 'khayyam', 'nizami', 'attar', 'rumi', 'saadi', 'hafez']) {
    assert.ok(ids.includes(want), `Missing poet ${want}`);
  }
  for (const p of poets) {
    assert.ok(p.name && p.faName && p.dates && p.datesNote && p.bio, `Incomplete bio for ${p.id}`);
    assert.ok(Array.isArray(p.facts) && p.facts.length >= 3 && p.facts.length <= 4, `Expected 3-4 facts for ${p.id}`);
    assert.ok(Array.isArray(p.works) && p.works.length >= 1, `Missing works for ${p.id}`);
    assert.ok(Array.isArray(p.couplets) && p.couplets.length >= 1 && p.couplets.length <= 2, `Expected 1-2 couplets for ${p.id}`);
    for (const c of p.couplets) {
      assert.ok(c.fa && c.tr && c.en, `Incomplete couplet for ${p.id}`);
      assert.match(c.sourceUrl, /^https:\/\/ganjoor\.net\//, `Couplet missing Ganjoor source for ${p.id}`);
    }
    assert.ok(fs.existsSync(path.join('www', p.artwork.src)), `Missing artwork file ${p.artwork.src}`);
    assert.match(p.artwork.license, /public domain|cc0/i, `Non-PD artwork license for ${p.id}: ${p.artwork.license}`);
    assert.match(p.artwork.note, /artistic/i, `Missing artistic depiction note for ${p.id}`);
  }
});

test('dictionary normalization handles Arabic forms, ZWNJ half-spaces, and diacritics', () => {
  assert.equal(normalizeFa('كتاب'), normalizeFa('کتاب'));
  assert.equal(normalizeFa('زيبا'), normalizeFa('زیبا'));
  assert.equal(normalizeFa('می‌روم'), normalizeFa('میروم'));
  assert.equal(normalizeFa('سَلامٌ'), normalizeFa('سلام'));
  assert.equal(normalizeFa('آب'), normalizeFa('اب'));
  assert.equal(normalizeFa('سؤال'), normalizeFa('سوال'));
});

test('dictionary shards are built, family-safe, CC BY-SA credited, and contain no TTS hooks', () => {
  assert.equal(dictManifest.license, 'CC BY-SA 4.0');
  assert.match(dictManifest.source, /kaikki/i);
  assert.ok(dictManifest.entryCount >= 10000, `Expected >= 10000 entries, got ${dictManifest.entryCount}`);
  assert.ok(dictManifest.totalBytes > 500_000 && dictManifest.totalBytes < 10_000_000);

  const dictSrc = fs.readFileSync('www/js/dict.js', 'utf8');
  assert.doesNotMatch(dictSrc, /speechSynthesis|NativeTTS|speak\(|audio\.js/i);

  const badFa = new Set(['کیر', 'کس', 'کون', 'جنده', 'گاییدن', 'کص', 'جاکش', 'قحبه', 'دیوث', 'فاحشه']);
  for (const b of dictManifest.faBuckets) {
    const fp = path.join('www/dict', b.file);
    assert.ok(fs.existsSync(fp), `Missing shard ${b.file}`);
    const rows = JSON.parse(fs.readFileSync(fp, 'utf8'));
    for (const row of rows) {
      assert.ok(!badFa.has(normalizeFa(row[0])), `Unsafe entry leaked into ${b.file}: ${row[0]}`);
    }
  }
});

test('splash HTML and Android dark theme plugin exist and match theme backgrounds', () => {
  const indexHtml = fs.readFileSync('www/index.html', 'utf8');
  assert.match(indexHtml, /id="app-splash"/);
  assert.match(indexHtml, /فارسی‌فلو/);
  assert.match(indexHtml, /prefers-reduced-motion/);
  assert.match(indexHtml, /#f6f1e7/);
  assert.match(indexHtml, /#0f181d/);
  assert.ok(fs.existsSync('android-src/SystemThemePlugin.java'));
});
