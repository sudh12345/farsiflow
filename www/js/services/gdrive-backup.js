/**
 * Client-side Google Drive Cloud Backup & Sync using Google Identity Services (GIS)
 * and the Google Drive REST API v3 (`appDataFolder`).
 *
 * Purely browser-side — no backend server and NO OAuth Client Secret.
 */

import {
  STORAGE_KEY,
  SCHEMA_VERSION,
  MAX_BACKUP_BYTES,
  isPlainObject,
  scrubLegacyKeys,
  normalizeState,
  computeIntegrityHash,
  verifyAndValidateBackupPayload
} from './storage.js';

/**
 * Replace this placeholder with your public Google OAuth 2.0 Web Client ID
 * from Google Cloud Console -> APIs & Services -> Credentials.
 *
 * Expected format: "123456789012-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx.apps.googleusercontent.com"
 * NEVER paste an OAuth Client Secret (values starting with "GOCSPX-") here.
 *
 * Add these Authorized JavaScript origins on your OAuth 2.0 Web Client:
 *   - https://sudh12345.github.io
 *   - http://localhost:4173   (optional, for local testing)
 */
export const CLIENT_ID = '652061621748-b23o9r7hphm0a46t7il4uljv7jggk70a.apps.googleusercontent.com';

export const SCOPES = [
  'https://www.googleapis.com/auth/drive.appdata',
  'https://www.googleapis.com/auth/userinfo.profile'
].join(' ');

export const BACKUP_FILE_NAME = 'farsiflow-backup.json';
export const AUTO_BACKUP_KEY = 'farsiflow_auto_backup';
export const DEBOUNCE_MS = 5000;
export const DATA_CHANGED_EVENT = 'farsiflow:data-changed';

/**
 * Relevant user-progress storage keys included in cloud backups.
 * Script Lab progress, completed lessons, XP, streaks, activity history,
 * bookmarks, weak items, SM-2 SRS cards, reviewHistory, and preferences all
 * live inside `farsiflow_v2`. Device-specific caches (`farsiflow_audio_*`,
 * `farsiflow_sw_status_v1`, `farsiflow_v2_corrupt_backup`) and
 * `farsiflow_auto_backup` are intentionally excluded.
 */
export const BACKUP_STORAGE_KEYS = [STORAGE_KEY];

const USERINFO_URL = 'https://www.googleapis.com/oauth2/v3/userinfo';
const DRIVE_FILES_URL = 'https://www.googleapis.com/drive/v3/files';
const DRIVE_UPLOAD_URL = 'https://www.googleapis.com/upload/drive/v3/files';

const PLACEHOLDER_CLIENT_ID = 'YOUR_CLIENT_ID_HERE.apps.googleusercontent.com';

let tokenClient = null;
let accessToken = '';
let userProfile = null; // { name, picture }
let backupFileId = '';
let statusText = 'Not connected';
let statusKind = 'idle'; // idle | ok | pending | syncing | warn | error
let isSyncing = false;
let dirtyWhileSyncing = false;
let suppressAutoBackup = false;
let debounceTimer = null;
let observerInstalled = false;
let originalSetItem = null;
let storageTarget = null;
let onChangeListener = null;
let onRestoreListener = null;
let onStatusChangeListener = null;

// Injectable runtime hooks (default to browser globals; overridable in unit tests)
let env = {
  getWindow: () => (typeof window !== 'undefined' ? window : globalThis),
  getStorage: () => {
    try {
      return typeof localStorage !== 'undefined' ? localStorage : null;
    } catch {
      return null;
    }
  },
  getFetch: () => globalThis.fetch?.bind(globalThis),
  getGoogle: () => (typeof window !== 'undefined' ? window.google : globalThis.google),
  debounceMs: DEBOUNCE_MS,
  now: () => new Date()
};

class AuthExpiredError extends Error {
  constructor(message = 'Session expired. Please reconnect Google Drive.') {
    super(message);
    this.name = 'AuthExpiredError';
  }
}

export function _configureGDriveForTest(overrides = {}) {
  env = { ...env, ...overrides };
  if (overrides.resetState) {
    uninstallStorageObserver();
    clearDebounceTimer();
    tokenClient = null;
    accessToken = '';
    userProfile = null;
    backupFileId = '';
    statusText = 'Not connected';
    statusKind = 'idle';
    isSyncing = false;
    dirtyWhileSyncing = false;
    suppressAutoBackup = false;
    onChangeListener = null;
    onRestoreListener = null;
    onStatusChangeListener = null;
  }
}

