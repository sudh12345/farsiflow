/* FarsiFlow Service Worker — offline app shell + preserves downloaded audio packs */

const SHELL_CACHE = 'farsiflow-shell-v2';
const AUDIO_CACHE = 'farsiflow-audio-v1';

const PRECACHE_URLS = [
  './',
  './index.html',
  './about.html',
  './privacy.html',
  './manifest.webmanifest',
  './css/fonts.css',
  './css/tokens.css',
  './css/base.css',
  './css/layout.css',
  './css/components.css',
  './css/animations.css',
  './js/app.js',
  './js/audio.js',
  './js/data.js',
  './js/exercises.js',
  './js/feedback.js',
  './js/state.js',
  './js/ui.js',
  './js/views/learn.js',
  './js/views/lesson.js',
  './js/views/lexicon.js',
  './js/views/script.js',
  './js/views/settings.js',
  './js/views/studio.js',
  './data/alphabet.json',
  './data/curriculum.json',
  './data/reference.json',
  './icons/icon-192.png',
  './icons/icon-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) => cache.addAll(PRECACHE_URLS).catch(() => {}))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k !== SHELL_CACHE && k !== AUDIO_CACHE)
          .map((k) => caches.delete(k))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Audio clips: serve from downloaded audio cache first, never bloat shell cache
  if (url.pathname.includes('/audio/') && url.pathname.endsWith('.mp3')) {
    event.respondWith(
      caches.open(AUDIO_CACHE).then((cache) =>
        cache.match(req).then((hit) => hit || fetch(req))
      )
    );
    return;
  }

  // HTML navigation & manifests: network-first with cached fallback
  if (req.mode === 'navigate' || url.pathname.endsWith('.html') || url.pathname.endsWith('manifest.json')) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(SHELL_CACHE).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => caches.match(req).then((hit) => hit || caches.match('./index.html')))
    );
    return;
  }

  // Static assets, fonts, CSS, JS, JSON: cache-first with background refresh
  event.respondWith(
    caches.match(req).then((hit) => {
      const fetchAndCache = fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(SHELL_CACHE).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => hit);
      return hit || fetchAndCache;
    })
  );
});
