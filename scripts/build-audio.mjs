import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { execFile } from 'child_process';
import { promisify } from 'util';

const execFileAsync = promisify(execFile);
const html = fs.readFileSync('www/index.html', 'utf8');
const outDir = 'www/audio';
fs.mkdirSync(outDir, { recursive: true });

const LETTER_NAMES = {
  'ا': 'الف', 'ب': 'بِ', 'پ': 'پِ', 'ت': 'تِ', 'ث': 'ثِ',
  'ج': 'جیم', 'چ': 'چِ', 'ح': 'حِ', 'خ': 'خِ', 'د': 'دال',
  'ذ': 'ذال', 'ر': 'رِ', 'ز': 'زِ', 'ژ': 'ژِ', 'س': 'سین',
  'ش': 'شین', 'ص': 'صاد', 'ض': 'ضاد', 'ط': 'طا', 'ظ': 'ظا',
  'ع': 'عین', 'غ': 'غین', 'ف': 'فِ', 'ق': 'قاف', 'ک': 'کاف',
  'گ': 'گاف', 'ل': 'لام', 'م': 'میم', 'ن': 'نون', 'و': 'واو',
  'ه': 'هِ', 'ی': 'یِ', 'آ': 'آ'
};

const texts = new Set();
const uBlocks = html.matchAll(/U\([^)]*?`([\s\S]*?)`\s*,\s*(?:`([\s\S]*?)`|'')\)/g);
for (const m of uBlocks) {
  for (const block of [m[1], m[2]]) {
    if (!block) continue;
    for (const line of block.split('\n')) {
      const fa = line.split('|')[0]?.trim();
      if (fa) texts.add(fa);
    }
  }
}

const items = [...texts];
console.log(`Found ${items.length} Persian items to synthesize...`);

let googleBlocked = false;

async function synthGoogle(spoken) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);
  try {
    const url = `https://translate.googleapis.com/translate_tts?ie=UTF-8&client=gtx&tl=fa&q=${encodeURIComponent(spoken)}`;
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' }
    });
    if (res.status === 429 || res.status === 403) {
      googleBlocked = true;
      throw new Error(`HTTP ${res.status}`);
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const arr = await res.arrayBuffer();
    if (arr.byteLength < 200) throw new Error('empty');
    return Buffer.from(arr);
  } finally {
    clearTimeout(timer);
  }
}

async function synthEspeak(spoken, mp3Path) {
  const wavPath = `${mp3Path}.wav`;
  try {
    await execFileAsync('espeak-ng', ['-v', 'fa', '-s', '140', '-w', wavPath, spoken]);
    await execFileAsync('ffmpeg', [
      '-y', '-loglevel', 'error', '-i', wavPath,
      '-ar', '22050', '-ac', '1', '-b:a', '32k', mp3Path
    ]);
  } finally {
    try { fs.unlinkSync(wavPath); } catch {}
  }
}

const manifest = {};
let done = 0;
let cloudCount = 0;
let localCount = 0;
const CONCURRENCY = 6;

async function worker(queue) {
  while (queue.length) {
    const text = queue.shift();
    const spoken = LETTER_NAMES[text] || text.replace(/\//g, ' ، ');
    const hash = crypto.createHash('sha1').update(text).digest('hex').slice(0, 12);
    const file = `${hash}.mp3`;
    const filePath = path.join(outDir, file);

    try {
      if (!fs.existsSync(filePath)) {
        let saved = false;
        if (!googleBlocked) {
          try {
            const buf = await synthGoogle(spoken);
            fs.writeFileSync(filePath, buf);
            saved = true;
            cloudCount++;
          } catch {}
        }
        if (!saved) {
          await synthEspeak(spoken, filePath);
          localCount++;
        }
      }
      if (fs.existsSync(filePath) && fs.statSync(filePath).size > 100) {
        manifest[text] = file;
      }
    } catch (e) {
      console.warn(`Failed: ${text} (${e.message})`);
    }

    done++;
    if (done % 100 === 0 || done === items.length) {
      console.log(`Progress: ${done}/${items.length}`);
    }
  }
}

const queue = [...items];
await Promise.all(Array.from({ length: CONCURRENCY }, () => worker(queue)));

const count = Object.keys(manifest).length;
fs.writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify(manifest));
console.log(`Bundled ${count}/${items.length} offline audio files (${cloudCount} neural/web, ${localCount} local Persian TTS)!`);

if (count < items.length) {
  throw new Error(`Audio pack incomplete: ${count}/${items.length}`);
}
