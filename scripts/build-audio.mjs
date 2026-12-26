#!/usr/bin/env node
/**
 * FarsiFlow Audio Builder — Piper Neural Persian TTS (fa_IR)
 *
 * Encodes the voice/model slug inside every MP3 filename so voice upgrades
 * never collide with stale cached clips on user devices.
 * Exits non-zero if any item fails to synthesize (no robotic espeak fallback).
 *
 * Outputs:
 *   - www/audio/<voiceSlug>-<sha1_12>.mp3
 *   - www/audio/manifest.json (v2 with modelVersion and per-level offline packs)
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

const PIPER_VOICE = flagVal('piper-voice', process.env.PIPER_VOICE || 'fa_IR-ganji_adabi-medium');
const VOICE_TAG = PIPER_VOICE.replace(/^fa_IR-/, '').replace(/[^a-zA-Z0-9_-]/g, '_');
const LIMIT = Number(flagVal('limit', '0')) || 0;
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
  const packs = { script: new Set() };
  for (let i = 0; i < curriculum.levels.length; i++) packs[String(i)] = new Set();

  const add = (text, kind, packKey) => {
    const clean = (text || '').trim();
    if (!clean) return;
    if (!map.has(clean)) {
      const spoken = LETTER_NAMES[clean] || clean.replace(/\s*\/\s*/g, ' ، ');
      const hash = crypto.createHash('sha1').update(`${PIPER_VOICE}\0${clean}`).digest('hex').slice(0, 12);
      map.set(clean, { text: clean, spoken, kind, hash, file: `${VOICE_TAG}-${hash}.mp3` });
    }
    if (packKey !== undefined && packs[packKey]) packs[packKey].add(map.get(clean).file);
  };

  for (const unit of curriculum.units) {
    const isLetter = unit.kind === 'letters';
    const pk = String(unit.level);
    for (const w of unit.words || []) add(w.fa, isLetter ? 'letter' : 'word', pk);
    for (const s of unit.sentences || []) add(s.fa, 'sentence', pk);
    for (const d of unit.dialogue || []) add(d.fa, 'sentence', pk);
  }
  for (const letter of alphabet) {
    add(letter.char, 'letter', 'script');
    if (letter.example?.fa) add(letter.example.fa, 'word', 'script');
  }
  const refPath = path.join(ROOT, 'www/data/reference.json');
  if (fs.existsSync(refPath)) {
    const ref = JSON.parse(fs.readFileSync(refPath, 'utf8'));
    for (const grp of Object.values(ref.vowels || {})) {
      for (const v of grp || []) {
        for (const ex of v.examples || []) add(ex.plain || ex.fa, 'word', 'script');
      }
    }
    for (const s of ref.specialLetters || []) {
      add(s.char, 'letter', 'script');
      for (const p of s.pairs || []) add(p.fa, 'word', 'script');
    }
    for (const j of ref.letterJoining || []) add(j.word, 'word', 'script');
    for (const v of ref.verbStems || []) {
      add(v.inf, 'word', '1');
      if (v.exPres) add(v.exPres.split('/')[0].trim(), 'word', '1');
    }
    for (const g of ref.grammarGuide || []) {
      for (const ex of g.examples || []) add(ex.fa, 'sentence', '2');
    }
  }
  const poetsPath = path.join(ROOT, 'www/data/poets.json');
  if (fs.existsSync(poetsPath)) {
    packs.poets = new Set();
    const poets = JSON.parse(fs.readFileSync(poetsPath, 'utf8'));
    for (const p of poets) {
      for (const c of p.couplets || []) {
        add(c.fa, 'sentence', 'poets');
      }
    }
  }

  let list = [...map.values()];
  if (LIMIT > 0) list = list.slice(0, LIMIT);
  const packObj = {};
  for (const [k, set] of Object.entries(packs)) packObj[k] = [...set].sort();
  return { items: list, packs: packObj };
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

function readCacheMeta(cacheKey) {
  const metaPath = path.join(CACHE_DIR, `${cacheKey}.json`);
  const mp3Path = path.join(CACHE_DIR, `${cacheKey}.mp3`);
  if (!fs.existsSync(mp3Path) || fs.statSync(mp3Path).size < 120) return null;
  if (fs.existsSync(metaPath)) {
    try {
      return JSON.parse(fs.readFileSync(metaPath, 'utf8'));
    } catch {
      return null;
    }
  }
  return null;
}