export function isConfiguredClientId(clientId = CLIENT_ID) {
  const id = String(clientId || '').trim();
  return (
    id.length > 0 &&
    id !== PLACEHOLDER_CLIENT_ID &&
    !id.startsWith('GOCSPX-') &&
    id.endsWith('.apps.googleusercontent.com')
  );
}

function setStatus(text, kind = 'idle') {
  statusText = text;
  statusKind = kind;
  onStatusChangeListener?.(getGDriveState());
}

function formatTime(date = env.now()) {
  try {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return date.toISOString();
  }
}

function clearDebounceTimer() {
  if (debounceTimer != null) {
    clearTimeout(debounceTimer);
    debounceTimer = null;
  }
}

function rawSetItem(key, value) {
  const ls = env.getStorage();
  if (!ls) return;
  if (originalSetItem) {
    originalSetItem(key, value);
  } else {
    ls.setItem(key, value);
  }
}

function safeGetItem(key) {
  const ls = env.getStorage();
  if (!ls) return null;
  try {
    return ls.getItem(key);
  } catch {
    return null;
  }
}

export function getAutoBackupEnabled() {
  return safeGetItem(AUTO_BACKUP_KEY) === 'true';
}

export function setAutoBackupEnabled(enabled) {
  const next = Boolean(enabled);
  try {
    rawSetItem(AUTO_BACKUP_KEY, next ? 'true' : 'false');
  } catch {
    // quota or private mode
  }
  if (!next) {
    clearDebounceTimer();
    dirtyWhileSyncing = false;
    if (isSignedIn() && statusKind === 'pending') {
      setStatus('Connected', 'ok');
    }
  } else if (isSignedIn()) {
    onStatusChangeListener?.(getGDriveState());
  }
  return next;
}

export function isSignedIn() {
  return Boolean(accessToken);
}

export function getGDriveState() {
  return {
    configured: isConfiguredClientId(),
    signedIn: isSignedIn(),
    profile: userProfile ? { ...userProfile } : null,
    autoBackup: getAutoBackupEnabled(),
    statusText,
    statusKind,
    isSyncing,
    hasPendingBackup: debounceTimer != null,
    backupFileId
  };
}

export function initGDriveBackup({ onRestore = null, onStatusChange = null, onChange = null } = {}) {
  onRestoreListener = typeof onRestore === 'function' ? onRestore : null;
  onStatusChangeListener = typeof onStatusChange === 'function' ? onStatusChange : null;
  onChangeListener = typeof onChange === 'function' ? onChange : null;
  installStorageObserver();
}

function handleTrackedMutation(key) {
  if (suppressAutoBackup) return;
  if (!BACKUP_STORAGE_KEYS.includes(key)) return;
  onChangeListener?.(key);
  if (!isSignedIn() || !getAutoBackupEnabled()) return;
  scheduleAutoBackup();
}

const handleStorageEvent = (e) => {
  if (!e || e.key == null || BACKUP_STORAGE_KEYS.includes(e.key)) {
    handleTrackedMutation(e?.key || STORAGE_KEY);
  }
};

const handleCustomDataEvent = (e) => {
  const key = e?.detail?.key || STORAGE_KEY;
  handleTrackedMutation(key);
};

export function installStorageObserver() {
  if (observerInstalled) return;
  const win = env.getWindow();
  const ls = env.getStorage();
  if (ls && typeof ls.setItem === 'function') {
    const proto = typeof Storage !== 'undefined' ? Storage.prototype : null;
    if (proto && typeof proto.setItem === 'function' && ls instanceof Storage) {
      const boundOriginal = proto.setItem.bind(ls);
      originalSetItem = (k, v) => proto.setItem.call(ls, k, v);
      storageTarget = proto;
      const prevFn = proto.setItem;
      proto.setItem = function patchedSetItem(key, value) {
        const res = prevFn.apply(this, arguments);
        if (this === ls) {
          handleTrackedMutation(String(key));
        }
        return res;
      };
      // Keep reference to undo cleanly in tests
      installStorageObserver._restore = () => {
        if (storageTarget === proto) proto.setItem = prevFn;
        void boundOriginal;
      };
    } else {
      const prevFn = ls.setItem.bind(ls);
      originalSetItem = prevFn;
      storageTarget = ls;
      ls.setItem = (key, value) => {
        const res = prevFn(key, value);
        handleTrackedMutation(String(key));
        return res;
      };
      installStorageObserver._restore = () => {
        if (storageTarget === ls) ls.setItem = prevFn;
      };
    }
  }
  win?.addEventListener?.('storage', handleStorageEvent);
  win?.addEventListener?.(DATA_CHANGED_EVENT, handleCustomDataEvent);
  observerInstalled = true;
}

