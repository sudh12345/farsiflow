/**
 * Public re-export shim combining UI helpers, accessible dialogs, and feedback tones.
 */
export { playToneOk, playToneBad } from './ui/feedback.js';
export {
  ICONS,
  $,
  esc,
  safeExternalUrl,
  shuffle,
  faSpan,
  richText,
  registerTag,
  progressRing,
  toast,
  celebratePetals,
  fitUnitGlyphs
} from './ui/helpers.js';
export { isSheetOpen, openSheet, closeSheet } from './ui/dialogs.js';