function writeCacheEntry(cacheKey, mp3Path, voice) {
  const cachedMp3 = path.join(CACHE_DIR, `${cacheKey}.mp3`);
  if (path.resolve(mp3Path) !== path.resolve(cachedMp3)) {
    fs.copyFileSync(mp3Path, cachedMp3);
  }
  fs.writeFileSync(
    path.join(CACHE_DIR, `${cacheKey}.json`),
    JSON.stringify({ engine: 'piper', voice, updatedAt: new Date().toISOString() })
  );
}

async function runPiper(items) {
  if (!items.length) return { ok: 0, remaining: [] };

  const jobsPath = path.join(TMP_DIR, 'piper-jobs.json');
  const reportPath = path.join(TMP_DIR, 'piper-report.json');
  const jobs = items.map((it) => ({
    text: it.text,
    spoken: it.spoken,
    wav: path.join(TMP_DIR, `${VOICE_TAG}-${it.hash}.wav`)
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
    console.error(`[piper] Batch runner failed: ${err.message}`);
    if (err.stderr) console.error(err.stderr.trim().slice(-600));
  }

  let ok = 0;
  const remaining = [];
  for (const item of items) {
    const cacheKey = `${VOICE_TAG}-${item.hash}`;
    const wavPath = path.join(TMP_DIR, `${cacheKey}.wav`);
    const mp3Path = path.join(CACHE_DIR, `${cacheKey}.mp3`);
    if (fs.existsSync(wavPath) && fs.statSync(wavPath).size > 120) {
      try {
        await wavToMp3(wavPath, mp3Path);
        writeCacheEntry(cacheKey, mp3Path, PIPER_VOICE);
        ok++;
      } catch (err) {
        console.error(`[piper] ffmpeg failed for "${item.text}": ${err.message}`);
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

async function main() {
  if (!(await hasCmd('ffmpeg'))) {
    throw new Error('ffmpeg is required to transcode synthesized audio to MP3.');
  }

  const { items, packs } = loadItems();
  console.log(`Found ${items.length} unique Persian audio items (voice=${PIPER_VOICE}, tag=${VOICE_TAG}).`);

  const needSynth = [];
  let cachedCount = 0;

  for (const item of items) {
    const cacheKey = `${VOICE_TAG}-${item.hash}`;
    const cached = readCacheMeta(cacheKey);
    if (cached && cached.engine === 'piper' && cached.voice === PIPER_VOICE) {
      cachedCount++;
    } else {
      needSynth.push(item);
    }
  }

  console.log(`Cache hits: ${cachedCount}, items to synthesize: ${needSynth.length}`);

  if (needSynth.length) {
    const res = await runPiper(needSynth);
    console.log(`Piper synthesized ${res.ok}/${needSynth.length} items.`);
    if (res.remaining.length) {
      throw new Error(`Piper failed on ${res.remaining.length} items (first: ${res.remaining.slice(0, 5).map((i) => i.text).join(', ')})`);
    }
  }

  // Clean stale files out of www/audio/ before materializing the current voice version
  const validFiles = new Set(items.map((it) => it.file));
  for (const name of fs.readdirSync(OUT_DIR)) {
    if (name.endsWith('.mp3') && !validFiles.has(name)) {
      fs.unlinkSync(path.join(OUT_DIR, name));
    }
  }

  const manifestItems = {};
  for (const item of items) {
    const cacheKey = `${VOICE_TAG}-${item.hash}`;
    const src = path.join(CACHE_DIR, `${cacheKey}.mp3`);
    if (!fs.existsSync(src) || fs.statSync(src).size < 120) {
      throw new Error(`Missing synthesized audio for "${item.text}" (${item.file})`);
    }
    fs.copyFileSync(src, path.join(OUT_DIR, item.file));
    manifestItems[item.text] = { file: item.file, engine: 'piper', voice: PIPER_VOICE };
  }

  const count = Object.keys(manifestItems).length;
  const manifest = {
    version: 2,
    audioVersion: VOICE_TAG,
    generatedAt: new Date().toISOString(),
    total: items.length,
    bundled: count,
    providers: { piper: count },
    models: { piper: PIPER_VOICE },
    packs,
    items: manifestItems
  };

  fs.writeFileSync(path.join(OUT_DIR, 'manifest.json'), JSON.stringify(manifest, null, 2));
  console.log(`Bundled ${count}/${items.length} Piper Persian audio files (${PIPER_VOICE}).`);

  if (count < items.length) {
    throw new Error(`Incomplete audio pack: ${items.length - count} missing.`);
  }
}

main().catch((err) => {
  console.error(`[build-audio] ${err.message}`);
  process.exit(1);
});