export function uninstallStorageObserver() {
  if (!observerInstalled) return;
  const win = env.getWindow();
  win?.removeEventListener?.('storage', handleStorageEvent);
  win?.removeEventListener?.(DATA_CHANGED_EVENT, handleCustomDataEvent);
  if (typeof installStorageObserver._restore === 'function') {
    installStorageObserver._restore();
    installStorageObserver._restore = null;
  }
  originalSetItem = null;
  storageTarget = null;
  observerInstalled = false;
}

export function scheduleAutoBackup() {
  if (!isSignedIn() || !getAutoBackupEnabled() || suppressAutoBackup) return;
  if (isSyncing) {
    dirtyWhileSyncing = true;
    setStatus('Changes detected, syncing soon...', 'pending');
    return;
  }
  clearDebounceTimer();
  setStatus('Changes detected, syncing soon...', 'pending');
  debounceTimer = setTimeout(() => {
    debounceTimer = null;
    if (!isSignedIn() || !getAutoBackupEnabled()) return;
    backupToDrive({ auto: true }).catch(() => {
      // Errors already reflected in status state.
    });
  }, env.debounceMs);
}

function handleUnauthorized() {
  clearDebounceTimer();
  dirtyWhileSyncing = false;
  accessToken = '';
  userProfile = null;
  backupFileId = '';
  isSyncing = false;
  setStatus('Session expired. Please reconnect Google Drive.', 'warn');
}

async function driveFetch(url, options = {}) {
  if (!accessToken) {
    handleUnauthorized();
    throw new AuthExpiredError();
  }
  const fetchFn = env.getFetch();
  if (!fetchFn) {
    throw new Error('Fetch API is unavailable.');
  }
  const headers = {
    ...(options.headers || {}),
    Authorization: `Bearer ${accessToken}`
  };
  const res = await fetchFn(url, { ...options, headers });
  if (res.status === 401) {
    handleUnauthorized();
    throw new AuthExpiredError();
  }
  return res;
}

function ensureTokenClient(clientId = CLIENT_ID) {
  if (!isConfiguredClientId(clientId)) {
    throw new Error(
      String(clientId || '').startsWith('GOCSPX-')
        ? 'Client Secret detected. Replace CLIENT_ID with your public OAuth 2.0 Web Client ID (.apps.googleusercontent.com).'
        : 'Set your Google OAuth 2.0 Web Client ID in www/js/services/gdrive-backup.js first.'
    );
  }
  const google = env.getGoogle();
  const oauth2 = google?.accounts?.oauth2;
  if (!oauth2?.initTokenClient) {
    throw new Error('Google Sign-In is unavailable right now. Check your connection and try again.');
  }
  if (!tokenClient) {
    tokenClient = oauth2.initTokenClient({
      client_id: clientId,
      scope: SCOPES,
      callback: () => {}
    });
  }
  return tokenClient;
}

export async function connectGoogleDrive({ prompt = 'select_account' } = {}) {
  let client;
  try {
    client = ensureTokenClient(CLIENT_ID);
  } catch (err) {
    setStatus(err.message, 'warn');
    throw err;
  }

  setStatus('Connecting to Google Drive...', 'syncing');

  const token = await new Promise((resolve, reject) => {
    client.callback = (resp) => {
      if (resp?.error) {
        const msg = resp.error === 'popup_closed_by_user'
          ? 'Sign-in canceled.'
          : `Sign-in failed (${resp.error_description || resp.error}).`;
        reject(new Error(msg));
        return;
      }
      if (!resp?.access_token) {
        reject(new Error('No access token returned by Google.'));
        return;
      }
      resolve(resp.access_token);
    };
    client.error_callback = (err) => {
      reject(new Error(err?.message || 'Google sign-in popup was closed or blocked.'));
    };
    try {
      client.requestAccessToken({ prompt });
    } catch (err) {
      reject(err);
    }
  }).catch((err) => {
    setStatus(err.message || 'Could not connect to Google Drive.', 'error');
    throw err;
  });

  accessToken = token;
  backupFileId = '';
  try {
    await fetchUserProfile();
    const existing = await findBackupFile();
    if (existing?.id) {
      backupFileId = existing.id;
      const modified = existing.modifiedTime
        ? `Last backup: ${new Date(existing.modifiedTime).toLocaleString()}`
        : 'Connected';
      setStatus(modified, 'ok');
    } else {
      setStatus('Connected — no backup found yet', 'ok');
    }
    return getGDriveState();
  } catch (err) {
    if (!(err instanceof AuthExpiredError)) {
      setStatus(err.message || 'Connected, but could not load Drive info.', 'warn');
    }
    throw err;
  }
}

