/**
 * Persistent application state orchestrator.
 * Delegates storage/validation to services/storage.js, calendar streaks & analytics
 * to domain/progress.js, and SM-2 scheduling to domain/spaced-repetition.js.
 *
 * Preserves the full public module interface and `farsiflow_v2` storage key.
 */

import {
  dayKey,
  computeCurrentStreak,
  computeNextStreak,
  getWeeklyActivity,
  computeReviewAccuracy
} from './domain/progress.js';
import {
  MAX_REVIEW_HISTORY,
  computeNextReview,
  createReviewEvent,
  classifyMastery,
  prioritizeDueQueue,
  previewIntervals
} from './domain/spaced-repetition.js';
import {
  SCHEMA_VERSION,
  MAX_BACKUP_BYTES,
  defaultState,
  normalizeState,
  readStateFromStorage,
  writeStateToStorage,
  buildBackupPayloadSync,
  buildVerifiedBackupPayload,
  validateBackupPayload,
  verifyAndValidateBackupPayload,
  exportBackupFile,
  readFileText,
  migrateLegacyIds
} from './services/storage.js';

export { dayKey, defaultState, migrateLegacyIds, previewIntervals, SCHEMA_VERSION };

export function loadState() {
  return readStateFromStorage();
}

export let state = loadState();
let lastSaveError = '';

export function getLastSaveError() {
  return lastSaveError;
}

export function saveState() {
  const res = writeStateToStorage(state);
  lastSaveError = res.ok ? '' : res.error;
  return res.ok;
}

export function resetState() {
  state = defaultState();
  saveState();
  applyTheme();
}

export function isDarkThemeActive() {
  if (state.set.theme === 'dark') return true;
  if (state.set.theme === 'light') return false;
  return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-color-scheme: dark)').matches;
}

export function applyTheme() {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (state.set.theme === 'auto') {
    root.removeAttribute('data-theme');
  } else {
    root.setAttribute('data-theme', state.set.theme);
  }
  const dark = isDarkThemeActive();
  const bgColor = dark ? '#0f181d' : '#f6f1e7';

  // Keep browser chrome / PWA status bar matched to the active app background
  const metas = document.querySelectorAll('meta[name="theme-color"]');
  if (metas.length) {
    if (state.set.theme === 'auto' && metas.length >= 2) {
      metas[0].setAttribute('media', '(prefers-color-scheme: light)');
      metas[0].setAttribute('content', '#f6f1e7');
      metas[1].setAttribute('media', '(prefers-color-scheme: dark)');
      metas[1].setAttribute('content', '#0f181d');
    } else {
      metas.forEach((m) => {
        m.removeAttribute('media');
        m.setAttribute('content', bgColor);
      });
    }
  }

  // Sync Android status bar & navigation bar via Capacitor native bridge
  try {
    const plugins = window.Capacitor?.Plugins;
    if (plugins?.SystemTheme?.setTheme) {
      plugins.SystemTheme.setTheme({ isDark: dark, bgColor });
    }
    if (plugins?.SystemBars?.setStyle) {
      plugins.SystemBars.setStyle({ style: dark ? 'DARK' : 'LIGHT' });
    }
  } catch { /* web environment */ }
}

export function currentStreak(now = new Date()) {
  return computeCurrentStreak(state.lastStudyDay, state.streak, now);
}

export function todayCount(now = new Date()) {
  return state.daily.d === dayKey(now) ? state.daily.count : 0;
}

export function weeklyActivity(now = new Date()) {
  return getWeeklyActivity(state.activity, now);
}

export function reviewAccuracy(windowSize = 200) {
  return computeReviewAccuracy(state.reviewHistory, windowSize);
}

export function recordActivity(itemsReviewed = 1, xpGain = 0, now = new Date()) {
  const today = dayKey(now);
  const incItems = Math.max(0, Math.floor(Number(itemsReviewed) || 0));
  const incXp = Math.max(0, Math.floor(Number(xpGain) || 0));

  if (state.daily.d !== today) {
    state.daily = { d: today, count: 0, goal: state.daily.goal || 20 };
  }
  state.daily.count += incItems;
  state.xp += incXp;

  if (!state.activity || typeof state.activity !== 'object') {
    state.activity = {};
  }
  state.activity[today] = (Number(state.activity[today]) || 0) + incItems;

  const nextStreak = computeNextStreak(state.lastStudyDay, state.streak, now);
  state.streak = nextStreak.streak;
  state.lastStudyDay = nextStreak.lastStudyDay;
  saveState();
}

/**
 * Record an SM-2 review and append a review event history entry.
 * quality: 1 = Again, 3 = Good, 4 = Good (lesson clean), 5 = Easy
 */
export function reviewItem(itemId, quality, meta = {}) {
  if (!itemId) return null;
  const nowMs = Number.isFinite(meta.nowMs) ? meta.nowMs : Date.now();
  const prev = state.srs[itemId];
  const card = computeNextReview(itemId, prev, quality, nowMs);
  const q = Math.max(1, Math.min(5, Math.round(Number(quality) || 1)));

  if (q < 3) {
    state.weak[itemId] = (state.weak[itemId] || 0) + 1;
  } else if (q === 5 && state.weak[itemId]) {
    state.weak[itemId] = Math.max(0, state.weak[itemId] - 1);
    if (state.weak[itemId] === 0) delete state.weak[itemId];
  }

  state.srs[itemId] = card;
  state.learned[itemId] = 1;

  if (!Array.isArray(state.reviewHistory)) state.reviewHistory = [];
  state.reviewHistory.push(createReviewEvent({
    itemId,
    rating: q,
    exerciseType: meta.exerciseType || 'review',
    responseTimeMs: meta.responseTimeMs || 0,
    reviewedAt: nowMs
  }));
  if (state.reviewHistory.length > MAX_REVIEW_HISTORY) {
    state.reviewHistory = state.reviewHistory.slice(-MAX_REVIEW_HISTORY);
  }

  saveState();
  return card;
}

export function masteryLevel(itemId) {
  return classifyMastery(state.srs[itemId], Boolean(state.learned[itemId]));
}

export function dueItemIds(itemIds, nowMs = Date.now()) {
  return prioritizeDueQueue(itemIds, state.srs, state.learned, state.weak, nowMs);
}

export function buildBackupPayload() {
  return buildBackupPayloadSync(state);
}

export async function exportBackup() {
  return exportBackupFile(state);
}

export function applyBackupData(raw, { silent = false } = {}) {
  const { next } = validateBackupPayload(raw);
  state = next;
  const res = writeStateToStorage(state, { silent });
  lastSaveError = res.ok ? '' : res.error;
  applyTheme();
  return state;
}

export function applyRestoredState(nextState) {
  const { next } = normalizeState(nextState);
  state = next;
  lastSaveError = '';
  applyTheme();
  return state;
}

export async function importBackup(file) {
  const text = await readFileText(file);
  if (text.length > MAX_BACKUP_BYTES) {
    throw new Error('Backup file is too large');
  }
  const raw = JSON.parse(text);
  const { next } = await verifyAndValidateBackupPayload(raw);
  state = next;
  saveState();
  applyTheme();
  return state;
}

export { buildVerifiedBackupPayload, normalizeState };
