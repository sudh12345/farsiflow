/**
 * Unified FarsiFlow Audio Engine (Piper neural Persian + device TTS fallback).
 *
 * Playback order for any Persian text:
 *   1. Offline Cache API / bundled Piper MP3 pack (www/audio/)
 *   2. Capacitor Android NativeTTSPlugin (fa-IR)
 *   3. Browser speechSynthesis (fa-IR / fa voice)
 *
 * Features:
 *   - Retries audio/manifest.json after transient offline/network failures.
 *   - Supports AbortController cancellation and accurate partial-pack recovery.
 *   - Uses shared spokenFormForTTS / LETTER_NAMES from domain/persian-text.js.
 *   - Supports speed control, repeat count, and stale-playback token cancellation.
 *   - Revokes temporary Object URLs cleanly when playback ends or aborts.
 */

import { state } from '../state.js';
import { toast } from '../ui/helpers.js';
import { setSpeechActiveCheck } from '../ui/feedback.js';
import { spokenFormForTTS } from '../domain/persian-text.js';

export const AUDIO_CACHE_NAME = 'farsiflow-audio-v1';
const LEGACY_IDB_NAME = 'farsiflow-audio-cache';
const DOWNLOADED_PACKS_KEY = 'farsiflow_audio_packs_v1';
const AUDIO_VERSION_KEY = 'farsiflow_audio_version_v1';

let manifest = { version: 0, providers: { piper: 0 }, items: {}, models: {}, packs: {} };
let manifestLoaded = false;
let manifestInFlight = null;
let currentAudio = null;
let currentObjectUrl = null;
let activeBtn = null;
let isSpeaking = false;
let playToken = 0;
let lastWarnAt = 0;

setSpeechActiveCheck(() => isSpeaking);

export function isAudioPlaying() {
  return isSpeaking;
}

export function purgeLegacyAudioCache() {
  try {
    if (typeof indexedDB !== 'undefined' && indexedDB.deleteDatabase) {
      indexedDB.deleteDatabase(LEGACY_IDB_NAME);
    }
  } catch {
    // ignore
  }
}

export async function pruneStaleAudioCache(validManifest = manifest) {
  const items = validManifest?.items || {};
  const validFiles = new Set(Object.values(items).map((v) => v?.file).filter(Boolean));
  if (!validFiles.size) return 0;

  try {
    const curVer = String(validManifest.audioVersion || validManifest.models?.piper || '');
    const prevVer = localStorage.getItem(AUDIO_VERSION_KEY) || '';
    if (curVer && prevVer && prevVer !== curVer) {
      saveDownloadedPacks([]);
    }
    if (curVer) localStorage.setItem(AUDIO_VERSION_KEY, curVer);
  } catch { /* ignore */ }

  if (typeof caches === 'undefined') return 0;
  let removed = 0;
  try {
    const cache = await caches.open(AUDIO_CACHE_NAME);
    const keys = await cache.keys();
    await Promise.all(keys.map(async (req) => {
      const url = new URL(req.url);
      const name = url.pathname.split('/').pop();
      if (name && name.endsWith('.mp3') && !validFiles.has(name)) {
        await cache.delete(req);
        removed++;
      }
    }));
  } catch { /* ignore */ }
  return removed;
}

export function loadAudioManifest({ force = false } = {}) {
  if (manifestLoaded && !force) return Promise.resolve(manifest);
  if (manifestInFlight && !force) return manifestInFlight;

  manifestInFlight = fetch('audio/manifest.json', { cache: 'no-cache' })
    .then(async (r) => {
      if (!r.ok) return null;
      const clone = r.clone();
      const data = await r.json();
      if (data && typeof data === 'object' && typeof caches !== 'undefined' && typeof document !== 'undefined') {
        try {
          const cache = await caches.open(AUDIO_CACHE_NAME);
          await cache.put(new URL('audio/manifest.json', document.baseURI).href, clone);
        } catch { /* ignore */ }
      }
      return data;
    })
    .then(async (data) => {
      if (!data) {
        manifestInFlight = null;
        return manifest;
      }
      if (data.version === 2 && data.items) {
        manifest = { ...data, packs: data.packs || {} };
      } else {
        const items = {};
        Object.keys(data).forEach((k) => {
          items[k] = { file: data[k], engine: 'bundled' };
        });
        manifest = {
          version: 1,
          bundled: Object.keys(items).length,
          total: Object.keys(items).length,
          providers: { piper: 0 },
          models: {},
          packs: {},
          items
        };
      }
      manifestLoaded = Object.keys(manifest.items || {}).length > 0;
      manifestInFlight = null;
      await pruneStaleAudioCache(manifest);
      return manifest;
    })
    .catch(() => {
      // Clear in-flight promise so future calls retry once connectivity returns
      manifestInFlight = null;
      return manifest;
    });
  return manifestInFlight;
}

