/**
 * Persistent application state with SM-2-inspired spaced repetition,
 * bookmarks, daily study goal, theme, sound/haptic switches, onboarding flag,
 * and JSON backup/restore.
 *
 * Preserves the `farsiflow_v2` storage key and item/lesson IDs.
 * Automatically scrubs legacy Gemini settings on load and import.
 */

const STORAGE_KEY = 'farsiflow_v2';
const LEGACY_KEY = 'farsiflow_v1';
const DAY_MS = 86_400_000;

export function dayKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function defaultState() {
  return {
    version: 2,
    xp: 0,
    streak: 0,
    lastStudyDay: '',
    onboarded: false,
    daily: { d: '', count: 0, goal: 20 },
    done: {},        // lessonId -> completion count
    learned: {},     // itemId -> 1
    weak: {},        // itemId -> miss count
    stars: {},       // itemId -> 1
    srs: {},         // itemId -> { interval, reps, ease, due }
    set: {
      tr: true,
      cognates: false,
      snd: true,
      haptic: true,
      autoPlay: true,
      theme: 'auto', // auto | light | dark
      speed: 1.0
    }
  };
}

function scrubLegacyKeys(setObj = {}) {
  const clean = { ...setObj };
  const hadLegacy = (
    'geminiEnabled' in clean ||
    'geminiKey' in clean ||
    'geminiModel' in clean ||
    'geminiVoice' in clean
  );
  delete clean.geminiEnabled;
  delete clean.geminiKey;
  delete clean.geminiModel;
  delete clean.geminiVoice;
  return { clean, hadLegacy };
}

function hasExistingProgress(s) {
  return (
    Number(s.xp) > 0 ||
    Object.keys(s.done || {}).length > 0 ||
    Object.keys(s.learned || {}).length > 0
  );
}

function sanitizeMap(obj) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return {};
  return obj;
}

function normalizeState(raw) {
  const base = defaultState();
  const { clean, hadLegacy } = scrubLegacyKeys(sanitizeMap(raw?.set));
  const next = {
    ...base,
    ...raw,
    version: 2,
    xp: Math.max(0, Number(raw?.xp) || 0),
    streak: Math.max(0, Number(raw?.streak) || 0),
    lastStudyDay: typeof raw?.lastStudyDay === 'string' ? raw.lastStudyDay : (typeof raw?.last === 'string' ? raw.last : ''),
    daily: {
      d: typeof raw?.daily?.d === 'string' ? raw.daily.d : '',
      count: Math.max(0, Number(raw?.daily?.count) || 0),
      goal: Math.max(5, Math.min(200, Number(raw?.daily?.goal) || 20))
    },
    done: sanitizeMap(raw?.done),
    learned: sanitizeMap(raw?.learned),
    weak: sanitizeMap(raw?.weak),
    stars: sanitizeMap(raw?.stars),
    srs: sanitizeMap(raw?.srs),
    set: {
      ...base.set,
      ...clean,
      speed: Number(clean.speed) || 1.0,
      theme: ['auto', 'light', 'dark'].includes(clean.theme) ? clean.theme : 'auto'
    }
  };
  // Never show first-run onboarding to returning learners who already have progress
  next.onboarded = Boolean(raw?.onboarded) || hasExistingProgress(next);
  return { next, hadLegacy };
}

function migrateLegacy() {
  try {
    const raw = localStorage.getItem(LEGACY_KEY);
    if (!raw) return null;
    const old = JSON.parse(raw);
    const { next } = normalizeState({
      xp: old.xp,
      streak: old.streak,
      lastStudyDay: old.last,
      done: old.done,
      learned: old.learned,
      weak: old.weak,
      set: old.set ? {
        tr: old.set.tr !== false,
        snd: old.set.snd !== false,
        autoPlay: old.set.snd !== false,
        theme: old.set.theme || 'auto'
      } : {}
    });
    return next;
  } catch {
    return null;
  }
}

export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const { next, hadLegacy } = normalizeState(parsed);
      if (hadLegacy) {
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch { /* ignore */ }
      }
      return next;
    }
  } catch {
    // ignore corrupt storage
  }
  return migrateLegacy() || defaultState();
}

export let state = loadState();

export function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // quota or private mode
  }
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

export function currentStreak() {
  const today = dayKey();
  const yest = dayKey(new Date(Date.now() - DAY_MS));
  return state.lastStudyDay === today || state.lastStudyDay === yest ? state.streak : 0;
}

export function todayCount() {
  return state.daily.d === dayKey() ? state.daily.count : 0;
}

