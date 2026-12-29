/**
 * Centralized Persian (Farsi) Unicode text utilities.
 *
 * Keeps linguistic intent explicit via three separate normalization modes:
 *   - normalizePersianForSearch():  tolerant matching (folds Arabic variants,
 *                                   diacritics, tatweel, ZWNJ, bidi marks, digits).
 *   - normalizePersianForTyping():  typing assessment. Supports `strict: true`
 *                                   (preserves ZWNJ, madd آ, hamza forms, digits)
 *                                   and default lenient mode for mobile keyboards.
 *   - normalizePersianForDisplay(): preserves meaningful ZWNJ, diacritics, آ, and
 *                                   hamza while fixing Arabic Yeh/Kaf codepoints.
 */

export const LETTER_NAMES = Object.freeze({
  'ا': 'الف', 'ب': 'بِ', 'پ': 'پِ', 'ت': 'تِ', 'ث': 'ثِ',
  'ج': 'جیم', 'چ': 'چِ', 'ح': 'حِ', 'خ': 'خِ', 'د': 'دال',
  'ذ': 'ذال', 'ر': 'رِ', 'ز': 'زِ', 'ژ': 'ژِ', 'س': 'سین',
  'ش': 'شین', 'ص': 'صاد', 'ض': 'ضاد', 'ط': 'طا', 'ظ': 'ظا',
  'ع': 'عین', 'غ': 'غین', 'ف': 'فِ', 'ق': 'قاف', 'ک': 'کاف',
  'گ': 'گاف', 'ل': 'لام', 'م': 'میم', 'ن': 'نون', 'و': 'واو',
  'ه': 'هِ', 'ی': 'یِ', 'آ': 'آ'
});

const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';

const DIACRITICS_RE = /[\u064B-\u065F\u0670\u06D6-\u06ED]/g;
const TATWEEL_RE = /\u0640+/g;
const ZWNJ_ZWJ_RE = /[\u200C\u200D]/g;
const BIDI_CTRL_RE = /[\u200E\u200F\u061C\u202A-\u202E\u2066-\u2069\uFEFF]/g;
const PUNCT_RE = /[.,!؟،؛:()«»"'`\-–—_/\\[\]{}]/g;

/**
 * Convert Persian (۰-۹) and Arabic-Indic (٠-٩) digits to ASCII 0-9.
 */
export function toLatinDigits(input) {
  return String(input ?? '')
    .replace(/[۰-۹]/g, (d) => String(PERSIAN_DIGITS.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String(ARABIC_DIGITS.indexOf(d)));
}

/**
 * True when the string contains characters from the Arabic/Persian script block.
 */
export function hasPersianScript(input) {
  return /[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/.test(String(input ?? ''));
}

/**
 * Unify common Arabic keyboard Yeh/Kaf codepoints into canonical Persian Yeh/Kaf.
 */
function unifyPersianYehKaf(s) {
  return s
    .replace(/[\u064A\u0649\u06CC\u0620\u06D0\u06D1]/g, 'ی') // ي ى ی variants -> ی
    .replace(/[\u0643\u06AA\u06A9]/g, 'ک')                   // ك ک -> ک
    .replace(/\u06C0/g, 'ه\u0654')                           // ۀ -> هٔ
    .replace(/\u0629/g, 'ه');                                // ة -> ه
}

/**
 * Safe NFC normalization with graceful fallback for older runtimes.
 */
function toNFC(input) {
  const s = String(input ?? '');
  return typeof s.normalize === 'function' ? s.normalize('NFC') : s;
}

/**
 * Normalize Persian text for display without destroying ZWNJ, diacritics, آ, or hamza.
 * Fixes accidental Arabic Yeh/Kaf codepoints and strips invisible directional garbage
 * only when safe, while keeping meaningful orthography intact.
 */
export function normalizePersianForDisplay(input) {
  return toNFC(input)
    .replace(BIDI_CTRL_RE, '')
    .replace(/[\u064A\u0649]/g, 'ی')
    .replace(/\u0643/g, 'ک')
    .replace(/\u200C{2,}/g, '\u200C')
    .replace(/[ \t]+/g, ' ')
    .trim();
}

/**
 * Tolerant normalization for dictionary and lexicon search.
 * Folds diacritics, tatweel, ZWNJ/ZWJ, bidi marks, Arabic letter variants,
 * alef/hamza variants, and Persian/Arabic digits.
 */
export function normalizePersianForSearch(input) {
  return unifyPersianYehKaf(toNFC(input))
    .replace(DIACRITICS_RE, '')
    .replace(TATWEEL_RE, '')
    .replace(ZWNJ_ZWJ_RE, '')
    .replace(BIDI_CTRL_RE, '')
    .replace(/[أإٱآئ]/g, 'ا')
    .replace(/ؤ/g, 'و')
    .replace(/ء/g, '')
    .replace(/[۰-۹٠-٩]/g, (d) => toLatinDigits(d))
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/**
 * Normalize Persian text for typing assessment.
 *
 * When `strict` is true:
 *   Preserves ZWNJ (\u200C), madd (آ vs ا), hamza carriers (أ إ ئ ؤ), and diacritics
 *   so linguistically distinct spellings are distinguished accurately. Only normalizes
 *   Unicode NFC, Arabic keyboard Yeh/Kaf (ي/ى -> ی, ك -> ک), tatweel, bidi marks,
 *   digits, and surrounding/duplicate whitespace.
 *
 * When `strict` is false (default lenient mode for mobile/beginner typing):
 *   Also tolerates omitted diacritics, ZWNJ, punctuation, madd on alif, and hamza forms.
 */
export function normalizePersianForTyping(input, { strict = false } = {}) {
  let s = toNFC(input)
    .replace(TATWEEL_RE, '')
    .replace(BIDI_CTRL_RE, '')
    .replace(/[\u064A\u0649]/g, 'ی')
    .replace(/\u0643/g, 'ک')
    .replace(/[۰-۹٠-٩]/g, (d) => toLatinDigits(d));

  if (strict) {
    return s
      .replace(/\u200C{2,}/g, '\u200C')
      .replace(/\s+/g, ' ')
      .trim();
  }

  return unifyPersianYehKaf(s)
    .replace(DIACRITICS_RE, '')
    .replace(ZWNJ_ZWJ_RE, '')
    .replace(PUNCT_RE, '')
    .replace(/\s+/g, '')
    .replace(/[أإٱآئ]/g, 'ا')
    .replace(/ؤ/g, 'و')
    .replace(/ء/g, '');
}

/**
 * Return spoken form for TTS synthesis (expands bare letters to Persian letter names).
 */
export function spokenFormForTTS(text) {
  const clean = String(text ?? '').trim();
  if (!clean) return '';
  return LETTER_NAMES[clean] || clean.replace(/\s*\/\s*/g, ' ، ');
}
