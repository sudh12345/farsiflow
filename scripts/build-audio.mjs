#!/usr/bin/env node
/**
 * FarsiFlow Hybrid Audio Builder — Gemini TTS + Piper TTS
 *
 * Engine priority (configurable via --engine=auto|gemini|piper|espeak):
 *   1. Gemini TTS (gemini-3.8-flash-tts / gemini-3.8-flash-lite-tts) when GEMINI_API_KEY is set
 *   2. Piper TTS neural Persian voice (fa_IR-ganji_adabi-medium by default) via scripts/piper-batch.py
 *   3. Optional espeak-ng fallback (only when --allow-espeak is passed)
 *
 * Reads structured curriculum data from:
 *   - www/data/curriculum.json
 *   - www/data/alphabet.json
 *
 * Caches generated MP3s in .cache/audio/ so unchanged phrases are never re-synthesized.
 *
 * Outputs:
 *   - www/audio/<sha1>.mp3
 *   - www/audio/manifest.json (v2 format with provider stats)
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, 'www', 'audio');
const CACHE_DIR = path.join(ROOT, '.cache', 'audio');
const PIPER_CACHE = path.join(ROOT, '.cache', 'piper');
const TMP_DIR = path.join(ROOT, '.cache', 'tmp');

const args = process.argv.slice(2);
const flagVal = (name, def) => {
  const hit = args.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : def;
};
const hasFlag = (name) => args.includes(`--${name}`);

const ENGINE_MODE = flagVal('engine', process.env.TTS_ENGINE || 'auto').toLowerCase();
const ALLOW_ESPEAK = hasFlag('allow-espeak') || process.env.ALLOW_ESPEAK === '1';
const GEMINI_API_KEY = (process.env.GEMINI_API_KEY || '').trim();
const GEMINI_MODEL = flagVal('gemini-model', process.env.GEMINI_TTS_MODEL || 'gemini-3.8-flash-tts');
const GEMINI_VOICE = flagVal('gemini-voice', process.env.GEMINI_TTS_VOICE || 'Kore');
const PIPER_VOICE = flagVal('piper-voice', process.env.PIPER_VOICE || 'fa_IR-ganji_adabi-medium');
const LIMIT = Number(flagVal('limit', '0')) || 0;
const CONCURRENCY = Math.max(1, Math.min(8, Number(flagVal('concurrency', '3')) || 3));
const MP3_BITRATE = flagVal('bitrate', '48k');
const SAMPLE_RATE = flagVal('sample-rate', '24000');

const LETTER_NAMES = {
  'ا': 'الف', 'ب': 'بِ', 'پ': 'پِ', 'ت': 'تِ', 'ث': 'ثِ',
  'ج': 'جیم', 'چ': 'چِ', 'ح': 'حِ', 'خ': 'خِ', 'د': 'دال',
  'ذ': 'ذال', 'ر': 'رِ', 'ز': 'زِ', 'ژ': 'ژِ', 'س': 'سین',
  'ش': 'شین', 'ص': 'صاد', 'ض': 'ضاد', 'ط': 'طا', 'ظ': 'ظا',
  'ع': 'عین', 'غ': 'غین', 'ف': 'فِ', 'ق': 'قاف', 'ک': 'کاف',
  'گ': 'گاف', 'ل': 'لام', 'م': 'میم', 'ن': 'نون', 'و': 'واو',
  'ه': 'هِ', 'ی': 'یِ', 'آ': 'آ'
};

fs.mkdirSync(OUT_DIR, { recursive: true });
fs.mkdirSync(CACHE_DIR, { recursive: true });
fs.mkdirSync(TMP_DIR, { recursive: true });

function loadItems() {
  const curriculum = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/data/curriculum.json'), 'utf8'));
  const alphabet = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/data/alphabet.json'), 'utf8'));

  const map = new Map();
  const add = (text, kind, register = 'neutral') => {
    const clean = (text || '').trim();
    if (!clean) return;
    if (!map.has(clean)) {
      const spoken = LETTER_NAMES[clean] || clean.replace(/\s*\/\s*/g, ' ، ');
      const hash = crypto.createHash('sha1').update(clean).digest('hex').slice(0, 12);
      map.set(clean, { text: clean, spoken, kind, register, hash, file: `${hash}.mp3` });
    }
  };

  for (const unit of curriculum.units) {
    const isLetter = unit.kind === 'letters';
    for (const w of unit.words || []) add(w.fa, isLetter ? 'letter' : 'word', w.register || 'neutral');
    for (const s of unit.sentences || []) add(s.fa, 'sentence', s.register || 'neutral');
    for (const d of unit.dialogue || []) add(d.fa, 'sentence', 'spoken');
  }
  for (const letter of alphabet) {
    add(letter.char, 'letter', 'neutral');
    if (letter.example?.fa) add(letter.example.fa, 'word', 'neutral');
  }
  const refPath = path.join(ROOT, 'www/data/reference.json');
  if (fs.existsSync(refPath)) {
    const ref = JSON.parse(fs.readFileSync(refPath, 'utf8'));
    for (const grp of Object.values(ref.vowels || {})) {
      for (const v of grp || []) {
        for (const ex of v.examples || []) add(ex.plain || ex.fa, 'word', 'neutral');
      }
    }
    for (const s of ref.specialLetters || []) {
      add(s.char, 'letter', 'neutral');
      for (const p of s.pairs || []) add(p.fa, 'word', 'neutral');
    }
    for (const j of ref.letterJoining || []) add(j.word, 'word', 'neutral');
    for (const v of ref.verbStems || []) {
      add(v.inf, 'word', 'neutral');
      if (v.exPres) add(v.exPres.split('/')[0].trim(), 'word', 'neutral');
    }
    for (const g of ref.grammarGuide || []) {
      for (const ex of g.examples || []) add(ex.fa, 'sentence', 'neutral');
    }
  }

  let list = [...map.values()];
  if (LIMIT > 0) list = list.slice(0, LIMIT);
  return list;
}

