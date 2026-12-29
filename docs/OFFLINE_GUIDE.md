# Offline & PWA Guide

FarsiFlow is built as a local-first, offline-first Progressive Web App.

## Caching Strategy (`www/sw.js`)

- **Shell cache (`farsiflow-shell-<sha256_10>`)**: Generated deterministically by `scripts/stamp-sw.mjs` over every file under `www/` (excluding `sw.js`, `audio/`, and dotfiles).
  - Installed atomically using `cache: 'reload'` so stale HTTP caches cannot mix files from two builds.
  - On partial install failure, the incomplete cache is deleted and the previous working build stays intact.
  - No background refresh writes into an active shell cache.
- **Audio cache (`farsiflow-audio-v1`)**: Stores `audio/manifest.json` and downloaded MP3 clips separately so offline audio persists across app-shell updates.
- **Dictionary cache**: All dictionary shards (`www/dict/*.json`) are precached in the shell cache and mirrored lazily in IndexedDB (`farsiflow-dict-cache-v1`) for fast repeat lookups.

## Update Notifications

When a new Service Worker activates and replaces an older shell cache, it posts `{ type: 'SW_UPDATED', cacheVersion }` to active windows. `www/js/core/lifecycle.js` displays a non-disruptive refresh banner (`#update-banner`) outside active lessons.

## Offline Diagnostics

Open **Settings → Offline diagnostics** to inspect:

- Application version and active SW cache hash
- Online/offline status
- Cached shell and dictionary entry counts
- Saved MP3 clip count
- Storage usage and quota (via `navigator.storage.estimate()` where supported)
- Last update status with a manual **Check for update** trigger
