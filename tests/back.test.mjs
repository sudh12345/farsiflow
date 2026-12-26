import test from 'node:test';
import assert from 'node:assert/strict';

const { routeBackAction } = await import('../www/js/back.js');

const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k)
};

// Mock Cache API for stale-clip pruning verification
const cachedUrls = new Set([
  'https://example.com/audio/old-voice-111111111111.mp3',
  'https://example.com/audio/ganji_adabi-medium-222222222222.mp3',
  'https://example.com/audio/removed-333333333333.mp3'
]);
globalThis.caches = {
  open: async () => ({
    keys: async () => [...cachedUrls].map((url) => ({ url })),
    delete: async (req) => cachedUrls.delete(req.url)
  })
};

const { pruneStaleAudioCache } = await import('../www/js/audio.js');

test('back button closes open sheet first', () => {
  const calls = [];
  const handled = routeBackAction({
    sheetOpen: true,
    lessonOpen: true,
    activeTab: 'settings',
    closeSheet: () => calls.push('closeSheet'),
    requestQuitLesson: () => calls.push('quitLesson'),
    goLearn: () => calls.push('goLearn')
  });
  assert.equal(handled, true);
  assert.deepEqual(calls, ['closeSheet']);
});

test('back button asks before leaving an active lesson', () => {
  const calls = [];
  const handled = routeBackAction({
    sheetOpen: false,
    lessonOpen: true,
    activeTab: 'learn',
    requestQuitLesson: () => calls.push('quitLesson')
  });
  assert.equal(handled, true);
  assert.deepEqual(calls, ['quitLesson']);
});

test('back button closes Studio flashcard deck before switching tabs', () => {
  const calls = [];
  const handled = routeBackAction({
    sheetOpen: false,
    lessonOpen: false,
    deckOpen: true,
    activeTab: 'studio',
    closeDeck: () => calls.push('closeDeck'),
    goLearn: () => calls.push('goLearn')
  });
  assert.equal(handled, true);
  assert.deepEqual(calls, ['closeDeck']);
});

test('back button navigates back to Journey from other tabs', () => {
  const calls = [];
  const handled = routeBackAction({
    sheetOpen: false,
    lessonOpen: false,
    activeTab: 'lexicon',
    goLearn: () => calls.push('goLearn')
  });
  assert.equal(handled, true);
  assert.deepEqual(calls, ['goLearn']);
});

test('back button returns false on root Journey screen so Android can exit', () => {
  const handled = routeBackAction({
    sheetOpen: false,
    lessonOpen: false,
    deckOpen: false,
    activeTab: 'learn'
  });
  assert.equal(handled, false);
});

test('pruneStaleAudioCache deletes old-voice MP3s and resets pack list on voice change', async () => {
  store.set('farsiflow_audio_version_v1', 'amir-medium');
  store.set('farsiflow_audio_packs_v1', JSON.stringify(['script', '0']));

  const removed = await pruneStaleAudioCache({
    audioVersion: 'ganji_adabi-medium',
    items: {
      'سلام': { file: 'ganji_adabi-medium-222222222222.mp3' }
    }
  });

  assert.equal(removed, 2);
  assert.deepEqual([...cachedUrls], ['https://example.com/audio/ganji_adabi-medium-222222222222.mp3']);
  assert.equal(store.get('farsiflow_audio_version_v1'), 'ganji_adabi-medium');
  assert.deepEqual(JSON.parse(store.get('farsiflow_audio_packs_v1')), []);
});
