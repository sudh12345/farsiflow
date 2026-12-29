/**
 * Public re-export shim for the centralized Persian text engine.
 */
export {
  LETTER_NAMES,
  toLatinDigits,
  hasPersianScript,
  normalizePersianForDisplay,
  normalizePersianForSearch,
  normalizePersianForTyping,
  spokenFormForTTS
} from './domain/persian-text.js';
