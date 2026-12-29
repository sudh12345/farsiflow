import test from 'node:test';
import assert from 'node:assert/strict';

const origFetch = globalThis.fetch;

test('dictionary search prioritizes exact > prefix > partial and supports AbortSignal', async () => {
  globalThis.fetch = async (url) => {
    if (String(url).includes('dict/manifest.json')) {
      return {
        ok: true,
        json: async () => ({
          version: 1,
          source: 'Wiktionary via kaikki.org',
          license: 'CC BY-SA 4.0',
          faBuckets: [{ file: 'fa-0.json', chars: 'اب' }],
          enLetters: ['w']
        })
      };
    }
    if (String(url).includes('fa-0.json')) {
      return {
        ok: true,
        json: async () => [
          ['آبیاری', 'aabyari', 'n.', ['irrigation']],
          ['آب', 'aab', 'n.', ['water']],
          ['بی‌آب', 'bi-aab', 'adj.', ['waterless']]
        ]
      };
    }
    if (String(url).includes('en-w.json')) {
      return {
        ok: true,
        json: async () => ({
          water: [['آب', 'aab', 'n.', 'water']],
          watermelon: [['هندوانه', 'hendevane', 'n.', 'watermelon']],
          seawater: [['آب دریا', 'aab-e darya', 'n.', 'seawater']]
        })
      };
    }
    return { ok: false, json: async () => ({}) };
  };

  try {
    const dict = await import('../www/js/services/dictionary.js?test=1');
    const faRes = await dict.searchDictionary('اب');
    assert.deepEqual(faRes.results.map((r) => r.word), ['آب', 'آبیاری', 'بی‌آب']);

    const enRes = await dict.searchDictionary('water');
    assert.deepEqual(enRes.results.map((r) => r.word), ['آب', 'هندوانه', 'آب دریا']);

    const ac = new AbortController();
    ac.abort();
    await assert.rejects(() => dict.searchDictionary('آب', 40, { signal: ac.signal }));
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('audio manifest retries after transient failure instead of caching empty result forever', async () => {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k)
  };
  let calls = 0;
  globalThis.fetch = async (url) => {
    if (String(url).includes('audio/manifest.json')) {
      calls++;
      if (calls === 1) throw new Error('offline');
      return {
        ok: true,
        clone() { return this; },
        json: async () => ({
          version: 2,
          audioVersion: 'test-voice',
          packs: { '0': ['test-1.mp3'] },
          items: { 'سلام': { file: 'test-1.mp3', engine: 'piper', voice: 'test-voice' } }
        })
      };
    }
    return { ok: false };
  };

  try {
    const audio = await import('../www/js/services/audio.js?test=1');
    const first = await audio.loadAudioManifest();
    assert.equal(Object.keys(first.items).length, 0);
    const second = await audio.loadAudioManifest();
    assert.equal(Object.keys(second.items).length, 1);
    assert.equal(calls, 2);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('downloadAudioPack handles partial failures without marking pack complete and recovers cleanly', async () => {
  const store = new Map();
  const cacheMap = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k)
  };
  globalThis.caches = {
    open: async () => ({
      match: async (u) => cacheMap.get(u) || null,
      put: async (u, r) => cacheMap.set(u, r),
      keys: async () => [...cacheMap.keys()].map((u) => ({ url: `https://example.com/${u}` })),
      delete: async (u) => cacheMap.delete(u)
    })
  };
  let failSecond = true;
  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.includes('audio/manifest.json')) {
      return {
        ok: true,
        clone() { return this; },
        json: async () => ({
          version: 2,
          audioVersion: 'v-rec',
          packs: { '0': ['a.mp3', 'b.mp3'] },
          items: { 'الف': { file: 'a.mp3' }, 'ب': { file: 'b.mp3' } }
        })
      };
    }
    if (u === 'audio/b.mp3' && failSecond) {
      return { ok: false, headers: { get: () => 'text/plain' } };
    }
    return { ok: true, headers: { get: () => 'audio/mpeg' } };
  };

  try {
    const audio = await import('../www/js/services/audio.js?test=2');
    const r1 = await audio.downloadAudioPack('0');
    assert.equal(r1.downloaded, 1);
    assert.equal(r1.failed, 1);
    assert.equal(audio.isPackDownloaded('0'), false);
    assert.equal(await audio.getPackCachedCount('0'), 1);

    // Retry once online: should fetch only missing b.mp3 and mark pack complete
    failSecond = false;
    const r2 = await audio.downloadAudioPack('0');
    assert.equal(r2.downloaded, 2);
    assert.equal(r2.failed, 0);
    assert.equal(audio.isPackDownloaded('0'), true);
    assert.equal(await audio.getPackCachedCount('0'), 2);
  } finally {
    globalThis.fetch = origFetch;
  }
});
