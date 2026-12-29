/**
 * App lifecycle utilities: Service Worker registration with update notifications
 * and offline diagnostics status tracking.
 */

const SW_STATUS_KEY = 'farsiflow_sw_status_v1';

let swRegistration = null;
let updateNoticeCallback = null;

export function setUpdateNoticeHandler(fn) {
  updateNoticeCallback = typeof fn === 'function' ? fn : null;
}

export function getLastUpdateStatus() {
  try {
    const raw = localStorage.getItem(SW_STATUS_KEY);
    if (raw) return JSON.parse(raw);
  } catch { /* ignore */ }
  return { status: 'Not yet checked', cacheVersion: '', updatedAt: '' };
}

function saveUpdateStatus(patch) {
  try {
    const next = { ...getLastUpdateStatus(), ...patch };
    localStorage.setItem(SW_STATUS_KEY, JSON.stringify(next));
  } catch { /* ignore */ }
}

export async function getActiveShellCacheVersion() {
  if (typeof caches === 'undefined') return 'unsupported';
  try {
    const keys = await caches.keys();
    return keys.find((k) => k.startsWith('farsiflow-shell-')) || 'none';
  } catch {
    return 'unknown';
  }
}

export async function checkForAppUpdate() {
  if (!swRegistration?.update) return false;
  try {
    await swRegistration.update();
    saveUpdateStatus({ status: 'Checked', updatedAt: new Date().toISOString() });
    return true;
  } catch {
    saveUpdateStatus({ status: 'Offline (kept current version)', updatedAt: new Date().toISOString() });
    return false;
  }
}

export function registerServiceWorker() {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  if (location.protocol !== 'https:' && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') return;
  if (window.Capacitor?.isNativePlatform?.()) return;

  navigator.serviceWorker.addEventListener('message', (event) => {
    const msg = event.data;
    if (msg?.type === 'SW_UPDATED') {
      saveUpdateStatus({
        status: 'Updated',
        cacheVersion: msg.cacheVersion || '',
        updatedAt: new Date().toISOString()
      });
      if (updateNoticeCallback) updateNoticeCallback(msg.cacheVersion || '');
    }
  });

  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').then((reg) => {
      swRegistration = reg;
      getActiveShellCacheVersion().then((cacheVersion) => {
        saveUpdateStatus({
          status: 'Ready offline',
          cacheVersion,
          updatedAt: new Date().toISOString()
        });
      });
    }).catch(() => {
      saveUpdateStatus({
        status: 'Unavailable',
        updatedAt: new Date().toISOString()
      });
    });
  });
}

export async function getOfflineDiagnostics() {
  const cacheVersion = await getActiveShellCacheVersion();
  let storageUsageBytes = null;
  let storageQuotaBytes = null;
  let cachedShellEntries = 0;
  let cachedAudioEntries = 0;
  let cachedDictEntries = 0;

  if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
    try {
      const est = await navigator.storage.estimate();
      storageUsageBytes = typeof est.usage === 'number' ? est.usage : null;
      storageQuotaBytes = typeof est.quota === 'number' ? est.quota : null;
    } catch { /* ignore */ }
  }

  if (typeof caches !== 'undefined') {
    try {
      if (cacheVersion && cacheVersion.startsWith('farsiflow-shell-')) {
        const shell = await caches.open(cacheVersion);
        const keys = await shell.keys();
        cachedShellEntries = keys.length;
        cachedDictEntries = keys.filter((r) => new URL(r.url).pathname.includes('/dict/')).length;
      }
      const audio = await caches.open('farsiflow-audio-v1');
      const aKeys = await audio.keys();
      cachedAudioEntries = aKeys.filter((r) => new URL(r.url).pathname.endsWith('.mp3')).length;
    } catch { /* ignore */ }
  }

  return {
    cacheVersion,
    cachedShellEntries,
    cachedDictEntries,
    cachedAudioEntries,
    storageUsageBytes,
    storageQuotaBytes,
    online: typeof navigator !== 'undefined' ? navigator.onLine : true,
    lastUpdate: getLastUpdateStatus()
  };
}
