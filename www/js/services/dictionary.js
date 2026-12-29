/**
 * Built-in Persian-English & English-Persian Dictionary (Wiktionary via kaikki.org, CC BY-SA 4.0).
 *
 * Bundled offline with the app and completely separate from lessons and progress.
 * Loads sharded chunks lazily with in-memory LRU + optional IndexedDB cache.
 * Supports AbortSignal cancellation, exact/prefix/partial ranking, and optional
 * enrichment from verified in-app curriculum/verb-stem metadata (never invented).
 */

import { normalizePersianForSearch, hasPersianScript } from '../domain/persian-text.js';

const IDB_NAME = 'farsiflow-dict-cache-v1';
const IDB_STORE = 'shards';

let manifest = null;
let manifestPromise = null;
const shardCache = new Map(); // filename -> parsed JSON (LRU max 8)
let idbPromise = null;

/**
 * Re-exported tolerant Persian normalizer (shared with persian-text.js).
 */
export function normalizeFa(s) {
  return normalizePersianForSearch(s);
}

export function formatBytes(bytes) {
  const n = Number(bytes) || 0;
  if (n >= 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`;
  if (n >= 1024) return `${Math.round(n / 1024)} KB`;
  return `${n} B`;
}

function openDictIdb() {
  if (typeof indexedDB === 'undefined' || !indexedDB.open) return Promise.resolve(null);
  if (idbPromise) return idbPromise;
  idbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return idbPromise;
}

async function idbGetShard(key) {
  const db = await openDictIdb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(key);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbSetShard(key, value) {
  const db = await openDictIdb();
  if (!db) return;
  try {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).put(value, key);
  } catch {
    // quota or private mode
  }
}

export async function loadDictManifest({ signal } = {}) {
  if (manifest) return manifest;
  if (manifestPromise) return manifestPromise;
  manifestPromise = (async () => {
    try {
      const res = await fetch('dict/manifest.json', signal ? { signal } : undefined);
      if (res.ok) {
        manifest = await res.json();
        return manifest;
      }
    } catch (err) {
      if (err?.name === 'AbortError') {
        manifestPromise = null;
        throw err;
      }
    }
    manifestPromise = null;
    return null;
  })();
  return manifestPromise;
}

export function getDictMeta() {
  return manifest;
}

function setLru(fileName, data) {
  if (shardCache.has(fileName)) {
    shardCache.delete(fileName);
  } else if (shardCache.size >= 8) {
    const oldest = shardCache.keys().next().value;
    shardCache.delete(oldest);
  }
  shardCache.set(fileName, data);
}

async function fetchShard(fileName, { signal, version = 1 } = {}) {
  if (shardCache.has(fileName)) {
    const cached = shardCache.get(fileName);
    setLru(fileName, cached);
    return cached;
  }

  const idbKey = `v${version}:${fileName}`;
  const stored = await idbGetShard(idbKey);
  if (stored) {
    setLru(fileName, stored);
    return stored;
  }

  if (signal?.aborted) {
    const err = new Error('Search canceled');
    err.name = 'AbortError';
    throw err;
  }

  const res = await fetch(`dict/${fileName}`, signal ? { signal } : undefined);
  if (!res.ok) throw new Error('Dictionary entry file is unavailable.');
  const data = await res.json();
  setLru(fileName, data);
  idbSetShard(idbKey, data);
  return data;
}

function normalizeEntry(row, { fromEnglish = false, meta = null } = {}) {
  const rawMeta = !fromEnglish && row[5] && typeof row[5] === 'object' ? row[5] : null;
  const entry = {
    word: row[0],
    tr: row[1] || '',
    pos: row[2] || '',
    meanings: fromEnglish ? [row[3] || ''].filter(Boolean) : (row[3] || []),
    example: fromEnglish ? null : (row[4] || null),
    plural: rawMeta?.plural || '',
    infinitive: rawMeta?.infinitive || '',
    pastStem: rawMeta?.pastStem || '',
    presentStem: rawMeta?.presentStem || '',
    register: rawMeta?.register || '',
    source: meta?.source || 'Wiktionary via kaikki.org',
    license: meta?.license || 'CC BY-SA 4.0'
  };
  return entry;
}

function applyVerifiedEnrichment(entry, enrichEntry) {
  if (typeof enrichEntry !== 'function') return entry;
  const extra = enrichEntry(entry);
  if (!extra || typeof extra !== 'object') return entry;
  return {
    ...entry,
    infinitive: entry.infinitive || extra.infinitive || '',
    pastStem: entry.pastStem || extra.pastStem || '',
    presentStem: entry.presentStem || extra.presentStem || '',
    exPres: extra.exPres || '',
    exPast: extra.exPast || '',
    register: entry.register || extra.register || '',
    cefr: extra.cefr || '',
    unitTitle: extra.unitTitle || '',
    curriculumId: extra.curriculumId || '',
    sourceNote: extra.sourceNote || ''
  };
}

/**
 * Search either Persian -> English or English -> Persian using only the shard
 * required for the query's first character.
 */
export async function searchDictionary(rawQuery, limit = 40, { signal, enrichEntry } = {}) {
  const q = String(rawQuery || '').trim();
  if (!q) return { results: [], total: 0, mode: 'empty' };

  const m = await loadDictManifest({ signal });
  if (!m) throw new Error('Dictionary is unavailable right now.');
  if (signal?.aborted) {
    const err = new Error('Search canceled');
    err.name = 'AbortError';
    throw err;
  }

  const maxResults = Math.max(1, Math.min(100, Number(limit) || 40));

  if (hasPersianScript(q)) {
    const normQ = normalizePersianForSearch(q);
    if (!normQ) return { results: [], total: 0, mode: 'fa' };
    const first = normQ[0];
    const bucket = (m.faBuckets || []).find((b) => b.chars.includes(first)) || m.faBuckets[m.faBuckets.length - 1];
    const list = await fetchShard(bucket.file, { signal, version: m.version || 1 });

    const exact = [];
    const prefix = [];
    const contains = [];
    for (const row of list) {
      const normW = normalizePersianForSearch(row[0]);
      if (normW === normQ) exact.push(row);
      else if (normW.startsWith(normQ)) prefix.push(row);
      else if (normW.includes(normQ)) contains.push(row);
    }

    // Prioritize shorter exact/prefix matches first for better dictionary relevance
    prefix.sort((a, b) => a[0].length - b[0].length);
    contains.sort((a, b) => a[0].length - b[0].length);
    const merged = [...exact, ...prefix, ...contains];

    return {
      mode: 'fa',
      total: merged.length,
      results: merged
        .slice(0, maxResults)
        .map((row) => applyVerifiedEnrichment(normalizeEntry(row, { fromEnglish: false, meta: m }), enrichEntry))
    };
  }

  // English -> Persian (exact key -> shortest prefix keys -> partial substring keys)
  const lower = q.toLowerCase().replace(/[^a-z\s-]/g, ' ').trim();
  const tokens = lower.split(/\s+/).filter((t) => t.length >= 2);
  const token = tokens[0] || '';
  if (!token) return { results: [], total: 0, mode: 'en' };
  const first = token[0];
  if (!(m.enLetters || []).includes(first)) return { results: [], total: 0, mode: 'en' };

  const obj = await fetchShard(`en-${first}.json`, { signal, version: m.version || 1 });
  const keys = Object.keys(obj);
  const exactKeys = keys.filter((k) => k === token);
  const prefixKeys = keys
    .filter((k) => k !== token && k.startsWith(token))
    .sort((a, b) => a.length - b.length || a.localeCompare(b))
    .slice(0, 24);
  const partialKeys = (exactKeys.length + prefixKeys.length < 12 && token.length >= 3)
    ? keys
      .filter((k) => k !== token && !k.startsWith(token) && k.includes(token))
      .sort((a, b) => a.length - b.length || a.localeCompare(b))
      .slice(0, 16)
    : [];

  const secondaryTokens = tokens.slice(1);
  const ordered = [...exactKeys, ...prefixKeys, ...partialKeys];
  const hits = new Map();
  let totalMatched = 0;

  for (const k of ordered) {
    for (const row of obj[k] || []) {
      const w = row[0];
      const meaningText = String(row[3] || '').toLowerCase();
      if (secondaryTokens.length && !secondaryTokens.every((t) => meaningText.includes(t))) {
        continue;
      }
      if (!hits.has(w)) {
        totalMatched++;
        if (hits.size < maxResults) {
          hits.set(w, applyVerifiedEnrichment(normalizeEntry(row, { fromEnglish: true, meta: m }), enrichEntry));
        }
      }
    }
  }

  // Fallback to primary token matches if multi-word narrowing returned zero results
  if (hits.size === 0 && secondaryTokens.length) {
    for (const k of ordered) {
      for (const row of obj[k] || []) {
        const w = row[0];
        if (!hits.has(w)) {
          totalMatched++;
          if (hits.size < maxResults) {
            hits.set(w, applyVerifiedEnrichment(normalizeEntry(row, { fromEnglish: true, meta: m }), enrichEntry));
          }
        }
      }
    }
  }

  return { mode: 'en', total: totalMatched, results: [...hits.values()] };
}
