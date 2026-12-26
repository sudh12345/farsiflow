/**
 * Optional Persian-English & English-Persian Dictionary (Wiktionary via kaikki.org, CC BY-SA 4.0).
 *
 * Completely separate from lessons, progress, and audio packs.
 * NO audio buttons and NO TTS anywhere in this module.
 * Loads sharded chunks lazily on search so app startup stays instant.
 */

export const DICT_CACHE_NAME = 'farsiflow-dict-v1';
const DICT_SAVED_KEY = 'farsiflow_dict_offline_v1';

let manifest = null;
let manifestPromise = null;
const shardCache = new Map(); // filename -> parsed JSON

/**
 * Normalize Persian text for tolerant search:
 *   - strip diacritics (harakat, tanvin, tashdid, superscript alef) & tatweel
 *   - strip ZWNJ (half-space) and bidi control marks
 *   - unify Arabic ي/ى -> ی and ك -> ک
 *   - unify alef variants (أ إ ٱ آ -> ا)
 *   - unify ة -> ه and ؤ -> و
 */
export function normalizeFa(s) {
  return String(s || '')
    .replace(/[\u064b-\u065f\u0670\u06d6-\u06ed\u0640]/g, '')
    .replace(/[\u200c\u200d\u200e\u200f]/g, '')
    .replace(/[يیى]/g, 'ی')
    .replace(/[كک]/g, 'ک')
    .replace(/[أإٱآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export function formatBytes(bytes) {
  const n = Number(bytes) || 0;
  if (n >= 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`;
  if (n >= 1024) return `${Math.round(n / 1024)} KB`;
  return `${n} B`;
}

export function isDictDownloaded() {
  try {
    return localStorage.getItem(DICT_SAVED_KEY) === '1';
  } catch {
    return false;
  }
}

function setDictDownloaded(flag) {
  try {
    if (flag) localStorage.setItem(DICT_SAVED_KEY, '1');
    else localStorage.removeItem(DICT_SAVED_KEY);
  } catch { /* ignore */ }
}

export async function loadDictManifest() {
  if (manifest) return manifest;
  if (manifestPromise) return manifestPromise;
  manifestPromise = (async () => {
    const url = 'dict/manifest.json';
    try {
      const res = await fetch(url);
      if (res.ok) {
        const clone = res.clone();
        const data = await res.json();
        if (typeof caches !== 'undefined' && typeof document !== 'undefined') {
          try {
            const c = await caches.open(DICT_CACHE_NAME);
            await c.put(new URL(url, document.baseURI).href, clone);
          } catch { /* ignore */ }
        }
        manifest = data;
        return data;
      }
    } catch { /* try cache */ }
    if (typeof caches !== 'undefined') {
      try {
        const c = await caches.open(DICT_CACHE_NAME);
        const hit = await c.match(new URL(url, document.baseURI).href);
        if (hit) {
          manifest = await hit.json();
          return manifest;
        }
      } catch { /* ignore */ }
    }
    manifestPromise = null;
    return null;
  })();
  return manifestPromise;
}

export function getDictMeta() {
  return manifest;
}

async function fetchShard(fileName) {
  if (shardCache.has(fileName)) return shardCache.get(fileName);
  const url = `dict/${fileName}`;
  let data = null;
  if (typeof caches !== 'undefined') {
    try {
      const c = await caches.open(DICT_CACHE_NAME);
      const hit = await c.match(url);
      if (hit) data = await hit.json();
    } catch { /* ignore */ }
  }
  if (!data) {
    const res = await fetch(url);
    if (!res.ok) throw new Error('Dictionary chunk unavailable offline.');
    data = await res.json();
  }
  // Keep in-memory LRU small (max 8 shards) so mobile memory stays lean
  if (shardCache.size >= 8) {
    const oldest = shardCache.keys().next().value;
    shardCache.delete(oldest);
  }
  shardCache.set(fileName, data);
  return data;
}

function isPersianQuery(q) {
  return /[\u0600-\u06FF]/.test(q);
}

/**
 * Search either Persian -> English or English -> Persian using only the single
 * shard needed for the query's first character.
 */
export async function searchDictionary(rawQuery, limit = 40) {
  const q = String(rawQuery || '').trim();
  if (!q) return { results: [], total: 0, mode: 'empty' };

  const m = await loadDictManifest();
  if (!m) throw new Error('Dictionary is unavailable right now.');

  if (isPersianQuery(q)) {
    const normQ = normalizeFa(q);
    if (!normQ) return { results: [], total: 0, mode: 'fa' };
    const first = normQ[0];
    const bucket = (m.faBuckets || []).find((b) => b.chars.includes(first)) || m.faBuckets[m.faBuckets.length - 1];
    const list = await fetchShard(bucket.file);

    const exact = [];
    const prefix = [];
    const contains = [];
    for (const row of list) {
      const normW = normalizeFa(row[0]);
      if (normW === normQ) exact.push(row);
      else if (normW.startsWith(normQ)) prefix.push(row);
      else if (normW.includes(normQ)) contains.push(row);
    }
    const merged = [...exact, ...prefix, ...contains];
    return {
      mode: 'fa',
      total: merged.length,
      results: merged.slice(0, limit).map((row) => ({
        word: row[0],
        tr: row[1] || '',
        pos: row[2] || '',
        meanings: row[3] || [],
        example: row[4] || null
      }))
    };
  }

  // English -> Persian
  const lower = q.toLowerCase().replace(/[^a-z\s-]/g, ' ').trim();
  const token = lower.split(/\s+/)[0] || '';
  if (token.length < 2) return { results: [], total: 0, mode: 'en' };
  const first = token[0];
  if (!(m.enLetters || []).includes(first)) return { results: [], total: 0, mode: 'en' };

  const obj = await fetchShard(`en-${first}.json`);
  const hits = new Map(); // word -> entry

  // Exact English word first, then prefix matches
  const keys = Object.keys(obj);
  const ordered = [
    ...keys.filter((k) => k === token),
    ...keys.filter((k) => k !== token && k.startsWith(token)).slice(0, 20)
  ];
  for (const k of ordered) {
    for (const row of obj[k] || []) {
      const w = row[0];
      if (!hits.has(w)) {
        hits.set(w, {
          word: row[0],
          tr: row[1] || '',
          pos: row[2] || '',
          meanings: [row[3] || ''].filter(Boolean),
          example: null
        });
      }
      if (hits.size >= limit) break;
    }
    if (hits.size >= limit) break;
  }

  const results = [...hits.values()];
  return { mode: 'en', total: results.length, results };
}

export async function downloadDictionary(onProgress = null) {
  const m = await loadDictManifest();
  if (!m || !Array.isArray(m.files) || !m.files.length) {
    throw new Error('Dictionary files are unavailable right now.');
  }
  if (typeof caches === 'undefined') {
    throw new Error('Offline storage is not supported in this browser.');
  }
  const cache = await caches.open(DICT_CACHE_NAME);
  const files = ['manifest.json', ...m.files];
  let done = 0;
  let failed = 0;
  const BATCH = 6;
  for (let i = 0; i < files.length; i += BATCH) {
    const slice = files.slice(i, i + BATCH);
    await Promise.all(slice.map(async (f) => {
      const url = `dict/${f}`;
      try {
        const hit = await cache.match(url);
        if (!hit) {
          const res = await fetch(url);
          if (!res.ok) throw new Error('fetch failed');
          await cache.put(url, res);
        }
      } catch {
        failed++;
      } finally {
        done++;
        if (onProgress) onProgress(done, files.length);
      }
    }));
  }
  if (failed === 0) setDictDownloaded(true);
  return { total: files.length, downloaded: done - failed, failed };
}

export async function removeDictionary() {
  if (typeof caches !== 'undefined') {
    try { await caches.delete(DICT_CACHE_NAME); } catch { /* ignore */ }
  }
  shardCache.clear();
  setDictDownloaded(false);
}
