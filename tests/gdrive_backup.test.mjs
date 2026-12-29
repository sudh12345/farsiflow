import assert from 'node:assert/strict';
import test from 'node:test';

import {
  CLIENT_ID,
  SCOPES,
  BACKUP_FILE_NAME,
  AUTO_BACKUP_KEY,
  BACKUP_STORAGE_KEYS,
  isConfiguredClientId,
  initGDriveBackup,
  connectGoogleDrive,
  backupToDrive,
  restoreFromDrive,
  disconnectGoogleDrive,
  setAutoBackupEnabled,
  getAutoBackupEnabled,
  getGDriveState,
  buildCloudBackupPayload,
  _configureGDriveForTest
} from '../www/js/services/gdrive-backup.js';
import { STORAGE_KEY, defaultState } from '../www/js/services/storage.js';

function makeMockStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(String(k), String(v)); },
    removeItem(k) { map.delete(k); },
    _map: map
  };
}

function makeMockWindow() {
  const listeners = new Map();
  return {
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      listeners.get(type)?.delete(fn);
    },
    dispatchEvent(ev) {
      for (const fn of listeners.get(ev.type) || []) fn(ev);
    }
  };
}

function makeSampleState(xp = 120) {
  return {
    ...defaultState(),
    xp,
    streak: 5,
    lastStudyDay: '2026-12-29',
    onboarded: true,
    done: { 'u0l0': 1 },
    learned: { 'u0w0': 1 },
    set: {
      tr: true,
      cognates: true,
      snd: false,
      haptic: true,
      autoPlay: true,
      theme: 'dark',
      speed: 0.85,
      geminiKey: 'SHOULD_BE_SCRUBBED'
    }
  };
}

test('CLIENT_ID is configured public Web Client ID (never GOCSPX secret) and requests only 2 scopes', () => {
  assert.equal(CLIENT_ID, '652061621748-b23o9r7hphm0a46t7il4uljv7jggk70a.apps.googleusercontent.com');
  assert.equal(CLIENT_ID.startsWith('GOCSPX-'), false);
  assert.equal(isConfiguredClientId(CLIENT_ID), true);
  assert.equal(isConfiguredClientId('YOUR_CLIENT_ID_HERE.apps.googleusercontent.com'), false);
  assert.equal(isConfiguredClientId('GOCSPX-fake-secret-value'), false);
  assert.equal(SCOPES, 'https://www.googleapis.com/auth/drive.appdata https://www.googleapis.com/auth/userinfo.profile');
  assert.equal(SCOPES.includes('userinfo.email'), false);
  assert.deepEqual(BACKUP_STORAGE_KEYS, [STORAGE_KEY]);
});

test('connectGoogleDrive refuses placeholder CLIENT_ID gracefully', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const url = await import('node:url');
  const srcPath = path.resolve('www/js/services/gdrive-backup.js');
  const storageUrl = url.pathToFileURL(path.resolve('www/js/services/storage.js')).href;
  const src = fs.readFileSync(srcPath, 'utf8')
    .replace('./storage.js', storageUrl)
    .replace(CLIENT_ID, 'YOUR_CLIENT_ID_HERE.apps.googleusercontent.com');
  const gd = await import(`data:text/javascript;base64,${Buffer.from(src, 'utf8').toString('base64')}`);
  const ls = makeMockStorage();
  const win = makeMockWindow();
  gd._configureGDriveForTest({ resetState: true, getStorage: () => ls, getWindow: () => win });
  await assert.rejects(() => gd.connectGoogleDrive(), /OAuth 2\.0 Web Client ID/i);
  assert.equal(gd.getGDriveState().signedIn, false);
});

test('buildCloudBackupPayload wraps exportedAt/data, excludes prefs/caches, scrubs legacy keys', async () => {
  const ls = makeMockStorage({
    [STORAGE_KEY]: JSON.stringify(makeSampleState(250)),
    [AUTO_BACKUP_KEY]: 'true',
    farsiflow_sw_status_v1: '{"status":"Checked"}',
    farsiflow_audio_packs_v1: '["0"]',
    farsiflow_v2_corrupt_backup: '{bad'
  });
  _configureGDriveForTest({
    resetState: true,
    getStorage: () => ls,
    now: () => new Date('2026-12-29T12:00:00.000Z')
  });

  const payload = await buildCloudBackupPayload();
  assert.equal(payload.exportedAt, '2026-12-29T12:00:00.000Z');
  assert.equal(payload.data[STORAGE_KEY].xp, 250);
  assert.equal('geminiKey' in payload.data[STORAGE_KEY].set, false);
  assert.equal(AUTO_BACKUP_KEY in payload.data, false);
  assert.equal('farsiflow_sw_status_v1' in payload.data, false);
  assert.equal('farsiflow_audio_packs_v1' in payload.data, false);
  assert.equal('farsiflow_v2_corrupt_backup' in payload.data, false);
  assert.equal(typeof payload.integrity, 'string');
  assert.equal(payload.integrity.startsWith('sha256:'), true);
});

