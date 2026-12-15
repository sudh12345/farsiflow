import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import WebSocket from 'ws';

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

// Extract all Persian items (letters, words, and sentences) from U(...) blocks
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

const TRUSTED_TOKEN = '6A5AA1D4EAFF4E9FB37E23D68491D6F4';
const CHROMIUM_VERSION = '130.0.2849.68';

function generateSecMsGec() {
  const winEpoch = 11644473600n;
  const nowSec = BigInt(Math.floor(Date.now() / 1000));
  let ticks = nowSec + winEpoch;
  ticks = ticks - (ticks % 300n);
  ticks = ticks * 10000000n;
  return crypto.createHash('sha256').update(`${ticks}${TRUSTED_TOKEN}`).digest('hex').toUpperCase();
}

function synthEdge(text) {
  return new Promise((resolve, reject) => {
    const spoken = LETTER_NAMES[text] || text.replace(/\//g, ' ، ');
    const reqId = crypto.randomBytes(16).toString('hex');
    const secMsGec = generateSecMsGec();
    const wsUrl = `wss://speech.platform.bing.com/consumer/speech/synthesize/readaloud/edge/v1?TrustedClientToken=${TRUSTED_TOKEN}&Sec-MS-GEC=${secMsGec}&Sec-MS-GEC-Version=1-${CHROMIUM_VERSION}&ConnectionId=${reqId}`;

    const ws = new WebSocket(wsUrl, {
      headers: {
        'Pragma': 'no-cache',
        'Cache-Control': 'no-cache',
        'Origin': 'chrome-extension://jdiccldimpdaibmpdkjnbmckianbfold',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36 Edg/130.0.0.0'
      }
    });

    const chunks = [];
    let settled = false;
    const finish = (err, buf) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try { ws.close(); } catch {}
      err ? reject(err) : resolve(buf);
    };

    const timer = setTimeout(() => finish(new Error('timeout')), 12000);

    ws.on('open', () => {
      const ts = new Date().toString();
      ws.send(`X-Timestamp:${ts}\r\nContent-Type:application/json; charset=utf-8\r\nPath:speech.config\r\n\r\n{"context":{"synthesis":{"audio":{"metadataoptions":{"sentenceBoundaryEnabled":"false","wordBoundaryEnabled":"false"},"outputFormat":"audio-24khz-48kbitrate-mono-mp3"}}}}`);
      const esc = spoken.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      const ssml = `<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='fa-IR'><voice name='fa-IR-DilaraNeural'><prosody rate='-10%'>${esc}</prosody></voice></speak>`;
      ws.send(`X-RequestId:${reqId}\r\nContent-Type:application/ssml+xml\r\nX-Timestamp:${ts}Z\r\nPath:ssml\r\n\r\n${ssml}`);
    });

    ws.on('message', (data, isBinary) => {
      if (!isBinary) {
        if (data.toString().includes('Path:turn.end')) {
          chunks.length ? finish(null, Buffer.concat(chunks)) : finish(new Error('empty audio'));
        }
      } else if (data.length > 2) {
        const hLen = data.readUInt16BE(0);
        if (data.length > 2 + hLen) chunks.push(data.subarray(2 + hLen));
      }
    });

    ws.on('unexpected-response', (_, res) => finish(new Error(`HTTP ${res.statusCode}`)));
    ws.on('error', (err) => finish(err));
    ws.on('close', () => finish(new Error('closed early')));
  });
}

async function synthGoogle(text) {
  const spoken = LETTER_NAMES[text] || text.replace(/\//g, ' ، ');
  const url = `https://translate.googleapis.com/translate_tts?ie=UTF-8&client=gtx&tl=fa&q=${encodeURIComponent(spoken)}`;
  const res = await fetch(url, {
    headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' }
  });
  if (!res.ok) throw new Error(`Google HTTP ${res.status}`);
  const arr = await res.arrayBuffer();
  if (arr.byteLength < 200) throw new Error('empty fallback mp3');
  return Buffer.from(arr);
}

async function synthReliable(text) {
  for (let attempt = 1; attempt <= 2; attempt++) {
    try { return await synthEdge(text); }
    catch { await new Promise(r => setTimeout(r, 400 * attempt)); }
  }
  for (let attempt = 1; attempt <= 2; attempt++) {
    try { return await synthGoogle(text); }
    catch (e) { if (attempt === 2) throw e; await new Promise(r => setTimeout(r, 500 * attempt)); }
  }
}

const manifest = {};
let done = 0;
const CONCURRENCY = 5;

async function worker(queue) {
  while (queue.length) {
    const text = queue.shift();
    const hash = crypto.createHash('sha1').update(text).digest('hex').slice(0, 12);
    const file = `${hash}.mp3`;
    const filePath = path.join(outDir, file);
    try {
      if (!fs.existsSync(filePath)) {
        const buf = await synthReliable(text);
        fs.writeFileSync(filePath, buf);
      }
      manifest[text] = file;
    } catch (e) {
      console.warn(`Skipped: ${text} (${e.message})`);
    }
    done++;
    if (done % 50 === 0 || done === items.length) {
      console.log(`Progress: ${done}/${items.length}`);
    }
  }
}

const queue = [...items];
await Promise.all(Array.from({ length: CONCURRENCY }, () => worker(queue)));

const count = Object.keys(manifest).length;
fs.writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify(manifest));
console.log(`Bundled ${count}/${items.length} offline audio files!`);

if (count < Math.floor(items.length * 0.8)) {
  throw new Error(`Audio pack incomplete: only ${count}/${items.length} files synthesized.`);
}
