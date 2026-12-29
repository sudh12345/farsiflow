/**
 * Answer grading helpers for transliteration and Persian typing exercises.
 */

import { normalizePersianForTyping } from './persian-text.js';

export const normalizeTransliteration = (s) =>
  String(s ?? '')
    .toLowerCase()
    .replace(/[^a-z]/g, '')
    .replace(/aa/g, 'a')
    .replace(/oo|uu/g, 'u')
    .replace(/ee|ii/g, 'i')
    .replace(/qu/g, 'gh')
    .replace(/(.)\1/g, '$1');

export function levenshtein(a, b) {
  const dp = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = 0; i <= a.length; i++) dp[i][0] = i;
  for (let j = 0; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
      );
    }
  }
  return dp[a.length][b.length];
}

export function isTypingCorrect(input, expectedTr) {
  const a = normalizeTransliteration(input);
  const b = normalizeTransliteration(expectedTr);
  if (!a || !b) return false;
  if (a === b) return true;
  return b.length >= 6 && levenshtein(a, b) <= 1;
}

/**
 * Grade a typed Persian answer using the centralized Persian text engine.
 * Pass `{ strict: true }` for linguistically strict checking that preserves
 * ZWNJ, madd (آ vs ا), hamza variants, and diacritics.
 */
export function isPersianTypingCorrect(input, expectedFa, { strict = false } = {}) {
  const a = normalizePersianForTyping(input, { strict });
  const b = normalizePersianForTyping(expectedFa, { strict });
  if (!a || !b) return false;
  return a === b;
}

/**
 * Evaluate completion of a matching exercise and return SRS rating & first-attempt status.
 * Ensures duplicate SRS updates cannot occur even on repeated events.
 */
export function finalizeMatchExercise(ex) {
  if (!ex || ex.type !== 'match' || !Array.isArray(ex.items) || !ex.items.length) {
    return { complete: false, firstAttemptOk: false, itemIds: [], rating: 0 };
  }
  const uniqueIds = [...new Set(ex.items.map((it) => it?.id).filter(Boolean))];
  const matchedCount = Object.keys(ex.done || {}).length;
  if (matchedCount < ex.items.length) {
    return { complete: false, firstAttemptOk: false, itemIds: [], rating: 0 };
  }
  if (ex.srsAwarded) {
    return { complete: true, duplicate: true, firstAttemptOk: (ex.mistakes || 0) === 0, itemIds: [], rating: 0 };
  }
  const mistakes = Math.max(0, Number(ex.mistakes) || 0);
  const firstAttemptOk = mistakes === 0;
  // Clean completion earns 4 (Good+); completed after mistakes earns 3 (Good) without resetting progress.
  const rating = firstAttemptOk ? 4 : 3;
  return {
    complete: true,
    duplicate: false,
    firstAttemptOk,
    itemIds: uniqueIds,
    rating
  };
}