test('auto-backup toggle persists and signed-out backup/restore/disconnect fail safely', async () => {
  const ls = makeMockStorage({ [STORAGE_KEY]: JSON.stringify(makeSampleState(100)) });
  const win = makeMockWindow();
  let revoked = '';
  let restoreCalled = 0;

  _configureGDriveForTest({
    resetState: true,
    getStorage: () => ls,
    getWindow: () => win,
    getGoogle: () => ({
      accounts: {
        oauth2: {
          initTokenClient: () => ({ requestAccessToken() {} }),
          revoke: (tok) => { revoked = tok; }
        }
      }
    }),
    getFetch: () => async () => new Response('{}', { status: 200 })
  });

  initGDriveBackup({ onRestore: () => { restoreCalled++; } });
  assert.equal(getAutoBackupEnabled(), false);
  assert.equal(setAutoBackupEnabled(true), true);
  assert.equal(ls.getItem(AUTO_BACKUP_KEY), 'true');
  assert.equal(getAutoBackupEnabled(), true);

  await assert.rejects(() => backupToDrive(), /Connect Google Drive first/i);
  await assert.rejects(() => restoreFromDrive(), /Connect Google Drive first/i);

  const st = disconnectGoogleDrive();
  assert.equal(st.signedIn, false);
  assert.equal(st.statusText, 'Disconnected');
  assert.equal(revoked, '');
  assert.equal(restoreCalled, 0);
  assert.equal(BACKUP_FILE_NAME, 'farsiflow-backup.json');
});

