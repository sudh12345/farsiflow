import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import WebSocket from 'ws';

const html = fs.readFileSync('www/index.html', 'utf8');
const outDir = 'www/audio';
fs.mkdirSync(outDir, { recursive: true });

// Extract all Persian phrases from U(...) blocks in index.html
const texts = new Set();
const uBlocks = html.matchAll(/U\([^)]*?`([\s\S]*?)`\s*,\s*(?:`([\s\S]*?)`|'')\)/g);
for (const m of uBlocks) {
  for (const block of [m[1], m[2]]) {
    if (!block) continue;
    for (const line of block.split('\n')) {
      const fa = line.split('|')[0]?.trim();
      // Skip single letters (len <= 2) since lessons don't auto-play them
      if (fa && fa.length > 2) texts.add(fa);
    }
  }
}

const items = [...texts];
console.log(`Found ${items.length} Persian words & sentences to synthesize...`);

function synth(text) {
  return new Promise((resolve, reject) => {
    const clean = text.replace(/\//g, ' ، ');
    const reqId = crypto.randomBytes(16).toString('hex');
    const wsUrl = `wss://speech.platform.bing.com/consumer/speech/synthesize/readaloud/edge/v1?TrustedClientToken=6A5AA1D4EAFF4E9FB37E23D68491D6F4&ConnectionId=${reqId}`;
    const ws = new WebSocket(wsUrl);
    const chunks = [];
    const timer = setTimeout(() => { try { ws.close(); } catch {} reject(new Error('timeout')); }, 12000);

    ws.on('open', () => {
      const ts = new Date().toString();
      ws.send(`X-Timestamp:${ts}\r\nContent-Type:application/json; charset=utf-8\r\nPath:speech.config\r\n\r\n{"context":{"synthesis":{"audio":{"metadataoptions":{"sentenceBoundaryEnabled":"false","wordBoundaryEnabled":"false"},"outputFormat":"audio-24khz-48kbitrate-mono-mp3"}}}}`);
      const esc = clean.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      const ssml = `<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='fa-IR'><voice name='fa-IR-DilaraNeural'><prosody rate='-10%'>${esc}</prosody></voice></speak>`;
      ws.send(`X-RequestId:${reqId}\r\nContent-Type:application/ssml+xml\r\nX-Timestamp:${ts}Z\r\nPath:ssml\r\n\r\n${ssml}`);
    });

    ws.on('message', (data, isBinary) => {
      if (!isBinary) {
        if (data.toString().includes('Path:turn.end')) {
          clearTimeout(timer);
          try { ws.close(); } catch {}
          chunks.length ? resolve(Buffer.concat(chunks)) : reject(new Error('empty'));
        }
      } else if (data.length > 2) {
        const hLen = data.readUInt16BE(0);
        if (data.length > 2 + hLen) chunks.push(data.subarray(2 + hLen));
      }
    });

    ws.on('error', (err) => { clearTimeout(timer); reject(err); });
  });
}

async function synthRetry(text) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try { return await synth(text); }
    catch (e) { if (attempt === 3) throw e; await new Promise(r => setTimeout(r, 600 * attempt)); }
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
        const buf = await synthRetry(text);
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
fs.writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify(manifest));
console.log(`Bundled ${Object.keys(manifest).length} offline audio files!`);