export async function fetchUserProfile() {
  const res = await driveFetch(USERINFO_URL);
  if (!res.ok) {
    throw new Error(`Could not load Google profile (HTTP ${res.status}).`);
  }
  const data = await res.json();
  userProfile = {
    name: String(data?.name || data?.given_name || 'Google user'),
    picture: String(data?.picture || '')
  };
  onStatusChangeListener?.(getGDriveState());
  return userProfile;
}

export async function findBackupFile() {
  const query = encodeURIComponent(`name = '${BACKUP_FILE_NAME}' and trashed = false`);
  const url = `${DRIVE_FILES_URL}?spaces=appDataFolder&q=${query}&orderBy=modifiedTime%20desc&pageSize=10&fields=files(id,name,modifiedTime)`;
  const res = await driveFetch(url);
  if (!res.ok) {
    throw new Error(`Could not check Drive backups (HTTP ${res.status}).`);
  }
  const payload = await res.json();
  const files = Array.isArray(payload?.files) ? payload.files : [];
  if (!files.length) return null;
  backupFileId = files[0].id || '';
  return files[0];
}

export async function buildCloudBackupPayload() {
  const data = {};
  for (const key of BACKUP_STORAGE_KEYS) {
    const raw = safeGetItem(key);
    if (raw == null) continue;
    try {
      const parsed = JSON.parse(raw);
      if (key === STORAGE_KEY && isPlainObject(parsed)) {
        const { clean } = scrubLegacyKeys(parsed.set);
        data[key] = { ...parsed, version: SCHEMA_VERSION, set: clean };
      } else {
        data[key] = parsed;
      }
    } catch {
      // Skip unparseable entries rather than uploading corrupt payloads.
    }
  }

  const payload = {
    app: 'FarsiFlow',
    version: SCHEMA_VERSION,
    exportedAt: env.now().toISOString(),
    data
  };
  const sha256 = await computeIntegrityHash(payload.data);
  if (sha256) {
    payload.integrity = `sha256:${sha256}`;
  }
  return payload;
}

function buildMultipartBody(metadata, jsonContent) {
  const boundary = `----FarsiFlowDrive${Math.random().toString(16).slice(2)}${Date.now().toString(16)}`;
  const body = [
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    JSON.stringify(metadata),
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    jsonContent,
    `--${boundary}--`,
    ''
  ].join('\r\n');
  return { boundary, body };
}

async function uploadMultipart(jsonContent, existingId = '') {
  const isUpdate = Boolean(existingId);
  const metadata = isUpdate
    ? { name: BACKUP_FILE_NAME, mimeType: 'application/json' }
    : { name: BACKUP_FILE_NAME, parents: ['appDataFolder'], mimeType: 'application/json' };
  const { boundary, body } = buildMultipartBody(metadata, jsonContent);
  const url = isUpdate
    ? `${DRIVE_UPLOAD_URL}/${encodeURIComponent(existingId)}?uploadType=multipart&fields=id,modifiedTime`
    : `${DRIVE_UPLOAD_URL}?uploadType=multipart&fields=id,modifiedTime`;

  return driveFetch(url, {
    method: isUpdate ? 'PATCH' : 'POST',
    headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
    body
  });
}

export async function backupToDrive({ auto = false } = {}) {
  if (!isSignedIn()) {
    throw new Error('Connect Google Drive first.');
  }
  if (isSyncing) {
    if (auto) dirtyWhileSyncing = true;
    return { ok: false, skipped: true };
  }

  clearDebounceTimer();
  isSyncing = true;
  dirtyWhileSyncing = false;
  setStatus(auto ? 'Auto-saving backup...' : 'Saving backup to Google Drive...', 'syncing');

  try {
    const payload = await buildCloudBackupPayload();
    const jsonContent = JSON.stringify(payload);
    if (jsonContent.length > MAX_BACKUP_BYTES) {
      throw new Error('Backup data exceeds the 5 MB safety limit.');
    }

    if (!backupFileId) {
      await findBackupFile();
    }

    let res = await uploadMultipart(jsonContent, backupFileId);
    if (res.status === 404 && backupFileId) {
      // File removed externally; create a fresh copy in appDataFolder.
      backupFileId = '';
      res = await uploadMultipart(jsonContent, '');
    }
    if (!res.ok) {
      throw new Error(`Drive upload failed (HTTP ${res.status}).`);
    }
    const meta = await res.json();
    if (meta?.id) backupFileId = meta.id;
    const stamp = formatTime();
    setStatus(auto ? `Auto-saved at ${stamp}` : `Backup saved at ${stamp}`, 'ok');
    return { ok: true, fileId: backupFileId, exportedAt: payload.exportedAt };
  } catch (err) {
    if (!(err instanceof AuthExpiredError)) {
      setStatus(err.message || 'Backup failed. Please try again.', 'error');
    }
    throw err;
  } finally {
    isSyncing = false;
    if (dirtyWhileSyncing && isSignedIn() && getAutoBackupEnabled()) {
      dirtyWhileSyncing = false;
      scheduleAutoBackup();
    }
  }
}