export function getAudioStats() {
  return manifest;
}

export function hasBundledAudio() {
  return Object.keys(manifest.items || {}).length > 0;
}

export function getDownloadedPacks() {
  try {
    const raw = localStorage.getItem(DOWNLOADED_PACKS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveDownloadedPacks(list) {
  try {
    localStorage.setItem(DOWNLOADED_PACKS_KEY, JSON.stringify([...new Set(list)]));
  } catch {
    // ignore
  }
}

export function isPackDownloaded(packKey) {
  return getDownloadedPacks().includes(String(packKey));
}

export function getPackFileCount(packKey) {
  const files = manifest.packs?.[String(packKey)];
  return Array.isArray(files) ? files.length : 0;
}

/**
 * Inspect Cache API directly to determine how many clips in a pack are cached (supports interrupted recovery).
 */
export async function getPackCachedCount(packKey) {
  const files = manifest.packs?.[String(packKey)];
  if (!Array.isArray(files) || !files.length || typeof caches === 'undefined') return 0;
  try {
    const cache = await caches.open(AUDIO_CACHE_NAME);
    const keys = await cache.keys();
    const cachedNames = new Set(keys.map((r) => new URL(r.url).pathname.split('/').pop()));
    return files.reduce((acc, f) => acc + (cachedNames.has(f) ? 1 : 0), 0);
  } catch {
    return 0;
  }
}

export async function downloadAudioPack(packKey, onProgress = null, { signal } = {}) {
  await loadAudioManifest();
  const key = String(packKey);
  const files = manifest.packs?.[key];
  if (!Array.isArray(files) || !files.length) {
    throw new Error('No audio pack available for this section yet.');
  }
  if (typeof caches === 'undefined') {
    throw new Error('Offline storage is not supported in this browser.');
  }
  const cache = await caches.open(AUDIO_CACHE_NAME);
  let done = 0;
  let failed = 0;
  let canceled = false;
  const BATCH = 6;

  for (let i = 0; i < files.length; i += BATCH) {
    if (signal?.aborted) {
      canceled = true;
      break;
    }
    const slice = files.slice(i, i + BATCH);
    await Promise.all(slice.map(async (f) => {
      const url = `audio/${f}`;
      try {
        const hit = await cache.match(url);
        if (!hit) {
          const res = await fetch(url, signal ? { signal } : undefined);
          if (!res.ok) throw new Error('fetch failed');
          const ctype = (res.headers.get('content-type') || '').toLowerCase();
          if (ctype.includes('text/html')) throw new Error('unexpected html response');
          await cache.put(url, res);
        }
      } catch (err) {
        if (err?.name === 'AbortError') canceled = true;
        failed++;
      } finally {
        done++;
        if (onProgress) onProgress(done, files.length);
      }
    }));
  }

  if (!canceled && failed === 0 && done === files.length) {
    saveDownloadedPacks([...getDownloadedPacks(), key]);
  }
  return { total: files.length, downloaded: Math.max(0, done - failed), failed, canceled };
}

export async function removeAudioPack(packKey) {
  await loadAudioManifest();
  const key = String(packKey);
  const files = manifest.packs?.[key] || [];
  if (typeof caches !== 'undefined') {
    try {
      const cache = await caches.open(AUDIO_CACHE_NAME);
      const keep = new Set();
      for (const pk of getDownloadedPacks()) {
        if (pk === key) continue;
        for (const f of manifest.packs?.[pk] || []) keep.add(f);
      }
      await Promise.all(files.filter((f) => !keep.has(f)).map((f) => cache.delete(`audio/${f}`)));
    } catch {
      // ignore
    }
  }
  saveDownloadedPacks(getDownloadedPacks().filter((k) => k !== key));
}

function releaseObjectUrl() {
  if (currentObjectUrl) {
    try { URL.revokeObjectURL(currentObjectUrl); } catch { /* ignore */ }
    currentObjectUrl = null;
  }
}

export function stopAudio() {
  playToken++;
  isSpeaking = false;
  if (activeBtn) {
    activeBtn.classList.remove('playing');
    activeBtn = null;
  }
  if (currentAudio) {
    try {
      currentAudio.onended = null;
      currentAudio.onerror = null;
      currentAudio.pause();
      currentAudio.src = '';
    } catch { /* ignore */ }
    currentAudio = null;
  }
  releaseObjectUrl();
  try {
    window.speechSynthesis?.cancel();
  } catch { /* ignore */ }
  try {
    window.Capacitor?.Plugins?.NativeTTS?.stop?.();
  } catch { /* ignore */ }
}

function playUrl(src, rate, btn, token, isObjectUrl = false) {
  return new Promise((resolve, reject) => {
    if (token !== playToken) {
      if (isObjectUrl) try { URL.revokeObjectURL(src); } catch { /* ignore */ }
      return resolve();
    }
    const audio = new Audio(src);
    audio.playbackRate = Math.max(0.5, Math.min(2.0, rate));
    audio.preservesPitch = true;
    currentAudio = audio;
    if (isObjectUrl) currentObjectUrl = src;
    isSpeaking = true;
    if (btn) {
      activeBtn = btn;
      btn.classList.add('playing');
    }
    const cleanup = () => {
      if (currentAudio === audio) {
        currentAudio = null;
        isSpeaking = false;
        releaseObjectUrl();
      } else if (isObjectUrl) {
        try { URL.revokeObjectURL(src); } catch { /* ignore */ }
      }
      if (btn && activeBtn === btn) {
        btn.classList.remove('playing');
        activeBtn = null;
      }
    };
    audio.onended = () => { cleanup(); resolve(); };
    audio.onerror = (e) => { cleanup(); reject(e); };
    audio.play().catch((e) => { cleanup(); reject(e); });
  });
}

function tryNativeTTS(text, rate, btn, token) {
  const plugin = window.Capacitor?.Plugins?.NativeTTS;
  if (!plugin?.speak) return Promise.reject(new Error('no native plugin'));
  if (token !== playToken) return Promise.resolve();
  const spoken = spokenFormForTTS(text);
  isSpeaking = true;
  if (btn) {
    activeBtn = btn;
    btn.classList.add('playing');
  }
  return plugin.speak({ text: spoken, rate })
    .finally(() => {
      if (token !== playToken) return;
      isSpeaking = false;
      if (btn && activeBtn === btn) {
        btn.classList.remove('playing');
        activeBtn = null;
      }
    });
}

function tryBrowserTTS(text, rate, btn, token) {
  return new Promise((resolve, reject) => {
    if (!('speechSynthesis' in window)) return reject(new Error('no speechSynthesis'));
    if (token !== playToken) return resolve();
    const voices = window.speechSynthesis.getVoices();
    const faVoice = voices.find((v) => /^fa([-_]|$)/i.test(v.lang));
    if (!faVoice) return reject(new Error('no fa voice'));
    const spoken = spokenFormForTTS(text);
    const utt = new SpeechSynthesisUtterance(spoken);
    utt.voice = faVoice;
    utt.lang = faVoice.lang;
    utt.rate = Math.max(0.5, Math.min(1.5, rate * 0.92));
    isSpeaking = true;
    if (btn) {
      activeBtn = btn;
      btn.classList.add('playing');
    }
    const done = () => {
      if (token !== playToken) return;
      isSpeaking = false;
      if (btn && activeBtn === btn) {
        btn.classList.remove('playing');
        activeBtn = null;
      }
    };
    utt.onend = () => { done(); resolve(); };
    utt.onerror = () => { done(); reject(new Error('speechSynthesis error')); };
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utt);
  });
}

async function speakOnce(text, rate, button, token) {
  // 1. Offline Cache API / Bundled Piper neural MP3
  const entry = manifest.items?.[text];
  if (entry?.file) {
    const relUrl = `audio/${entry.file}`;
    try {
      if (typeof caches !== 'undefined') {
        const cache = await caches.open(AUDIO_CACHE_NAME);
        const hit = await cache.match(relUrl);
        if (hit) {
          const blob = await hit.blob();
          const objUrl = URL.createObjectURL(blob);
          await playUrl(objUrl, rate, button, token, true);
          return true;
        }
      }
    } catch { /* fall through to direct fetch */ }
    try {
      await playUrl(relUrl, rate, button, token, false);
      return true;
    } catch { /* fall through to device voice */ }
  }

  // 2. Native Android TTS plugin (Capacitor)
  try {
    await tryNativeTTS(text, rate, button, token);
    return true;
  } catch { /* fall through */ }

  // 3. Browser Persian TTS voice (if installed on device)
  try {
    await tryBrowserTTS(text, rate, button, token);
    return true;
  } catch { /* fall through */ }

  return false;
}

export async function speak(text, { slow = false, speed = null, repeat = 1, button = null } = {}) {
  if (!text) return false;
  const rate = slow ? 0.72 : (Number(speed) || Number(state.set.speed) || 1.0);
  const times = Math.max(1, Math.min(3, Math.floor(Number(repeat) || 1)));

  stopAudio();
  const token = playToken;
  await loadAudioManifest();
  if (token !== playToken) return false;

  let ok = false;
  for (let i = 0; i < times; i++) {
    if (token !== playToken) return ok;
    ok = await speakOnce(text, rate, button, token);
    if (!ok) break;
    if (i < times - 1 && token === playToken) {
      await new Promise((r) => setTimeout(r, 260));
    }
  }

  if (!ok && token === playToken) {
    const now = Date.now();
    if (now - lastWarnAt > 15_000) {
      lastWarnAt = now;
      toast("Audio isn't available offline right now. Connect once or download this level in Settings.");
    }
  }
  return ok;
}
