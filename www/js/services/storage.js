/**
 * Persistent storage, strict state validation, legacy migration, and safe JSON backup I/O.
 *
 * Security & data integrity guarantees:
 *   - Strips prototype-pollution keys (__proto__, constructor, prototype).
 *   - Validates every nested field type, range, date format, and SRS card shape.
 *   - Preserves corrupted raw storage under a separate recovery key instead of wiping silently.
 *   - Verifies SHA-256 backup integrity hash when present (while accepting legacy v1/v2 backups).
 *   - Never overwrites valid learner state when an import fails validation.
 *   - Scrubs legacy Gemini API keys on load, export, and import.
 */

import { dayKey, isValidDayKey } from '../domain/progress.js';
import { MAX_REVIEW_HISTORY, normalizeReviewCard, normalizeReviewEvent } from '../domain/spaced-repetition.js';

export const STORAGE_KEY = 'farsiflow_v2';
export const LEGACY_KEY = 'farsiflow_v1';
export const CORRUPT_BACKUP_KEY = 'farsiflow_v2_corrupt_backup';
export const SCHEMA_VERSION = 3;
export const MAX_BACKUP_BYTES = 5 * 1024 * 1024; // 5 MB safety limit
export const MAX_MAP_ENTRIES = 10_000;

const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const VALID_THEMES = new Set(['auto', 'light', 'dark']);
const ID_RE = /^[A-Za-z0-9_.:-]{1,96}$/;

