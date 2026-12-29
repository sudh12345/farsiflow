/**
 * Tactile Web Audio feedback & subtle device vibration.
 * Pure synthesized tones (zero audio files). Unlocks on the very first gesture
 * on Android, iOS, and Capacitor WebViews. Never plays over Persian audio.
 */

import { state } from '../state.js';

let ctx = null;
let unlocked = false;
let isSpeechActiveFn = () => false;

export function setSpeechActiveCheck(fn) {
  isSpeechActiveFn = typeof fn === 'function' ? fn : () => false;
}

function getCtx() {
  if (typeof window === 'undefined') return null;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  if (!ctx) {
    try {
      ctx = new AC();
    } catch {
      return null;
    }
  }
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
  return ctx;
}

/**
 * Unlock Web Audio silently on the first user gesture (critical for iOS Safari & APK).
 */
export function unlockAudio() {
  if (unlocked) return;
  const ac = getCtx();
  if (!ac) return;
  try {
    const buf = ac.createBuffer(1, 1, 22050);
    const src = ac.createBufferSource();
    src.buffer = buf;
    src.connect(ac.destination);
    src.start(0);
    unlocked = true;
  } catch {
    // ignore
  }
}

function canPlayFx() {
  return Boolean(state.set.snd) && !isSpeechActiveFn();
}

function tone(freq, dur, { type = 'sine', gain = 0.045, delay = 0, freqEnd = null, force = false } = {}) {
  if (!force && !canPlayFx()) return;
  if (force && !state.set.snd) return;
  const ac = getCtx();
  if (!ac) return;
  try {
    const t0 = ac.currentTime + delay;
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (freqEnd !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), t0 + dur);
    }
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(ac.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.01);
  } catch {
    // ignore audio glitches
  }
}

function noiseBurst(dur = 0.045, gain = 0.018) {
  if (!canPlayFx()) return;
  const ac = getCtx();
  if (!ac) return;
  try {
    const size = Math.max(1, Math.floor(ac.sampleRate * dur));
    const buf = ac.createBuffer(1, size, ac.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < size; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / size);
    const src = ac.createBufferSource();
    src.buffer = buf;
    const filter = ac.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1400;
    filter.Q.value = 1.1;
    const g = ac.createGain();
    g.gain.value = gain;
    src.connect(filter);
    filter.connect(g);
    g.connect(ac.destination);
    src.start();
  } catch {
    // ignore
  }
}

/** Light tap for buttons & toggles */
export function playTap() {
  tone(320, 0.032, { type: 'sine', gain: 0.024, freqEnd: 220 });
}

/** Soft marimba tick for tab/filter switches */
export function playTab() {
  tone(420, 0.042, { type: 'triangle', gain: 0.028, freqEnd: 480 });
}

/** Crisp ceramic click for word-bank tiles */
export function playTile() {
  tone(540, 0.036, { type: 'triangle', gain: 0.03, freqEnd: 640 });
}

/** Subtle parchment brush for flashcard flips */
export function playFlip() {
  noiseBurst(0.055, 0.022);
  tone(360, 0.04, { type: 'sine', gain: 0.016, freqEnd: 470, delay: 0.01 });
}

/** Warm two-note pluck for matching a pair */
export function playMatch() {
  tone(523.25, 0.11, { type: 'sine', gain: 0.042 });
  tone(659.25, 0.16, { type: 'sine', gain: 0.042, delay: 0.07 });
}

/** Existing calm right-answer chime */
export function playToneOk(enabled = state.set.snd) {
  if (!enabled) return;
  tone(587.3, 0.14, { type: 'sine', gain: 0.052, force: true });
  tone(880, 0.22, { type: 'sine', gain: 0.052, delay: 0.095, force: true });
}

/** Existing calm wrong-answer tone */
export function playToneBad(enabled = state.set.snd) {
  if (!enabled) return;
  tone(210, 0.22, { type: 'triangle', gain: 0.048, force: true });
}

/** Gentle four-note completion chord */
export function playComplete() {
  if (!state.set.snd) return;
  const notes = [587.33, 739.99, 880, 1174.66];
  notes.forEach((f, i) => {
    tone(f, 0.32, { type: 'sine', gain: 0.042, delay: i * 0.075, force: true });
  });
}

/**
 * Light vibration feedback where the device supports navigator.vibrate.
 */
export function haptic(kind = 'light') {
  if (!state.set.haptic) return;
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
  try {
    if (kind === 'ok') navigator.vibrate([12, 30, 18]);
    else if (kind === 'bad') navigator.vibrate([32, 24, 32]);
    else if (kind === 'complete') navigator.vibrate([16, 36, 16, 36, 28]);
    else navigator.vibrate(10);
  } catch {
    // ignore permission/platform rejections
  }
}
