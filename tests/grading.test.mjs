import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

globalThis.fetch = async (p) => ({
  ok: true,
  json: async () => JSON.parse(fs.readFileSync(`www/${p}`, 'utf8'))
});

const { DB, loadData } = await import('../www/js/data.js');
const { isTypingCorrect, isPersianTypingCorrect, canType, buildLessonQueue } = await import('../www/js/exercises.js');
const { richText, esc } = await import('../www/js/ui.js');

await loadData();

test('isTypingCorrect accepts approximate transliteration and rejects empty/wrong input', () => {
  assert.equal(isTypingCorrect('salaam', 'salaam'), true);
  assert.equal(isTypingCorrect('salam', 'salaam'), true);
  assert.equal(isTypingCorrect('behtarin', 'behtarin'), true);
  assert.equal(isTypingCorrect('behtarn', 'behtarin'), true); // Levenshtein <= 1
  assert.equal(isTypingCorrect('  ', 'salaam'), false);
  assert.equal(isTypingCorrect('khodaahafez', 'salaam'), false);
});

test('isPersianTypingCorrect normalizes Arabic variants, diacritics, madd, and ZWNJ', () => {
  assert.equal(isPersianTypingCorrect('كتاب', 'کتاب'), true);
  assert.equal(isPersianTypingCorrect('ميدانم', 'می‌دانم'), true);
  assert.equal(isPersianTypingCorrect('اب', 'آب'), true);
  assert.equal(isPersianTypingCorrect('سوال', 'سؤال'), true);
  assert.equal(isPersianTypingCorrect('معلّم', 'معلم'), true);
  assert.equal(isPersianTypingCorrect('سلام', 'خداحافظ'), false);
  assert.equal(isPersianTypingCorrect('', 'سلام'), false);
});

test('richText isolates inline Persian runs and safely escapes HTML', () => {
  const out = richText('Formal (کتابی) <script>');
  assert.ok(out.includes('class="fa-inline" lang="fa" dir="rtl"'));
  assert.ok(out.includes('کتابی'));
  assert.ok(out.includes('&lt;script&gt;'));
  assert.equal(esc('<b>"x"</b>'), '&lt;b&gt;&quot;x&quot;&lt;/b&gt;');
});

test('curriculum preserves all 6 levels, 49 units, 193 lessons, and builds valid queues', () => {
  assert.equal(DB.levels.length, 6);
  assert.equal(DB.units.length, 49);
  assert.equal(DB.lessons.length, 193);
  assert.equal(DB.alphabet.length, 33);
  assert.ok(DB.ref.verbStems.length >= 26);
  assert.ok(Object.keys(DB.ref.cognates).length >= 66);

  for (const lesson of DB.lessons) {
    const q = buildLessonQueue(lesson);
    assert.ok(q.length > 0 && q.length <= 16, `bad queue length for ${lesson.id}`);
  }
  assert.equal(canType(DB.items.find((x) => x.fa === 'سلام')), true);
});
