/**
 * Persistent application state with SM-2-inspired spaced repetition,
 * bookmarks, daily study goal, theme, TTS settings, and JSON backup/restore.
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
      autoPlay: true,
      theme: 'auto', // auto | light | dark
      speed: 1.0,
      geminiEnabled: false,
      geminiKey: '',
      geminiModel: 'gemini-3.8-flash-tts',
      geminiVoice: 'Kore'
    }
  };
}

function migrateLegacy() {
  try {
    const raw = localStorage.getItem(LEGACY_KEY);
    if (!raw) return null;
    const old = JSON.parse(raw);
    const next = defaultState();
    next.xp = Number(old.xp) || 0;
    next.streak = Number(old.streak) || 0;
    next.lastStudyDay = old.last || '';
    next.done = old.done || {};
    next.learned = old.learned || {};
    next.weak = old.weak || {};
    if (old.set) {
      next.set.tr = old.set.tr !== false;
      next.set.snd = old.set.snd !== false;
      next.set.autoPlay = old.set.snd !== false;
      next.set.theme = old.set.theme || 'auto';
    }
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
      const base = defaultState();
      return {
        ...base,
        ...parsed,
        daily: { ...base.daily, ...(parsed.daily || {}) },
        set: { ...base.set, ...(parsed.set || {}) }
      };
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

export function applyTheme() {
  const root = document.documentElement;
  if (state.set.theme === 'auto') {
    root.removeAttribute('data-theme');
  } else {
    root.setAttribute('data-theme', state.set.theme);
  }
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
 * quality: 1 = Again, 3 = Good, 5 = Easy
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

export function exportBackup() {
  const payload = {
    app: 'FarsiFlow',
    version: 2,
    exportedAt: new Date().toISOString(),
    progress: { ...state, set: { ...state.set, geminiKey: '' } } // never leak API key in backup files
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `farsiflow-backup-${dayKey()}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function importBackup(file) {
  const text = await file.text();
  const raw = JSON.parse(text);
  if (!raw || raw.app !== 'FarsiFlow' || !raw.progress || typeof raw.progress !== 'object') {
    throw new Error('Unsupported backup format');
  }
  const base = defaultState();
  const p = raw.progress;
  const keepKey = state.set.geminiKey;
  state = {
    ...base,
    ...p,
    lastStudyDay: p.lastStudyDay || p.last || '',
    daily: { ...base.daily, ...(p.daily || {}) },
    done: p.done || {},
    learned: p.learned || {},
    weak: p.weak || {},
    stars: p.stars || {},
    srs: p.srs || {},
    set: { ...base.set, ...(p.set || {}), geminiKey: p.set?.geminiKey || keepKey }
  };
  saveState();
  applyTheme();
}
