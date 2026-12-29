/* FarsiFlow Service Worker — atomic versioned app shell + persistent audio cache */

const SHELL_CACHE = 'farsiflow-shell-e51aa022fa';
const AUDIO_CACHE = 'farsiflow-audio-v1';
const AUDIO_MANIFEST_URL = new URL('./audio/manifest.json', self.location.href).href;

// Generated from www/ by scripts/stamp-sw.mjs at build time.
const PRECACHE_URLS = [
  './',
  './about.html',
  './assets/poets/attar.webp',
  './assets/poets/ferdowsi.webp',
  './assets/poets/hafez.webp',
  './assets/poets/khayyam.webp',
  './assets/poets/nizami.webp',
  './assets/poets/rudaki.webp',
  './assets/poets/rumi.webp',
  './assets/poets/saadi.webp',
  './css/animations.css',
  './css/base.css',
  './css/components.css',
  './css/fonts.css',
  './css/layout.css',
  './css/tokens.css',
  './data/alphabet.json',
  './data/curriculum.json',
  './data/id-migration.json',
  './data/poets.json',
  './data/reference.json',
  './dict/en-a.json',
  './dict/en-b.json',
  './dict/en-c.json',
  './dict/en-d.json',
  './dict/en-e.json',
  './dict/en-f.json',
  './dict/en-g.json',
  './dict/en-h.json',
  './dict/en-i.json',
  './dict/en-j.json',
  './dict/en-k.json',
  './dict/en-l.json',
  './dict/en-m.json',
  './dict/en-n.json',
  './dict/en-o.json',
  './dict/en-p.json',
  './dict/en-q.json',
  './dict/en-r.json',
  './dict/en-s.json',
  './dict/en-t.json',
  './dict/en-u.json',
  './dict/en-v.json',
  './dict/en-w.json',
  './dict/en-x.json',
  './dict/en-y.json',
  './dict/en-z.json',
  './dict/fa-0.json',
  './dict/fa-1.json',
  './dict/fa-10.json',
  './dict/fa-11.json',
  './dict/fa-2.json',
  './dict/fa-3.json',
  './dict/fa-4.json',
  './dict/fa-5.json',
  './dict/fa-6.json',
  './dict/fa-7.json',
  './dict/fa-8.json',
  './dict/fa-9.json',
  './dict/manifest.json',
  './fonts/f01-v0c2Wa0KxCBTeO-U.woff2',
  './fonts/f02-v0c2Wa0KxCFTeO-U.woff2',
  './fonts/f03-_9v0c2Wa0KxC9TeA.woff2',
  './fonts/f04-KMCoOg4Ko70yyygA.woff2',
  './fonts/f05-KMCoOg4Ko50yyygA.woff2',
  './fonts/f06-KMCoOg4Ko40yyygA.woff2',
  './fonts/f07-yZ4KMCoOg4Ko20yw.woff2',
  './fonts/f08-_kU2muijlGMWWMmk.woff2',
  './fonts/f09-_kU2muijlE8WWMmk.woff2',
  './fonts/f10-P2D_kU2muijlHcWW.woff2',
  './icons/apple-touch-icon.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/og-preview.png',
  './index.html',
  './js/app.js',
  './js/art.js',
  './js/audio.js',
  './js/back.js',
  './js/core/events.js',
  './js/core/lifecycle.js',
  './js/core/navigation.js',
  './js/core/router.js',
  './js/data.js',
  './js/dict.js',
  './js/domain/exercises.js',
  './js/domain/grading.js',
  './js/domain/persian-text.js',
  './js/domain/progress.js',
  './js/domain/spaced-repetition.js',
  './js/exercises.js',
  './js/feedback.js',
  './js/persian-text.js',
  './js/services/audio.js',
  './js/services/curriculum.js',
  './js/services/dictionary.js',
  './js/services/gdrive-backup.js',
  './js/services/storage.js',
  './js/state.js',
  './js/theme-init.js',
  './js/ui.js',
  './js/ui/art.js',
  './js/ui/dialogs.js',
  './js/ui/feedback.js',
  './js/ui/helpers.js',
  './js/views/learn.js',
  './js/views/lesson.js',
  './js/views/lexicon.js',
  './js/views/poets.js',
  './js/views/script.js',
  './js/views/settings.js',
  './js/views/studio.js',
  './manifest.webmanifest',
  './privacy.html'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL_CACHE);
      try {
        await cache.addAll(
          PRECACHE_URLS.map((u) => new Request(u, { cache: 'reload' }))
        );
      } catch (err) {
        // Never leave a partial shell cache behind or replace a working build.
        await caches.delete(SHELL_CACHE);
        throw err;
      }
      await self.skipWaiting();
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      const deletedOldShell = keys.some((k) => k.startsWith('farsiflow-shell-') && k !== SHELL_CACHE);
      await Promise.all(
        keys
          .filter((k) => k !== SHELL_CACHE && k !== AUDIO_CACHE)
          .map((k) => caches.delete(k))
      );
      await self.clients.claim();
      if (deletedOldShell) {
        const clients = await self.clients.matchAll({ type: 'window' });
        for (const client of clients) {
          client.postMessage({ type: 'SW_UPDATED', cacheVersion: SHELL_CACHE });
        }
      }
    })()
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Audio manifest: stored in AUDIO_CACHE so it persists offline across shell updates.
  if (url.pathname.endsWith('/audio/manifest.json')) {
    event.respondWith(
      (async () => {
        const audioCache = await caches.open(AUDIO_CACHE);
        try {
          const res = await fetch(req);
          if (res.ok && (res.headers.get('content-type') || '').includes('json')) {
            await audioCache.put(AUDIO_MANIFEST_URL, res.clone());
          }
          return res;
        } catch {
          const hit = await audioCache.match(AUDIO_MANIFEST_URL);
          if (hit) return hit;
          return new Response(JSON.stringify({ version: 2, items: {}, packs: {} }), {
            status: 503,
            statusText: 'Offline',
            headers: { 'Content-Type': 'application/json; charset=utf-8' }
          });
        }
      })()
    );
    return;
  }

  // Audio clips: serve from downloaded audio cache first, never touch shell cache.
  if (url.pathname.includes('/audio/') && url.pathname.endsWith('.mp3')) {
    event.respondWith(
      (async () => {
        const audioCache = await caches.open(AUDIO_CACHE);
        const hit = await audioCache.match(req);
        return hit || fetch(req);
      })()
    );
    return;
  }

  // HTML navigation: serve strictly from this build's shell cache (no cross-cache lookup, no writes).
  if (req.mode === 'navigate' || url.pathname.endsWith('.html')) {
    event.respondWith(
      (async () => {
        const shellCache = await caches.open(SHELL_CACHE);
        const hit = await shellCache.match(req, { ignoreSearch: true });
        if (hit) return hit;
        const fallback = await shellCache.match('./index.html');
        if (fallback) return fallback;
        return fetch(req);
      })()
    );
    return;
  }

  // Static app-shell assets (JS, CSS, JSON, fonts, icons, webmanifest):
  // Serve strictly from this build's shell cache with no background refresh writes.
  event.respondWith(
    (async () => {
      const shellCache = await caches.open(SHELL_CACHE);
      const hit = await shellCache.match(req);
      return hit || fetch(req);
    })()
  );
});
