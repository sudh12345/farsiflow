# Testing Guide

## Automated Test Suites

| Command | Scope |
| :--- | :--- |
| `npm run validate` | Curriculum schema, stable IDs, migration map, reference/poet data, dictionary shards & licenses, internal HTML links |
| `npm test` | Node.js unit & regression tests (`tests/*.test.mjs`) |
| `npm run build` | Content validation + deterministic Service Worker stamping |
| `npm run test:browser` | Playwright offline SW tests (`tests/offline_browser_test.py`) + UI/a11y/layout suite (`tests/ui_launch_test.py`) |
| `npm run validate:audio` | Verifies every curriculum/reference/poet string exists in `www/audio/manifest.json` and on disk |

## Test Files

- `tests/persian_text.test.mjs` — Unicode normalization (search, display, lenient vs strict typing, digits, ZWNJ, diacritics, bidi marks, TTS forms).
- `tests/learning_engine.test.mjs` — Matching exercise SRS deferral & duplicate protection, first-attempt accuracy & retry/skip separation, calendar streaks across midnight/month/leap/year/DST, malformed & tampered backup rejection, prototype-pollution scrubbing, SRS canonical schema, queue prioritization, ID migration, and safe URL validation.
- `tests/services.test.mjs` — Dictionary exact/prefix/partial ranking, `AbortSignal` cancellation, retryable audio manifest loading, and partial audio pack recovery.
- `tests/state.test.mjs` — Core SM-2 transitions, legacy Gemini key scrubbing, native Capacitor export/share & FileReader import.
- `tests/grading.test.mjs` — Transliteration/Persian grading, `richText()` escaping, and all 49 units / 193 lessons queue generation.
- `tests/back.test.mjs` — Back-navigation hierarchy and stale audio cache cleanup.
- `tests/new_features.test.mjs` — Letter-joining dataset, poets dataset & PD artwork, family-safe dictionary shards with no TTS hooks, splash HTML.
- `tests/offline_browser_test.py` — Full SW precache check, offline reload, `blob:` MP3 playback, zero background shell writes, failed update rollback, clean Build 1 → Build 2 atomic update, and Offline Diagnostics panel.
- `tests/ui_launch_test.py` — Splash/reduced-motion/retry, 49 unit glyphs at 360/390/1280px light/dark 1.0×/1.35×, theme-color, poets, join quiz, offline dictionary, keyboard flashcard flip, zero horizontal overflow, and 12 bounded scrollable sheets.