test('full authenticated OAuth -> POST -> PATCH -> debounce -> isSyncing -> restore -> 401 -> disconnect flow', async () => {
  const ls = makeMockStorage({ [STORAGE_KEY]: JSON.stringify(makeSampleState(100)) });
  const win = makeMockWindow();
  const requests = [];
  let driveFiles = [];
  let storedDriveJson = '';
  let initScope = '';
  let revokedToken = '';
  let restoredStates = [];
  let return401 = false;
  let releaseUpload = null;

  _configureGDriveForTest({
    resetState: true,
    debounceMs: 30,
    getStorage: () => ls,
    getWindow: () => win,
    getGoogle: () => ({
      accounts: {
        oauth2: {
          initTokenClient: (cfg) => {
            initScope = cfg.scope;
            return {
              callback: null,
              error_callback: null,
              requestAccessToken() {
                this.callback({ access_token: 'tok-test-123' });
              }
            };
          },
          revoke: (tok) => { revokedToken = tok; }
        }
      }
    }),
    getFetch: () => async (reqUrl, opts = {}) => {
      const u = String(reqUrl);
      const method = opts.method || 'GET';
      requests.push({ url: u, method, body: opts.body, auth: opts.headers?.Authorization });
      if (return401) return new Response('Unauthorized', { status: 401 });
      if (u.includes('/oauth2/v3/userinfo')) {
        return new Response(JSON.stringify({
          name: 'Sara Test',
          picture: 'https://lh3.googleusercontent.com/avatar.png'
        }), { status: 200 });
      }
      if (u.includes('alt=media')) {
        return new Response(storedDriveJson, { status: 200 });
      }
      if (u.includes('/upload/drive/v3/files')) {
        if (releaseUpload) {
          await new Promise((r) => { releaseUpload = r; });
        }
        const parts = String(opts.body).split('\r\n\r\n');
        storedDriveJson = parts[2].split('\r\n--')[0];
        driveFiles = [{ id: 'file-1', name: 'farsiflow-backup.json', modifiedTime: '2026-12-29T12:00:00Z' }];
        return new Response(JSON.stringify(driveFiles[0]), { status: 200 });
      }
      if (u.includes('/drive/v3/files')) {
        return new Response(JSON.stringify({ files: driveFiles }), { status: 200 });
      }
      return new Response('Not found', { status: 404 });
    }
  });

  initGDriveBackup({
    onRestore: (st) => {
      restoredStates.push(st);
    }
  });

  // 1. Connect requests ONLY drive.appdata and userinfo.profile (NO email) and fetches name/picture
  const connected = await connectGoogleDrive();
  assert.equal(connected.signedIn, true);
  assert.equal(connected.profile.name, 'Sara Test');
  assert.equal('email' in connected.profile, false);
  assert.equal(connected.statusText, 'Connected — no backup found yet');
  assert.equal(initScope, 'https://www.googleapis.com/auth/drive.appdata https://www.googleapis.com/auth/userinfo.profile');

  // 2. First backup uses POST multipart with parents: ['appDataFolder']
  const first = await backupToDrive();
  assert.equal(first.ok, true);
  const postReq = requests.find((r) => r.method === 'POST');
  assert.ok(postReq, 'expected POST create request');
  assert.equal(postReq.body.includes('"parents":["appDataFolder"]'), true);

  // 3. Second backup uses PATCH overwrite without parents
  ls.setItem(STORAGE_KEY, JSON.stringify(makeSampleState(300)));
  const second = await backupToDrive();
  assert.equal(second.ok, true);
  const patchReq = requests.find((r) => r.method === 'PATCH');
  assert.ok(patchReq, 'expected PATCH overwrite request');
  assert.equal(patchReq.url.includes('/file-1'), true);
  assert.equal(patchReq.body.includes('"parents"'), false);

  // 4. Restore downloads via ?alt=media, validates, writes silently WITHOUT triggering auto-backup
  setAutoBackupEnabled(true);
  ls.setItem(STORAGE_KEY, JSON.stringify(makeSampleState(999)));
  const uploadsBeforeRestore = requests.filter((r) => r.url.includes('/upload/')).length;
  const restored = await restoreFromDrive();
  assert.equal(restored.ok, true);
  assert.equal(restored.state.xp, 300);
  assert.equal(JSON.parse(ls.getItem(STORAGE_KEY)).xp, 300);
  assert.equal(restoredStates.length, 1);
  await new Promise((r) => setTimeout(r, 60));
  assert.equal(requests.filter((r) => r.url.includes('/upload/')).length, uploadsBeforeRestore);

  // 5. Malformed Drive JSON refuses to overwrite valid local state
  const backupBeforeBad = storedDriveJson;
  storedDriveJson = JSON.stringify({ exportedAt: '2026-12-29T00:00:00Z', data: { [STORAGE_KEY]: { xp: 1 } }, integrity: 'sha256:deadbeef' });
  await assert.rejects(() => restoreFromDrive(), /integrity check failed/i);
  assert.equal(JSON.parse(ls.getItem(STORAGE_KEY)).xp, 300);
  storedDriveJson = backupBeforeBad;

  // 6. Debounced auto-backup batches rapid setItem + custom event + storage event into ONE upload
  const uploadsBeforeDebounce = requests.filter((r) => r.url.includes('/upload/')).length;
  ls.setItem(STORAGE_KEY, JSON.stringify(makeSampleState(400)));
  ls.setItem(STORAGE_KEY, JSON.stringify(makeSampleState(450)));
  win.dispatchEvent({ type: 'farsiflow:data-changed', detail: { key: STORAGE_KEY } });
  win.dispatchEvent({ type: 'storage', key: STORAGE_KEY });
  ls.setItem(AUTO_BACKUP_KEY, 'true'); // ignored key
  assert.equal(getGDriveState().statusText, 'Changes detected, syncing soon...');
  await new Promise((r) => setTimeout(r, 80));
  assert.equal(requests.filter((r) => r.url.includes('/upload/')).length, uploadsBeforeDebounce + 1);
  assert.equal(JSON.parse(storedDriveJson).data[STORAGE_KEY].xp, 450);

  // 7. isSyncing prevents concurrent upload
  releaseUpload = true;
  const p1 = backupToDrive({ auto: true });
  const skipped = await backupToDrive({ auto: true });
  assert.equal(skipped.skipped, true);
  await new Promise((r) => setTimeout(r, 5));
  releaseUpload();
  releaseUpload = null;
  await p1;

  // 8. HTTP 401 clears token and switches back to signed-out UI
  return401 = true;
  await assert.rejects(() => backupToDrive(), /Session expired/i);
  assert.equal(getGDriveState().signedIn, false);
  assert.equal(getGDriveState().profile, null);
  return401 = false;

  // 9. Reconnect + disconnect cancels pending timer and revokes token
  await connectGoogleDrive();
  ls.setItem(STORAGE_KEY, JSON.stringify(makeSampleState(500)));
  assert.equal(getGDriveState().hasPendingBackup, true);
  disconnectGoogleDrive();
  assert.equal(getGDriveState().signedIn, false);
  assert.equal(getGDriveState().hasPendingBackup, false);
  assert.equal(revokedToken, 'tok-test-123');
});
