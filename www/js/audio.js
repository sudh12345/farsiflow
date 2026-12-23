/**
 * Unified FarsiFlow Audio Engine
 *
 * Playback order for any Persian text:
 *   1. IndexedDB-cached live Gemini TTS clip (when user enabled Gemini TTS)
 *   2. Bundled offline audio pack (www/audio/ — generated via Gemini 3.8 Flash TTS or Piper Persian neural TTS)
 *   3. Live Gemini TTS request (only if user enabled it & entered their own API key locally)
 *   4. Capacitor Android NativeTTSPlugin (fa-IR)
 *   5. Browser speechSynthesis (fa-IR / fa voice)
 */

import { state } from './state.js';
import { toast } from './ui.js';

let manifest = { version: 0, providers: { gemini: 0, piper: 0, espeak: 0 }, items: {}, models: {} };
let manifestReady = null;
let currentAudio = null;
let activeBtn = null;
let warnedMissing = false;

const IDB_NAME = 'farsiflow-audio-cache';
const IDB_STORE = 'clips';

function openCacheDB() {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) return reject(new Error('no indexedDB'));
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) db.createObjectStore(IDB_STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbGet(key) {
  try {
    const db = await openCacheDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(key);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

async function idbPut(key, blob) {
  try {
    const db = await openCacheDB();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const req = tx.objectStore(IDB_STORE).put(blob, key);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    // ignore storage errors
  }
}

export async function clearLiveAudioCache() {
  try {
    const db = await openCacheDB();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const req = tx.objectStore(IDB_STORE).clear();
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    // ignore
  }
}

export function loadAudioManifest() {
  if (manifestReady) return manifestReady;
  manifestReady = fetch('audio/manifest.json')
    .then((r) => (r.ok ? r.json() : null))
    .then((data) => {
      if (!data) return manifest;
      if (data.version === 2 && data.items) {
        manifest = data;
      } else {
        // Backward compatibility for legacy flat manifest
        const items = {};
        Object.keys(data).forEach((k) => {
          items[k] = { file: data[k], engine: 'bundled' };
        });
        manifest = {
          version: 1,
          bundled: Object.keys(items).length,
          total: Object.keys(items).length,
          providers: { gemini: 0, piper: 0, espeak: 0 },
          models: {},
          items
        };
      }
      return manifest;
    })
    .catch(() => manifest);
  return manifestReady;
}

export function getAudioStats() {
  return manifest;
}

export function audioSummaryLabel() {
  if (state.set.geminiEnabled && state.set.geminiKey) {
    return `Gemini live · ${state.set.geminiVoice}`;
  }
  const p = manifest.providers || {};
  const bundled = Object.keys(manifest.items || {}).length;
  if (p.gemini > 0 && p.piper > 0) return `Gemini + Piper (${bundled})`;
  if (p.gemini > 0) return `Gemini TTS (${p.gemini})`;
  if (p.piper > 0) return `Piper Neural (${p.piper})`;
  if (bundled > 0) return `Offline Pack (${bundled})`;
  return 'Device TTS fallback';
}

export function stopAudio() {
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

function playBlobOrUrl(src, rate, btn, revokeAfter = false) {
  return new Promise((resolve, reject) => {
    stopAudio();
    const audio = new Audio(src);
    audio.playbackRate = rate;
    audio.preservesPitch = true;
    currentAudio = audio;
    if (btn) {
      activeBtn = btn;
      btn.classList.add('playing');
    }
    const cleanup = () => {
      if (btn && activeBtn === btn) {
        btn.classList.remove('playing');
        activeBtn = null;
      }
      if (currentAudio === audio) currentAudio = null;
      if (revokeAfter) {
        try { URL.revokeObjectURL(src); } catch { /* ignore */ }
      }
    };
    audio.onended = () => { cleanup(); resolve(); };
    audio.onerror = (e) => { cleanup(); reject(e); };
    audio.play().catch((e) => { cleanup(); reject(e); });
  });
}

function base64ToBlob(b64, mime = 'audio/wav') {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

function extractGeminiAudio(json) {
  if (Array.isArray(json?.steps)) {
    for (let i = json.steps.length - 1; i >= 0; i--) {
      const step = json.steps[i];
      if (step?.type === 'model_output' && Array.isArray(step.content)) {
        for (let j = step.content.length - 1; j >= 0; j--) {
          const part = step.content[j];
          if (part?.type === 'audio' && part?.data) return part.data;
        }
      }
    }
  }
  return json?.output_audio?.data || null;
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

export async function synthesizeGeminiBlob(text, { model, voice, apiKey } = {}) {
  const key = (apiKey ?? state.set.geminiKey ?? '').trim();
  if (!key) throw new Error('Gemini API key is empty');

  const spoken = LETTER_NAMES[text] || text.replace(/\s*\/\s*/g, ' ، ');
  const useModel = model || state.set.geminiModel || 'gemini-3.8-flash-tts';
  const useVoice = voice || state.set.geminiVoice || 'Kore';

  const res = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': key
    },
    body: JSON.stringify({
      model: useModel,
      input: [{
        type: 'user_input',
        content: [{
          type: 'text',
          text: spoken,
          annotations: [{
            type: 'speech_metadata',
            style: 'Clear, warm, natural Iranian Persian language tutor pronunciation.'
          }]
        }]
      }],
      response_format: { type: 'audio' },
      generation_config: { speech_config: [{ voice: useVoice }] }
    })
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Gemini TTS HTTP ${res.status}: ${body.slice(0, 120)}`);
  }

  const data = await res.json();
  const b64 = extractGeminiAudio(data);
  if (!b64) throw new Error('Gemini returned no audio data');
  return base64ToBlob(b64, 'audio/wav');
}

function tryNativeTTS(text, rate) {
  const plugin = window.Capacitor?.Plugins?.NativeTTS;
  if (!plugin?.speak) return Promise.reject(new Error('no native plugin'));
  const spoken = LETTER_NAMES[text] || text.replace(/\s*\/\s*/g, ' ، ');
  return plugin.speak({ text: spoken, rate });
}

function tryBrowserTTS(text, rate) {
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
    utt.onend = () => resolve();
    utt.onerror = () => reject(new Error('speechSynthesis error'));
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utt);
  });
}

export async function speak(text, { slow = false, button = null } = {}) {
  if (!text) return;
  const rate = slow ? 0.72 : Number(state.set.speed) || 1.0;
  await loadAudioManifest();

  const useGeminiLive = state.set.geminiEnabled && Boolean(state.set.geminiKey?.trim());
  const cacheKey = `${state.set.geminiModel}|${state.set.geminiVoice}|${text}`;

  // 1. Cached live Gemini audio
  if (useGeminiLive) {
    const cachedBlob = await idbGet(cacheKey);
    if (cachedBlob) {
      try {
        const url = URL.createObjectURL(cachedBlob);
        await playBlobOrUrl(url, rate, button, true);
        return;
      } catch { /* fall through */ }
    }
  }

  // 2. If user wants live Gemini FIRST and has a key, synthesize & cache
  if (useGeminiLive) {
    try {
      const blob = await synthesizeGeminiBlob(text);
      await idbPut(cacheKey, blob);
      const url = URL.createObjectURL(blob);
      await playBlobOrUrl(url, rate, button, true);
      return;
    } catch (err) {
      console.warn('[audio] Live Gemini TTS failed, falling back:', err.message);
    }
  }

  // 3. Bundled offline pack (Gemini / Piper neural MP3s)
  const entry = manifest.items?.[text];
  if (entry?.file) {
    try {
      await playBlobOrUrl(`audio/${entry.file}`, rate, button, false);
      return;
    } catch { /* fall through */ }
  }

  // 4. Native Android TTS plugin (Capacitor)
  try {
    await tryNativeTTS(text, rate);
    return;
  } catch { /* fall through */ }

  // 5. Browser Persian TTS voice (if installed on OS)
  try {
    await tryBrowserTTS(text, rate);
    return;
  } catch { /* fall through */ }

  if (!warnedMissing) {
    warnedMissing = true;
    toast('Audio pack not bundled yet — add Gemini key in Settings or run npm run build:audio');
  }
}