async function hasCmd(cmd) {
  try {
    await execFileAsync('which', [cmd]);
    return true;
  } catch {
    return false;
  }
}

async function wavToMp3(wavPath, mp3Path) {
  await execFileAsync('ffmpeg', [
    '-y', '-loglevel', 'error',
    '-i', wavPath,
    '-ar', SAMPLE_RATE,
    '-ac', '1',
    '-b:a', MP3_BITRATE,
    mp3Path
  ]);
}

function readCacheMeta(hash) {
  const metaPath = path.join(CACHE_DIR, `${hash}.json`);
  const mp3Path = path.join(CACHE_DIR, `${hash}.mp3`);
  if (!fs.existsSync(mp3Path) || fs.statSync(mp3Path).size < 120) return null;
  if (fs.existsSync(metaPath)) {
    try {
      return JSON.parse(fs.readFileSync(metaPath, 'utf8'));
    } catch {
      return { engine: 'unknown' };
    }
  }
  return { engine: 'unknown' };
}

function writeCacheEntry(hash, mp3Path, engine, meta = {}) {
  const cachedMp3 = path.join(CACHE_DIR, `${hash}.mp3`);
  if (path.resolve(mp3Path) !== path.resolve(cachedMp3)) {
    fs.copyFileSync(mp3Path, cachedMp3);
  }
  fs.writeFileSync(
    path.join(CACHE_DIR, `${hash}.json`),
    JSON.stringify({ engine, model: meta.model || '', voice: meta.voice || '', updatedAt: new Date().toISOString() })
  );
}

function extractGeminiAudioBase64(json) {
  // Interactions API v1beta response shape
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
  // Fallback for output_audio convenience field
  if (json?.output_audio?.data) return json.output_audio.data;
  return null;
}

function styleForItem(item) {
  if (item.kind === 'letter') {
    return 'Clear, crisp Iranian Persian pronunciation of a single alphabet letter name, calm tutor pace.';
  }
  if (item.register === 'spoken') {
    return 'Natural, friendly everyday Tehran Persian conversation, warm and clear for learners.';
  }
  if (item.register === 'literary') {
    return 'Warm, expressive classical Iranian Persian recitation, clear diction and measured rhythm.';
  }
  return 'Clear, natural Iranian Persian language tutor voice, neutral accent, unhurried pace.';
}

