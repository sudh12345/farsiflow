# Development Guide

## Prerequisites

- **Node.js 22+** and **npm**
- **Python 3.12+** with `playwright` (for browser regression tests)
- Optional for audio builds: `ffmpeg` and `piper-tts`
- Optional for Android builds: Java 21, Android SDK (API 36)

## Common Commands

```bash
npm ci                 # Deterministic lockfile install
npm run validate       # Validate curriculum, IDs, dictionary, links, attributions
npm test               # Run Node.js unit & regression tests
npm run build          # Validate content + stamp Service Worker cache & precache list
npm run test:browser   # Run Playwright offline, SW update & UI launch checks
npm run dev            # Serve www/ locally at http://localhost:4173
```

## Editing Workflow

1. Create a feature branch off `main`.
2. Edit modules under `www/js/{core,domain,services,ui,views}/` and keep public shims intact.
3. For Persian text processing, always import from `www/js/domain/persian-text.js` — never add duplicate normalizers.
4. For external URLs, always pass through `safeExternalUrl()` and `esc()`.
5. Run `npm run build`, `npm test`, and `npm run test:browser` before opening a PR.

## Build Outputs

`npm run build` updates `www/sw.js` with a deterministic SHA-256 `SHELL_CACHE` version and complete `PRECACHE_URLS` list covering every file under `www/` (excluding `sw.js`, `audio/`, and dotfiles). It never regenerates Piper audio files during ordinary code changes.
