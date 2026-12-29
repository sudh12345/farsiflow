/**
 * Public re-export shim for exercise generation and grading.
 */
export {
  getDistractors,
  makeMC,
  makeOrder,
  makeMatch,
  canType,
  makeExercise,
  buildLessonQueue,
  cloneExercise
} from './domain/exercises.js';

export {
  normalizeTransliteration,
  levenshtein,
  isTypingCorrect,
  isPersianTypingCorrect,
  finalizeMatchExercise
} from './domain/grading.js';
