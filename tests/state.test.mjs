import test from 'node:test';
import assert from 'node:assert/strict';

const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
  clear: () => store.clear()
};

const mod = await import('../www/js/state.js');
const {
  resetState, reviewItem, masteryLevel, dueItemIds,
  recordActivity, currentStreak, todayCount, buildBackupPayload,
  applyBackupData, loadState
} = mod;

test('SM-2 scheduler advances interval on Good/Easy and resets on Again', () => {
  resetState();
  const c1 = reviewItem('u3w0', 3);
  assert.equal(c1.reps, 1);
  assert.equal(c1.interval, 1);
  assert.equal(masteryLevel('u3w0'), 'learning');

  const c2 = reviewItem('u3w0', 5);
  assert.equal(c2.reps, 2);
  assert.equal(c2.interval, 4);
  assert.equal(masteryLevel('u3w0'), 'familiar');

  const c3 = reviewItem('u3w0', 5);
  assert.equal(c3.reps, 3);
  assert.equal(c3.interval, 12);
  assert.equal(masteryLevel('u3w0'), 'familiar');

  const c4 = reviewItem('u3w0', 5);
  assert.equal(c4.reps, 4);
  assert.ok(c4.interval >= 14, `expected >=14, got ${c4.interval}`);
  assert.equal(masteryLevel('u3w0'), 'mastered');

  const fail = reviewItem('u3w0', 1);
  assert.equal(fail.reps, 0);
  assert.equal(fail.interval, 0.25);
  assert.equal(mod.state.weak.u3w0, 1);
  assert.equal(masteryLevel('u3w0'), 'learning');
});

test('dueItemIds identifies overdue and unscheduled learned items', () => {
  resetState();
  mod.state.learned.a = 1;
  mod.state.srs.b = { interval: 5, reps: 2, ease: 2.5, due: Date.now() - 10_000 };
  mod.state.srs.c = { interval: 5, reps: 2, ease: 2.5, due: Date.now() + 86_400_000 };
  const due = dueItemIds(['a', 'b', 'c', 'd']);
  assert.deepEqual(due, ['a', 'b']);
});

test('recordActivity tracks daily count, XP, and streak', () => {
  resetState();
  recordActivity(5, 15);
  assert.equal(todayCount(), 5);
  assert.equal(mod.state.xp, 15);
  assert.equal(currentStreak(), 1);
  recordActivity(3, 5);
  assert.equal(todayCount(), 8);
  assert.equal(mod.state.xp, 20);
  assert.equal(currentStreak(), 1);
});

test('backup export/import preserves progress and strips legacy Gemini keys', () => {
  resetState();
  mod.state.xp = 42;
  mod.state.done.u0l0 = 2;
  mod.state.stars.u3w0 = 1;
  mod.state.set.haptic = false;
  const payload = buildBackupPayload();
  payload.progress.set.geminiKey = 'SECRET_SHOULD_DROP';
  payload.progress.set.geminiEnabled = true;

  assert.equal('geminiKey' in buildBackupPayload().progress.set, false);

  resetState();
  assert.equal(mod.state.xp, 0);
  applyBackupData(payload);
  assert.equal(mod.state.xp, 42);
  assert.equal(mod.state.done.u0l0, 2);
  assert.equal(mod.state.stars.u3w0, 1);
  assert.equal(mod.state.set.haptic, false);
  assert.equal(mod.state.onboarded, true);
  assert.equal('geminiKey' in mod.state.set, false);
  assert.equal('geminiEnabled' in mod.state.set, false);
});

test('applyBackupData rejects invalid payloads safely', () => {
  assert.throws(() => applyBackupData(null));
  assert.throws(() => applyBackupData({ app: 'OtherApp', progress: {} }));
  assert.throws(() => applyBackupData({ app: 'FarsiFlow', progress: 'bad' }));
});

test('loadState scrubs legacy Gemini keys stored in farsiflow_v2', () => {
  store.set('farsiflow_v2', JSON.stringify({
    version: 2,
    xp: 10,
    done: { u0l0: 1 },
    learned: {},
    set: { tr: true, geminiKey: 'AIzaFAKE', geminiEnabled: true, geminiModel: 'old', geminiVoice: 'Kore' }
  }));
  const loaded = loadState();
  assert.equal(loaded.xp, 10);
  assert.equal(loaded.onboarded, true);
  assert.equal('geminiKey' in loaded.set, false);
  assert.equal('geminiEnabled' in loaded.set, false);
  const persisted = JSON.parse(store.get('farsiflow_v2'));
  assert.equal('geminiKey' in persisted.set, false);
});

test('exportBackup on native Capacitor writes UTF-8 JSON and only reports ok after Share succeeds', async () => {
  resetState();
  mod.state.xp = 77;
  let written = null;
  let shared = null;
  globalThis.Capacitor = {
    isNativePlatform: () => true,
    Plugins: {
      Filesystem: {
        writeFile: async (opts) => {
          written = opts;
          return { uri: `file:///data/user/0/com.farsiflow.app/cache/${opts.path}` };
        }
      },
      Share: {
        share: async (opts) => {
          shared = opts;
          return { activityType: 'com.google.android.apps.docs' };
        }
      }
    }
  };
  try {
    const res = await mod.exportBackup();
    assert.equal(res.ok, true);
    assert.equal(res.canceled, false);
    assert.equal(res.mode, 'share');
    assert.equal(written.directory, 'CACHE');
    assert.equal(written.encoding, 'utf8');
    const parsed = JSON.parse(written.data);
    assert.equal(parsed.app, 'FarsiFlow');
    assert.equal(parsed.progress.xp, 77);
    assert.deepEqual(shared.files, [`file:///data/user/0/com.farsiflow.app/cache/${written.path}`]);

    // Canceled share must NOT report ok: true
    globalThis.Capacitor.Plugins.Share.share = async () => {
      throw new Error('Share canceled');
    };
    const canceledRes = await mod.exportBackup();
    assert.equal(canceledRes.ok, false);
    assert.equal(canceledRes.canceled, true);

    // Filesystem write failure must reject
    globalThis.Capacitor.Plugins.Filesystem.writeFile = async () => {
      throw new Error('Disk full');
    };
    await assert.rejects(() => mod.exportBackup(), /Disk full/);
  } finally {
    delete globalThis.Capacitor;
  }
});

test('importBackup handles both file.text() and FileReader fallback', async () => {
  resetState();
  const payload = buildBackupPayload();
  payload.progress.xp = 91;
  const json = JSON.stringify(payload);
  await mod.importBackup({ text: async () => json });
  assert.equal(mod.state.xp, 91);

  resetState();
  globalThis.FileReader = class {
    readAsText() {
      this.result = json;
      this.onload();
    }
  };
  try {
    await mod.importBackup({});
    assert.equal(mod.state.xp, 91);
  } finally {
    delete globalThis.FileReader;
  }
});