export async function verifyDriveBackupPayload(raw) {
  if (!isPlainObject(raw)) {
    throw new Error('Invalid backup format.');
  }
  // Primary cloud format: { exportedAt, data: { farsiflow_v2: ... } }
  if (isPlainObject(raw.data)) {
    if (typeof raw.integrity === 'string' && raw.integrity.startsWith('sha256:')) {
      const expected = raw.integrity.slice('sha256:'.length).trim().toLowerCase();
      const actual = await computeIntegrityHash(raw.data);
      if (actual && actual !== expected) {
        throw new Error('Backup integrity check failed.');
      }
    }
    const rawState = raw.data[STORAGE_KEY];
    if (!isPlainObject(rawState)) {
      throw new Error('Backup does not contain FarsiFlow progress.');
    }
    const { next } = normalizeState(rawState);
    return { nextState: next, exportedAt: String(raw.exportedAt || ''), rawData: raw.data };
  }
  // Compatibility fallback: local JSON backup shape { app: 'FarsiFlow', progress: ... }
  const { next } = await verifyAndValidateBackupPayload(raw);
  return { nextState: next, exportedAt: String(raw.exportedAt || ''), rawData: { [STORAGE_KEY]: next } };
}

export async function restoreFromDrive() {
  if (!isSignedIn()) {
    throw new Error('Connect Google Drive first.');
  }
  if (isSyncing) {
    return { ok: false, skipped: true };
  }

  clearDebounceTimer();
  dirtyWhileSyncing = false;
  isSyncing = true;
  setStatus('Checking Google Drive backup...', 'syncing');

  try {
    const file = await findBackupFile();
    if (!file?.id) {
      backupFileId = '';
      setStatus('No backup found', 'warn');
      return { ok: false, reason: 'not_found' };
    }
    backupFileId = file.id;

    const res = await driveFetch(`${DRIVE_FILES_URL}/${encodeURIComponent(file.id)}?alt=media`);
    if (res.status === 404) {
      backupFileId = '';
      setStatus('No backup found', 'warn');
      return { ok: false, reason: 'not_found' };
    }
    if (!res.ok) {
      throw new Error(`Could not download backup (HTTP ${res.status}).`);
    }
    const text = await res.text();
    if (text.length > MAX_BACKUP_BYTES) {
      throw new Error('Backup file is too large.');
    }
    let raw;
    try {
      raw = JSON.parse(text);
    } catch {
      throw new Error('Backup file is corrupted JSON.');
    }

    const { nextState, exportedAt } = await verifyDriveBackupPayload(raw);

    // Write directly without triggering auto-backup
    suppressAutoBackup = true;
    try {
      rawSetItem(STORAGE_KEY, JSON.stringify(nextState));
      if (onRestoreListener) {
        onRestoreListener(nextState);
      }
    } finally {
      suppressAutoBackup = false;
    }

    const stamp = exportedAt ? new Date(exportedAt).toLocaleString() : formatTime();
    setStatus(`Restored backup from ${stamp}`, 'ok');
    return { ok: true, exportedAt, state: nextState };
  } catch (err) {
    if (!(err instanceof AuthExpiredError)) {
      setStatus(err.message || 'Restore failed. Local progress was kept safe.', 'error');
    }
    throw err;
  } finally {
    isSyncing = false;
  }
}

export function disconnectGoogleDrive() {
  clearDebounceTimer();
  dirtyWhileSyncing = false;
  const tokenToRevoke = accessToken;
  accessToken = '';
  userProfile = null;
  backupFileId = '';
  isSyncing = false;

  if (tokenToRevoke) {
    try {
      const oauth2 = env.getGoogle()?.accounts?.oauth2;
      oauth2?.revoke?.(tokenToRevoke, () => {});
    } catch {
      // Best-effort token revocation
    }
  }

  setStatus('Disconnected', 'idle');
  return getGDriveState();
}
