/**
 * Unified FarsiFlow Audio Engine (Piper neural Persian + device TTS fallback).
 *
 * Playback order for any Persian text:
 *   1. Offline Cache API / bundled Piper MP3 pack (www/audio/)
 *   2. Capacitor Android NativeTTSPlugin (fa-IR)
 *   3. Browser speechSynthesis (fa-IR / fa voice)
 *
 * Deletes any legacy IndexedDB audio cache on startup.
 * Supports downloading audio packs one level at a time for offline study.
 */

import { state } from './state.js';
import { toast } from './ui.js';
import { setSpeechActiveCheck } from './feedback.js';

export const AUDIO_CACHE_NAME = 'farsiflow-audio-v1';
const LEGACY_IDB_NAME = 'farsiflow-audio-cache';
const DOWNLOADED_PACKS_KEY = 'farsiflow_audio_packs_v1';

let manifest = { version: 0, providers: { piper: 0 }, items: {}, models: {}, packs: {} };
let manifestReady = null;
let currentAudio = null;
let activeBtn = null;
let isSpeaking = false;
let warnedMissing = false;

setSpeechActiveCheck(() => isSpeaking);

export function isAudioPlaying() {
  return isSpeaking;
}

/**
 * Remove legacy cloud TTS IndexedDB cache left over from earlier versions.
 */
export function purgeLegacyAudioCache() {
  try {
    if (typeof indexedDB !== 'undefined' && indexedDB.deleteDatabase) {
      indexedDB.deleteDatabase(LEGACY_IDB_NAME);
    }
  } catch {
    // ignore
  }
}

const AUDIO_VERSION_KEY = 'farsiflow_audio_version_v1';

export async function pruneStaleAudioCache(validManifest = manifest) {
  const items = validManifest?.items || {};
  const validFiles = new Set(Object.values(items).map((v) => v?.file).filter(Boolean));
  if (!validFiles.size) return 0;

  // Reset downloaded pack markers if the voice/model version changed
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

export function loadAudioManifest() {
  if (manifestReady) return manifestReady;
  manifestReady = fetch('audio/manifest.json', { cache: 'no-cache' })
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
      if (!data) return manifest;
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
      await pruneStaleAudioCache(manifest);
      return manifest;
    })
    .catch(() => manifest);
  return manifestReady;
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

export async function downloadAudioPack(packKey, onProgress = null) {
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
  const BATCH = 6;
  for (let i = 0; i < files.length; i += BATCH) {
    const slice = files.slice(i, i + BATCH);
    await Promise.all(slice.map(async (f) => {
      const url = `audio/${f}`;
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
  if (failed === 0) {
    saveDownloadedPacks([...getDownloadedPacks(), key]);
  }
  return { total: files.length, downloaded: done - failed, failed };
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

export function stopAudio() {
  isSpeaking = false;
  if (activeBtn) {
    activeBtn.classList.remove('playing');
    activeBtn = null;
  }
  if (currentAudio) {
    try {
      currentAudio.pause();
      currentAudio.src = '';
    } catch { /* ignore */ }
    currentAudio = null;
  }
  try {
    window.speechSynthesis?.cancel();
  } catch { /* ignore */ }
  try {
    window.Capacitor?.Plugins?.NativeTTS?.stop?.();
  } catch { /* ignore */ }
}

function playUrl(src, rate, btn) {
  return new Promise((resolve, reject) => {
    stopAudio();
    const audio = new Audio(src);
    audio.playbackRate = rate;
    audio.preservesPitch = true;
    currentAudio = audio;
    isSpeaking = true;
    if (btn) {
      activeBtn = btn;
      btn.classList.add('playing');
    }
    const cleanup = () => {
      if (currentAudio === audio) {
        currentAudio = null;
        isSpeaking = false;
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

const LETTER_NAMES = {
  'ا': 'الف', 'ب': 'بِ', 'پ': 'پِ', 'ت': 'تِ', 'ث': 'ثِ',
  'ج': 'جیم', 'چ': 'چِ', 'ح': 'حِ', 'خ': 'خِ', 'د': 'دال',
  'ذ': 'ذال', 'ر': 'رِ', 'ز': 'زِ', 'ژ': 'ژِ', 'س': 'سین',
  'ش': 'شین', 'ص': 'صاد', 'ض': 'ضاد', 'ط': 'طا', 'ظ': 'ظا',
  'ع': 'عین', 'غ': 'غین', 'ف': 'فِ', 'ق': 'قاف', 'ک': 'کاف',
  'گ': 'گاف', 'ل': 'لام', 'م': 'میم', 'ن': 'نون', 'و': 'واو',
  'ه': 'هِ', 'ی': 'یِ', 'آ': 'آ'
};

function tryNativeTTS(text, rate, btn) {
  const plugin = window.Capacitor?.Plugins?.NativeTTS;
  if (!plugin?.speak) return Promise.reject(new Error('no native plugin'));
  const spoken = LETTER_NAMES[text] || text.replace(/\s*\/\s*/g, ' ، ');
  stopAudio();
  isSpeaking = true;
  if (btn) {
    activeBtn = btn;
    btn.classList.add('playing');
  }
  return plugin.speak({ text: spoken, rate })
    .finally(() => {
      isSpeaking = false;
      if (btn && activeBtn === btn) {
        btn.classList.remove('playing');
        activeBtn = null;
      }
    });
}

function tryBrowserTTS(text, rate, btn) {
  return new Promise((resolve, reject) => {
    if (!('speechSynthesis' in window)) return reject(new Error('no speechSynthesis'));
    const voices = window.speechSynthesis.getVoices();
    const faVoice = voices.find((v) => /^fa([-_]|$)/i.test(v.lang));
    if (!faVoice) return reject(new Error('no fa voice'));
    const spoken = LETTER_NAMES[text] || text.replace(/\s*\/\s*/g, ' ، ');
    const utt = new SpeechSynthesisUtterance(spoken);
    utt.voice = faVoice;
    utt.lang = faVoice.lang;
    utt.rate = Math.max(0.5, Math.min(1.5, rate * 0.92));
    stopAudio();
    isSpeaking = true;
    if (btn) {
      activeBtn = btn;
      btn.classList.add('playing');
    }
    const done = () => {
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

export async function speak(text, { slow = false, button = null } = {}) {
  if (!text) return;
  const rate = slow ? 0.72 : Number(state.set.speed) || 1.0;
  await loadAudioManifest();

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
          try {
            await playUrl(objUrl, rate, button);
            return;
          } finally {
            setTimeout(() => URL.revokeObjectURL(objUrl), 1500);
          }
        }
      }
    } catch { /* fall through to direct fetch */ }
    try {
      await playUrl(relUrl, rate, button);
      return;
    } catch { /* fall through to device voice */ }
  }

  // 2. Native Android TTS plugin (Capacitor)
  try {
    await tryNativeTTS(text, rate, button);
    return;
  } catch { /* fall through */ }

  // 3. Browser Persian TTS voice (if installed on device)
  try {
    await tryBrowserTTS(text, rate, button);
    return;
  } catch { /* fall through */ }

  if (!warnedMissing) {
    warnedMissing = true;
    toast("Audio isn't available offline right now. Connect once or download this level in Settings.");
  }
}