async function synthGeminiOne(item) {
  const url = 'https://generativelanguage.googleapis.com/v1beta/interactions';
  const payload = {
    model: GEMINI_MODEL,
    input: [{
      type: 'user_input',
      content: [{
        type: 'text',
        text: item.spoken,
        annotations: [{
          type: 'speech_metadata',
          style: styleForItem(item)
        }]
      }]
    }],
    response_format: { type: 'audio' },
    generation_config: {
      speech_config: [{ voice: GEMINI_VOICE }]
    }
  };

  let lastErr;
  for (let attempt = 1; attempt <= 3; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 30_000);
    try {
      const res = await fetch(url, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': GEMINI_API_KEY
        },
        body: JSON.stringify(payload)
      });

      if (res.status === 429 || res.status >= 500) {
        const text = await res.text().catch(() => '');
        lastErr = new Error(`HTTP ${res.status}: ${text.slice(0, 140)}`);
        if (attempt < 3) {
          await new Promise((r) => setTimeout(r, 1200 * attempt * attempt));
          continue;
        }
        throw lastErr;
      }

      if (!res.ok) {
        const text = await res.text().catch(() => '');
        throw new Error(`HTTP ${res.status}: ${text.slice(0, 200)}`);
      }

      const data = await res.json();
      const b64 = extractGeminiAudioBase64(data);
      if (!b64) throw new Error('No audio payload in Gemini response');

      const wavPath = path.join(TMP_DIR, `${item.hash}-gemini.wav`);
      const mp3Path = path.join(CACHE_DIR, `${item.hash}.mp3`);
      fs.writeFileSync(wavPath, Buffer.from(b64, 'base64'));
      await wavToMp3(wavPath, mp3Path);
      try { fs.unlinkSync(wavPath); } catch {}
      writeCacheEntry(item.hash, mp3Path, 'gemini', { model: GEMINI_MODEL, voice: GEMINI_VOICE });
      return true;
    } catch (err) {
      lastErr = err;
      if (attempt === 3) throw lastErr;
      await new Promise((r) => setTimeout(r, 800 * attempt));
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastErr;
}

async function runGemini(items) {
  let ok = 0;
  let quotaStopped = false;
  let done = 0;
  const remaining = [];
  const queue = [...items];

  const worker = async () => {
    while (queue.length) {
      const item = queue.shift();
      if (quotaStopped) {
        remaining.push(item);
        continue;
      }
      try {
        await synthGeminiOne(item);
        ok++;
      } catch (err) {
        const msg = err.message || String(err);
        if (/HTTP (401|403|404)/.test(msg)) {
          console.warn(`[gemini] Stopping Gemini synthesis due to API error: ${msg}`);
          quotaStopped = true;
        } else {
          console.warn(`[gemini] Fallback queued for "${item.text}": ${msg}`);
        }
        remaining.push(item);
      }
      done++;
      if (done % 25 === 0 || done === items.length) {
        console.log(`[gemini] Progress: ${done}/${items.length} (ok=${ok}, fallback=${remaining.length})`);
      }
    }
  };

  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  return { ok, remaining };
}

async function runPiper(items) {
  if (!items.length) return { ok: 0, remaining: [] };

  const jobsPath = path.join(TMP_DIR, 'piper-jobs.json');
  const reportPath = path.join(TMP_DIR, 'piper-report.json');
  const jobs = items.map((it) => ({
    text: it.text,
    spoken: it.spoken,
    wav: path.join(TMP_DIR, `${it.hash}-piper.wav`)
  }));
  fs.writeFileSync(jobsPath, JSON.stringify(jobs));

  const pythonCmd = (await hasCmd('python3')) ? 'python3' : 'python';
  try {
    await execFileAsync(pythonCmd, [
      path.join(ROOT, 'scripts', 'piper-batch.py'),
      '--jobs', jobsPath,
      '--voice', PIPER_VOICE,
      '--cache-dir', PIPER_CACHE,
      '--report', reportPath
    ], { maxBuffer: 1024 * 1024 * 8 });
  } catch (err) {
    console.warn(`[piper] Batch runner failed: ${err.message}`);
    if (err.stderr) console.warn(err.stderr.trim().slice(-600));
    return { ok: 0, remaining: items };
  }

  let ok = 0;
  const remaining = [];
  for (const item of items) {
    const wavPath = path.join(TMP_DIR, `${item.hash}-piper.wav`);
    const mp3Path = path.join(CACHE_DIR, `${item.hash}.mp3`);
    if (fs.existsSync(wavPath) && fs.statSync(wavPath).size > 120) {
      try {
        await wavToMp3(wavPath, mp3Path);
        writeCacheEntry(item.hash, mp3Path, 'piper', { model: PIPER_VOICE, voice: PIPER_VOICE });
        ok++;
      } catch (err) {
        console.warn(`[piper] ffmpeg failed for "${item.text}": ${err.message}`);
        remaining.push(item);
      } finally {
        try { fs.unlinkSync(wavPath); } catch {}
      }
    } else {
      remaining.push(item);
    }
  }
  return { ok, remaining };
}

