import test from 'node:test';
import assert from 'node:assert/strict';

const {
  normalizePersianForSearch,
  normalizePersianForTyping,
  normalizePersianForDisplay,
  toLatinDigits,
  hasPersianScript,
  spokenFormForTTS
} = await import('../www/js/persian-text.js');
const { isPersianTypingCorrect } = await import('../www/js/domain/grading.js');

test('normalizePersianForSearch folds Arabic variants, diacritics, tatweel, ZWNJ, bidi marks, and digits', () => {
  assert.equal(normalizePersianForSearch('كتاب'), normalizePersianForSearch('کتاب'));
  assert.equal(normalizePersianForSearch('زيبا'), normalizePersianForSearch('زیبا'));
  assert.equal(normalizePersianForSearch('على'), normalizePersianForSearch('علی'));
  assert.equal(normalizePersianForSearch('كـــتاب'), normalizePersianForSearch('کتاب'));
  assert.equal(normalizePersianForSearch('می‌دانم'), normalizePersianForSearch('میدانم'));
  assert.equal(normalizePersianForSearch('\u200Fسَلامٌ\u200E'), 'سلام');
  assert.equal(normalizePersianForSearch('\u202Bآب\u202C'), 'اب');
  assert.equal(normalizePersianForSearch('أإٱآ'), 'اااا');
  assert.equal(normalizePersianForSearch('سؤال'), normalizePersianForSearch('سوال'));
  assert.equal(normalizePersianForSearch('مدرسة'), normalizePersianForSearch('مدرسه'));
  assert.equal(normalizePersianForSearch('۱۲۳ و ٤٥٦'), '123 و 456');
  assert.equal(normalizePersianForSearch('معلّم'), normalizePersianForSearch('معلم'));
  // NFD vs NFC equivalence
  assert.equal(normalizePersianForSearch('آب'.normalize('NFD')), normalizePersianForSearch('آب'.normalize('NFC')));
});

test('normalizePersianForDisplay preserves ZWNJ, diacritics, madd, and hamza while fixing Arabic Yeh/Kaf', () => {
  const displayed = normalizePersianForDisplay('می\u200Cروم\u200F به كتابِ آب');
  assert.ok(displayed.includes('\u200C'), 'ZWNJ must be preserved for display');
  assert.ok(displayed.includes('\u0650'), 'Kasra diacritic must be preserved for display');
  assert.ok(displayed.includes('آ'), 'Madd must be preserved for display');
  assert.ok(displayed.includes('کتاب'), 'Arabic kaf should unify to Persian kaf');
  assert.ok(!displayed.includes('\u200F'), 'Stray bidi mark should be stripped');
});

test('normalizePersianForTyping distinguishes strict vs lenient modes', () => {
  // Lenient mode (default) accepts missing ZWNJ, madd, harakat, and hamza
  assert.equal(isPersianTypingCorrect('ميدانم', 'می‌دانم'), true);
  assert.equal(isPersianTypingCorrect('اب', 'آب'), true);
  assert.equal(isPersianTypingCorrect('معلم', 'معلّم'), true);
  assert.equal(isPersianTypingCorrect('سوال', 'سؤال'), true);

  // Strict mode preserves linguistic accuracy (ZWNJ, madd, diacritics, hamza)
  assert.equal(isPersianTypingCorrect('میدانم', 'می‌دانم', { strict: true }), false);
  assert.equal(isPersianTypingCorrect('مي\u200Cدانم', 'می\u200Cدانم', { strict: true }), true);
  assert.equal(isPersianTypingCorrect('اب', 'آب', { strict: true }), false);
  assert.equal(isPersianTypingCorrect('آب', 'آب', { strict: true }), true);
  assert.equal(isPersianTypingCorrect('معلم', 'معلّم', { strict: true }), false);
  assert.equal(normalizePersianForTyping('  ۱۲  کتاب  ', { strict: true }), '12 کتاب');
});

test('toLatinDigits, hasPersianScript, and spokenFormForTTS behave deterministically', () => {
  assert.equal(toLatinDigits('۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩'), '01234567890123456789');
  assert.equal(hasPersianScript('hello'), false);
  assert.equal(hasPersianScript('سلام'), true);
  assert.equal(spokenFormForTTS('ب'), 'بِ');
  assert.equal(spokenFormForTTS('ا'), 'الف');
  assert.equal(spokenFormForTTS('سلام / درود'), 'سلام ، درود');
});