export function recordActivity(itemsReviewed = 1, xpGain = 0) {
  const today = dayKey();
  const yest = dayKey(new Date(Date.now() - DAY_MS));
  if (state.daily.d !== today) {
    state.daily = { d: today, count: 0, goal: state.daily.goal || 20 };
  }
  state.daily.count += itemsReviewed;
  state.xp += xpGain;
  if (state.lastStudyDay !== today) {
    state.streak = state.lastStudyDay === yest ? state.streak + 1 : 1;
    state.lastStudyDay = today;
  }
  saveState();
}

/**
 * Lightweight SM-2 scheduler.
 * quality: 1 = Again, 3 = Good, 5 = Easy (or 4 from lesson grading)
 */
export function reviewItem(itemId, quality) {
  const prev = state.srs[itemId] || { interval: 0, reps: 0, ease: 2.5, due: 0 };
  let { interval, reps, ease } = prev;

  if (quality < 3) {
    reps = 0;
    interval = 0.25; // review again in ~6 hours
    state.weak[itemId] = (state.weak[itemId] || 0) + 1;
  } else {
    if (reps === 0) interval = 1;
    else if (reps === 1) interval = quality === 5 ? 4 : 3;
    else interval = Math.round(interval * ease * (quality === 5 ? 1.25 : 1));
    reps += 1;
    if (quality === 5 && state.weak[itemId]) {
      state.weak[itemId] = Math.max(0, state.weak[itemId] - 1);
    }
  }

  ease = Math.max(1.3, +(ease + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02))).toFixed(2));
  const due = Date.now() + interval * DAY_MS;
  state.srs[itemId] = { interval, reps, ease, due };
  state.learned[itemId] = 1;
  saveState();
  return state.srs[itemId];
}

export function masteryLevel(itemId) {
  const card = state.srs[itemId];
  if (!card && !state.learned[itemId]) return 'new';
  if (!card) return 'learning';
  if (card.interval >= 14 && card.reps >= 3) return 'mastered';
  if (card.interval >= 3) return 'familiar';
  return 'learning';
}

export function dueItemIds(itemIds) {
  const now = Date.now();
  return itemIds.filter((id) => {
    const c = state.srs[id];
    return c ? c.due <= now : !!state.learned[id];
  });
}

export function buildBackupPayload() {
  const { clean } = scrubLegacyKeys(state.set);
  return {
    app: 'FarsiFlow',
    version: 2,
    exportedAt: new Date().toISOString(),
    progress: { ...state, set: clean }
  };
}

function isUserCanceledError(err) {
  const msg = String(err?.message || err || '').toLowerCase();
  return msg.includes('cancel') || msg.includes('dismiss');
}

export async function exportBackup() {
  const payload = buildBackupPayload();
  const json = JSON.stringify(payload, null, 2);
  const fileName = `farsiflow-backup-${dayKey()}.json`;

  const cap = typeof window !== 'undefined' ? window.Capacitor : globalThis.Capacitor;
  const isNative = Boolean(cap?.isNativePlatform?.());
  if (isNative) {
    const Filesystem = cap?.Plugins?.Filesystem;
    const Share = cap?.Plugins?.Share;
    if (!Filesystem?.writeFile || !Share?.share) {
      throw new Error('File export is unavailable on this device.');
    }
    const writeRes = await Filesystem.writeFile({
      path: fileName,
      data: json,
      directory: 'CACHE',
      encoding: 'utf8'
    });
    if (!writeRes?.uri) {
      throw new Error('Could not write backup file.');
    }
    try {
      await Share.share({
        title: 'FarsiFlow Backup',
        files: [writeRes.uri],
        dialogTitle: 'Save or share backup'
      });
      return { ok: true, canceled: false, mode: 'share', fileName };
    } catch (err) {
      if (isUserCanceledError(err)) {
        return { ok: false, canceled: true, mode: 'share', fileName };
      }
      throw err;
    }
  }

  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return { ok: true, canceled: false, mode: 'download', fileName };
}

export function applyBackupData(raw) {
  if (!raw || raw.app !== 'FarsiFlow' || !raw.progress || typeof raw.progress !== 'object' || Array.isArray(raw.progress)) {
    throw new Error('Unsupported backup format');
  }
  const { next } = normalizeState(raw.progress);
  state = next;
  saveState();
  applyTheme();
  return state;
}

function readFileText(file) {
  if (typeof file?.text === 'function') return file.text();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('Could not read file'));
    reader.readAsText(file, 'utf-8');
  });
}

export async function importBackup(file) {
  const text = await readFileText(file);
  const raw = JSON.parse(text);
  return applyBackupData(raw);
}
