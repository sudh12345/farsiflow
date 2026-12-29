# FarsiFlow Architecture

FarsiFlow uses a zero-bundler, vanilla JavaScript ES-module architecture designed for fast startup, offline-first caching, and Capacitor 8 Android packaging.

## Directory Layout

```text
www/
├── index.html, about.html, privacy.html
├── manifest.webmanifest
├── sw.js                         # Atomic versioned shell + persistent audio cache
├── css/                          # tokens, fonts, base, layout, components, animations
├── data/                         # curriculum, alphabet, reference, poets, id-migration
├── dict/                         # Sharded Wiktionary Persian/English JSON + manifest
├── fonts/                        # Self-hosted Fraunces, Plus Jakarta Sans, Vazirmatn
├── icons/, assets/poets/         # Brand assets and PD poet miniatures
└── js/
    ├── app.js                    # Lightweight entrypoint & event wiring
    ├── theme-init.js             # Shared synchronous theme bootstrap
    ├── state.js                  # State orchestrator (storage + SRS + progress)
    ├── core/
    │   ├── events.js             # ARIA tablist keyboard navigation
    │   ├── lifecycle.js          # SW registration, update notice, offline diagnostics
    │   ├── navigation.js         # Hash route parsing, sync, document.title updates
    │   └── router.js             # Pure back-navigation decision helper
    ├── domain/
    │   ├── persian-text.js       # Search, typing (lenient/strict), display, TTS helpers
    │   ├── exercises.js          # Exercise builders & distractor generation
    │   ├── grading.js            # Transliteration, Persian typing, match completion
    │   ├── spaced-repetition.js  # Canonical SM-2 scheduler + event history + prioritization
    │   └── progress.js           # DST-safe calendar streaks, weekly stats, accuracy
    ├── services/
    │   ├── storage.js            # Strict validation, corrupt backup, SHA-256 backup I/O
    │   ├── curriculum.js         # Dataset loader, stable ID & normalized indexes
    │   ├── dictionary.js         # Sharded lazy search + AbortSignal + IndexedDB cache
    │   └── audio.js              # Piper MP3 + Cache API + speed/repeat + native/web TTS
    ├── ui/
    │   ├── helpers.js            # Escaping, safeExternalUrl, richText, glyph fitting, toast
    │   ├── dialogs.js            # Accessible sheet modal (focus save/trap/restore + inert)
    │   ├── feedback.js           # Synthesized Web Audio chimes & haptics
    │   └── art.js                # Inline theme-aware SVG motifs
    └── views/                    # learn, lesson, script, studio, lexicon, poets, settings
```

## Compatibility Shims

Top-level modules (`www/js/back.js`, `state.js`, `data.js`, `dict.js`, `audio.js`, `exercises.js`, `feedback.js`, `art.js`, `ui.js`, `persian-text.js`) remain as public re-export entrypoints so existing imports and tests stay compatible.

## Design Boundaries

- **Business logic vs DOM:** `domain/*` and `core/router.js` contain pure functions testable directly in Node.js without a browser.
- **State vs Storage:** `services/storage.js` owns validation, migration, corruption recovery, and JSON backup I/O; `state.js` exposes the reactive state API.
- **Offline separation:** `farsiflow-shell-<hash>` holds versioned app assets; `farsiflow-audio-v1` holds downloadable MP3 clips and `audio/manifest.json` so audio survives shell updates.
- **Dictionary isolation:** `services/dictionary.js` has zero dependency on audio or TTS code and loads shards lazily on demand.