async function runEspeak(items) {
  if (!items.length) return { ok: 0, remaining: [] };
  let ok = 0;
  const remaining = [];
  for (const item of items) {
    const wavPath = path.join(TMP_DIR, `${item.hash}-espeak.wav`);
    const mp3Path = path.join(CACHE_DIR, `${item.hash}.mp3`);
    try {
      await execFileAsync('espeak-ng', ['-v', 'fa', '-s', '135', '-w', wavPath, item.spoken]);
      await wavToMp3(wavPath, mp3Path);
      writeCacheEntry(item.hash, mp3Path, 'espeak', { model: 'espeak-ng-fa' });
      ok++;
    } catch (err) {
      console.warn(`[espeak] Failed for "${item.text}": ${err.message}`);
      remaining.push(item);
    } finally {
      try { fs.unlinkSync(wavPath); } catch {}
    }
  }
  return { ok, remaining };
}

async function main() {
  if (!(await hasCmd('ffmpeg'))) {
    throw new Error('ffmpeg is required to transcode synthesized audio to MP3.');
  }

  const items = loadItems();
  console.log(`Found ${items.length} unique Persian audio items (engine=${ENGINE_MODE}).`);

  const useGemini = (ENGINE_MODE === 'auto' || ENGINE_MODE === 'gemini') && GEMINI_API_KEY.length > 0;
  const usePiper = ENGINE_MODE === 'auto' || ENGINE_MODE === 'piper';
  const useEspeak = ENGINE_MODE === 'espeak' || ALLOW_ESPEAK;

  if (ENGINE_MODE === 'gemini' && !GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY is required when --engine=gemini.');
  }

  const needSynth = [];
  let cachedCount = 0;

  for (const item of items) {
    const cached = readCacheMeta(item.hash);
    if (cached) {
      // Upgrade cached non-gemini items when GEMINI_API_KEY is explicitly enabled
      if (useGemini && cached.engine !== 'gemini' && (ENGINE_MODE === 'gemini' || hasFlag('upgrade-to-gemini'))) {
        needSynth.push(item);
      } else {
        cachedCount++;
      }
    } else {
      needSynth.push(item);
    }
  }

  console.log(`Cache hits: ${cachedCount}, items to synthesize: ${needSynth.length}`);

  let pending = needSynth;
  if (pending.length && useGemini) {
    console.log(`Synthesizing with Gemini TTS (${GEMINI_MODEL}, voice=${GEMINI_VOICE})...`);
    const res = await runGemini(pending);
    console.log(`Gemini TTS synthesized ${res.ok} items.`);
    pending = res.remaining;
  } else if (pending.length && !GEMINI_API_KEY && ENGINE_MODE === 'auto') {
    console.log('No GEMINI_API_KEY set — proceeding directly to neural Piper Persian TTS.');
  }

  if (pending.length && usePiper) {
    console.log(`Synthesizing ${pending.length} items with Piper Persian TTS (${PIPER_VOICE})...`);
    const res = await runPiper(pending);
    console.log(`Piper TTS synthesized ${res.ok} items.`);
    pending = res.remaining;
  }

  if (pending.length && useEspeak) {
    console.log(`Synthesizing ${pending.length} remaining items with espeak-ng fallback...`);
    const res = await runEspeak(pending);
    console.log(`espeak-ng synthesized ${res.ok} items.`);
    pending = res.remaining;
  }

  // Materialize www/audio/ from cache and write manifest v2
  const manifestItems = {};
  const providers = { gemini: 0, piper: 0, espeak: 0, unknown: 0 };

  for (const item of items) {
    const cached = readCacheMeta(item.hash);
    if (!cached) continue;
    const src = path.join(CACHE_DIR, `${item.hash}.mp3`);
    const dst = path.join(OUT_DIR, item.file);
    fs.copyFileSync(src, dst);
    const engine = providers[cached.engine] !== undefined ? cached.engine : 'unknown';
    providers[engine]++;
    manifestItems[item.text] = { file: item.file, engine };
  }

  const count = Object.keys(manifestItems).length;
  const manifest = {
    version: 2,
    generatedAt: new Date().toISOString(),
    total: items.length,
    bundled: count,
    providers,
    models: {
      gemini: useGemini ? `${GEMINI_MODEL} (${GEMINI_VOICE})` : null,
      piper: usePiper ? PIPER_VOICE : null
    },
    items: manifestItems
  };

  fs.writeFileSync(path.join(OUT_DIR, 'manifest.json'), JSON.stringify(manifest, null, 2));
  console.log(
    `Bundled ${count}/${items.length} audio files -> gemini=${providers.gemini}, piper=${providers.piper}, espeak=${providers.espeak}`
  );

  if (count < items.length) {
    console.warn(`Missing ${items.length - count} items.`);
    if (hasFlag('strict')) process.exit(1);
  }
}

main().catch((err) => {
  console.error(`[build-audio] ${err.message}`);
  process.exit(1);
});