export function isPlainObject(v) {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

export function isSafeKey(key) {
  return typeof key === 'string' && key.length > 0 && key.length <= 96 && !UNSAFE_KEYS.has(key);
}

export function defaultState() {
  return {
    version: SCHEMA_VERSION,
    xp: 0,
    streak: 0,
    lastStudyDay: '',
    onboarded: false,
    daily: { d: '', count: 0, goal: 20 },
    activity: {},      // YYYY-MM-DD -> reviewed item count (rolling history)
    done: {},          // lessonId -> positive completion count
    learned: {},       // itemId -> 1
    weak: {},          // itemId -> positive miss count
    stars: {},         // itemId -> 1
    srs: {},           // itemId -> canonical + legacy SM-2 record
    reviewHistory: [], // capped array of { itemId, reviewedAt, rating, exerciseType, responseTimeMs }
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

export function scrubLegacyKeys(setObj = {}) {
  const src = isPlainObject(setObj) ? setObj : {};
  const clean = {};
  let hadLegacy = false;
  for (const [k, v] of Object.entries(src)) {
    if (!isSafeKey(k)) {
      hadLegacy = true;
      continue;
    }
    if (k === 'geminiEnabled' || k === 'geminiKey' || k === 'geminiModel' || k === 'geminiVoice') {
      hadLegacy = true;
      continue;
    }
    clean[k] = v;
  }
  return { clean, hadLegacy };
}

function hasExistingProgress(s) {
  return (
    Number(s.xp) > 0 ||
    Object.keys(s.done || {}).length > 0 ||
    Object.keys(s.learned || {}).length > 0
  );
}

function sanitizePositiveIntMap(obj, { maxVal = 1_000_000, dropZero = true } = {}) {
  const out = {};
  if (!isPlainObject(obj)) return { out, dropped: obj != null ? 1 : 0 };
  let dropped = 0;
  let count = 0;
  for (const [k, v] of Object.entries(obj)) {
    if (count >= MAX_MAP_ENTRIES || !isSafeKey(k) || !ID_RE.test(k)) {
      dropped++;
      continue;
    }
    const n = Number(v);
    if (!Number.isFinite(n) || n < 0 || (dropZero && n === 0)) {
      dropped++;
      continue;
    }
    out[k] = Math.min(maxVal, Math.floor(n));
    count++;
  }
  return { out, dropped };
}

function sanitizeFlagMap(obj) {
  const out = {};
  if (!isPlainObject(obj)) return { out, dropped: obj != null ? 1 : 0 };
  let dropped = 0;
  let count = 0;
  for (const [k, v] of Object.entries(obj)) {
    if (count >= MAX_MAP_ENTRIES || !isSafeKey(k) || !ID_RE.test(k) || !v) {
      if (v) dropped++;
      continue;
    }
    out[k] = 1;
    count++;
  }
  return { out, dropped };
}

function sanitizeActivityMap(obj) {
  const out = {};
  if (!isPlainObject(obj)) return { out, dropped: obj != null ? 1 : 0 };
  let dropped = 0;
  const validEntries = [];
  for (const [k, v] of Object.entries(obj)) {
    if (!isSafeKey(k) || !isValidDayKey(k)) {
      dropped++;
      continue;
    }
    const n = Number(v);
    if (!Number.isFinite(n) || n <= 0) {
      dropped++;
      continue;
    }
    validEntries.push([k, Math.min(100_000, Math.floor(n))]);
  }
  // Keep latest 120 active days so localStorage remains compact.
  validEntries.sort((a, b) => a[0].localeCompare(b[0]));
  for (const [k, v] of validEntries.slice(-120)) {
    out[k] = v;
  }
  return { out, dropped };
}

function sanitizeSrsMap(obj) {
  const out = {};
  if (!isPlainObject(obj)) return { out, dropped: obj != null ? 1 : 0 };
  let dropped = 0;
  let count = 0;
  for (const [k, v] of Object.entries(obj)) {
    if (count >= MAX_MAP_ENTRIES || !isSafeKey(k) || !ID_RE.test(k)) {
      dropped++;
      continue;
    }
    const card = normalizeReviewCard(k, v);
    if (!card) {
      dropped++;
      continue;
    }
    out[k] = card;
    count++;
  }
  return { out, dropped };
}

function sanitizeHistory(arr) {
  if (!Array.isArray(arr)) return { out: [], dropped: arr != null ? 1 : 0 };
  const out = [];
  let dropped = 0;
  for (const raw of arr.slice(-MAX_REVIEW_HISTORY * 2)) {
    const ev = normalizeReviewEvent(raw);
    if (!ev) {
      dropped++;
      continue;
    }
    out.push(ev);
  }
  return { out: out.slice(-MAX_REVIEW_HISTORY), dropped };
}

function clampSpeed(val) {
  const n = Number(val);
  if (!Number.isFinite(n)) return 1.0;
  return Math.max(0.5, Math.min(2.0, +n.toFixed(2)));
}

function toBool(val, fallback) {
  return typeof val === 'boolean' ? val : fallback;
}

/**
 * Strictly validate, sanitize, and migrate any raw state object (v1, v2, or v3).
 */
export function normalizeState(raw) {
  const base = defaultState();
  if (!isPlainObject(raw)) {
    return { next: base, hadLegacy: false, sanitizedCount: 1 };
  }

  const { clean, hadLegacy: hadLegacySet } = scrubLegacyKeys(raw.set);
  const doneRes = sanitizePositiveIntMap(raw.done);
  const learnedRes = sanitizeFlagMap(raw.learned);
  const weakRes = sanitizePositiveIntMap(raw.weak);
  const starsRes = sanitizeFlagMap(raw.stars);
  const srsRes = sanitizeSrsMap(raw.srs);
  const activityRes = sanitizeActivityMap(raw.activity);
  const historyRes = sanitizeHistory(raw.reviewHistory);

  const rawLastDay = typeof raw.lastStudyDay === 'string'
    ? raw.lastStudyDay
    : (typeof raw.last === 'string' ? raw.last : '');
  const lastStudyDay = isValidDayKey(rawLastDay) ? rawLastDay : '';

  const rawDaily = isPlainObject(raw.daily) ? raw.daily : {};
  const dailyDay = isValidDayKey(rawDaily.d) ? rawDaily.d : '';
  const dailyCount = Number.isFinite(Number(rawDaily.count))
    ? Math.max(0, Math.min(100_000, Math.floor(Number(rawDaily.count))))
    : 0;
  const dailyGoal = Number.isFinite(Number(rawDaily.goal))
    ? Math.max(5, Math.min(200, Math.floor(Number(rawDaily.goal))))
    : 20;

  // Backfill activity map for today when migrating from v1/v2 without activity history
  if (dailyDay && dailyCount > 0 && !activityRes.out[dailyDay]) {
    activityRes.out[dailyDay] = dailyCount;
  }

  const xp = Number.isFinite(Number(raw.xp)) ? Math.max(0, Math.min(100_000_000, Math.floor(Number(raw.xp)))) : 0;
  const streak = Number.isFinite(Number(raw.streak)) ? Math.max(0, Math.min(36_500, Math.floor(Number(raw.streak)))) : 0;

  const next = {
    version: SCHEMA_VERSION,
    xp,
    streak,
    lastStudyDay,
    onboarded: false,
    daily: { d: dailyDay, count: dailyCount, goal: dailyGoal },
    activity: activityRes.out,
    done: doneRes.out,
    learned: learnedRes.out,
    weak: weakRes.out,
    stars: starsRes.out,
    srs: srsRes.out,
    reviewHistory: historyRes.out,
    set: {
      tr: toBool(clean.tr, base.set.tr),
      cognates: toBool(clean.cognates, base.set.cognates),
      snd: toBool(clean.snd, base.set.snd),
      haptic: toBool(clean.haptic, base.set.haptic),
      autoPlay: toBool(clean.autoPlay, base.set.autoPlay),
      theme: VALID_THEMES.has(clean.theme) ? clean.theme : 'auto',
      speed: clampSpeed(clean.speed)
    }
  };

  next.onboarded = Boolean(raw.onboarded) || hasExistingProgress(next);

  const sanitizedCount =
    doneRes.dropped +
    learnedRes.dropped +
    weakRes.dropped +
    starsRes.dropped +
    srsRes.dropped +
    activityRes.dropped +
    historyRes.dropped;
  const hadLegacy = hadLegacySet || Number(raw.version || 0) < SCHEMA_VERSION || ('last' in raw);

  return { next, hadLegacy, sanitizedCount };
}

/**
 * Migrate legacy item/lesson IDs in a progress object using an old->new map.
 * Non-destructive: merges counts/flags safely without dropping unmapped IDs.
 */
export function migrateLegacyIds(progress, idMap = {}) {
  if (!isPlainObject(progress) || !isPlainObject(idMap)) return progress;
  const remapKeys = (map, mergeFn) => {
    const out = {};
    for (const [k, v] of Object.entries(map || {})) {
      const target = isSafeKey(idMap[k]) ? idMap[k] : k;
      if (target in out) out[target] = mergeFn(out[target], v, target);
      else out[target] = v;
    }
    return out;
  };
  return {
    ...progress,
    done: remapKeys(progress.done, (a, b) => Math.max(a, b)),
    learned: remapKeys(progress.learned, () => 1),
    weak: remapKeys(progress.weak, (a, b) => Math.max(a, b)),
    stars: remapKeys(progress.stars, () => 1),
    srs: remapKeys(progress.srs, (a, b) => ((Number(b.lastReviewedAt) || 0) > (Number(a.lastReviewedAt) || 0) ? b : a)),
    reviewHistory: (progress.reviewHistory || []).map((ev) => ({
      ...ev,
      itemId: isSafeKey(idMap[ev.itemId]) ? idMap[ev.itemId] : ev.itemId
    }))
  };
}

function getStorage() {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export function saveCorruptBackup(rawText) {
  const ls = getStorage();
  if (!ls || typeof rawText !== 'string' || !rawText) return;
  try {
    ls.setItem(CORRUPT_BACKUP_KEY, rawText.slice(0, 200_000));
  } catch {
    // quota or private mode
  }
}

export function migrateLegacyStorage() {
  const ls = getStorage();
  if (!ls) return null;
  try {
    const raw = ls.getItem(LEGACY_KEY);
    if (!raw) return null;
    const old = JSON.parse(raw);
    if (!isPlainObject(old)) return null;
    const { next } = normalizeState({
      xp: old.xp,
      streak: old.streak,
      lastStudyDay: old.last,
      done: old.done,
      learned: old.learned,
      weak: old.weak,
      set: isPlainObject(old.set) ? {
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

export function readStateFromStorage() {
  const ls = getStorage();
  if (!ls) return defaultState();
  let raw = null;
  try {
    raw = ls.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (!isPlainObject(parsed)) {
        saveCorruptBackup(raw);
        return migrateLegacyStorage() || defaultState();
      }
      const { next, hadLegacy, sanitizedCount } = normalizeState(parsed);
      if (hadLegacy || sanitizedCount > 0) {
        writeStateToStorage(next);
      }
      return next;
    }
  } catch {
    if (raw) saveCorruptBackup(raw);
  }
  return migrateLegacyStorage() || defaultState();
}

export function writeStateToStorage(stateObj, { silent = false } = {}) {
  const ls = getStorage();
  if (!ls) return { ok: false, error: 'Storage unavailable' };
  try {
    ls.setItem(STORAGE_KEY, JSON.stringify(stateObj));
    if (!silent && typeof window !== 'undefined' && typeof CustomEvent === 'function') {
      window.dispatchEvent(new CustomEvent('farsiflow:data-changed', { detail: { key: STORAGE_KEY } }));
    }
    return { ok: true, error: '' };
  } catch (err) {
    return { ok: false, error: err?.message || 'Storage quota exceeded' };
  }
}

/**
 * Deterministic SHA-256 hex digest (using Web Crypto when available, or null fallback).
 */
export async function computeIntegrityHash(obj) {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle?.digest) return null;
  try {
    const encoded = new TextEncoder().encode(JSON.stringify(obj));
    const buf = await subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
  } catch {
    return null;
  }
}

export function buildBackupPayloadSync(stateObj) {
  const { clean } = scrubLegacyKeys(stateObj?.set);
  const progress = { ...stateObj, version: SCHEMA_VERSION, set: clean };
  return {
    app: 'FarsiFlow',
    version: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    progress
  };
}

export async function buildVerifiedBackupPayload(stateObj) {
  const payload = buildBackupPayloadSync(stateObj);
  const sha256 = await computeIntegrityHash(payload.progress);
  if (sha256) {
    payload.integrity = `sha256:${sha256}`;
  }
  return payload;
}

/**
 * Strictly validate an imported backup payload (supports legacy v1/v2 and verified v3).
 * Throws descriptive errors without mutating any live state.
 */
export function validateBackupPayload(raw) {
  if (!isPlainObject(raw)) {
    throw new Error('Unsupported backup format');
  }
  if (raw.app !== 'FarsiFlow') {
    throw new Error('Unsupported backup format');
  }
  if (!isPlainObject(raw.progress)) {
    throw new Error('Unsupported backup format');
  }
  if (raw.version != null && (typeof raw.version !== 'number' || !Number.isFinite(raw.version) || raw.version < 1 || raw.version > SCHEMA_VERSION + 1)) {
    throw new Error('Unsupported backup version');
  }
  return normalizeState(raw.progress);
}

export async function verifyAndValidateBackupPayload(raw) {
  const res = validateBackupPayload(raw);
  if (typeof raw.integrity === 'string' && raw.integrity.startsWith('sha256:')) {
    const expected = raw.integrity.slice('sha256:'.length).trim().toLowerCase();
    const actual = await computeIntegrityHash(raw.progress);
    if (actual && actual !== expected) {
      throw new Error('Backup integrity check failed');
    }
  }
  return res;
}

export function isUserCanceledError(err) {
  const msg = String(err?.message || err || '').toLowerCase();
  return msg.includes('cancel') || msg.includes('dismiss');
}

export function readFileText(file) {
  if (typeof file?.size === 'number' && file.size > MAX_BACKUP_BYTES) {
    return Promise.reject(new Error('Backup file is too large'));
  }
  if (typeof file?.text === 'function') return file.text();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('Could not read file'));
    reader.readAsText(file, 'utf-8');
  });
}

export async function exportBackupFile(stateObj) {
  const payload = await buildVerifiedBackupPayload(stateObj);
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
