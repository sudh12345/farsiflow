# FarsiFlow · فارسی‌فلو

**A calm, manuscript-inspired Persian (Farsi) learning studio from A1 to C2 — with an interactive Script Lab, spaced repetition, dialogues, offline dictionary, and Piper neural audio.**

[![Build FarsiFlow Android](https://github.com/sudh12345/farsiflow/actions/workflows/build-apk.yml/badge.svg)](https://github.com/sudh12345/farsiflow/actions/workflows/build-apk.yml)
[![Deploy Web App](https://github.com/sudh12345/farsiflow/actions/workflows/deploy-pages.yml/badge.svg)](https://sudh12345.github.io/farsiflow/)
![CEFR A1–C2](https://img.shields.io/badge/CEFR-A1%E2%80%93C2-0e7c7b)
![Audio Piper TTS](https://img.shields.io/badge/Audio-Piper%20TTS-a6600e)
![License MIT](https://img.shields.io/badge/License-MIT-26408b)

**Try it live:** [sudh12345.github.io/farsiflow](https://sudh12345.github.io/farsiflow/)

---

## Features

- **Decluttered Manuscript UI** — Parchment & Firoozeh light theme and *Midnight Courtyard* dark theme, self-hosted `Fraunces`, `Plus Jakarta Sans`, and `Vazirmatn` fonts, mobile-first bottom bar and desktop rail.
- **CEFR A1–C2 Curriculum** — **49 units**, **193 lessons**, **679 words & expressions**, **217 sentences, proverbs & classical couplets**, and **6 everyday dialogues** (27 lines), with stable content IDs and a legacy migration map (`www/data/id-migration.json`).
- **Home Pulse & Progress Dashboard** — Continue card, today's goal ring, DST-safe calendar streak, due count, 7-day weekly activity chart, review accuracy from event history, and weak vocabulary quick list.
- **Interactive Script Lab** — All **33 letters** (`32 + آ`), contextual forms, stroke-tracing practice pad, **Vowels & Special Signs**, minimal-pair quiz, and **144-word Join the Letters** drills.
- **Search-First Lexicon & Offline Dictionary** — Centralized Persian normalization (handles `ی/ي`, `ک/ك`, diacritics, ZWNJ, tatweel, bidi marks, and digits), cancellable race-safe Wiktionary search with exact/prefix/partial ranking and IndexedDB caching, **26-verb stem table**, and **Grammar Guide**.
- **Practice Studio & Canonical SM-2** — Keyboard-accessible 3D flip flashcards with computed next-interval previews, prioritized due queue, listening drills with `0.7×` slow & `×2` repeat replay, word-bank builder, matching pairs (SRS awarded only on complete exercise), transliteration typing, and cursor-aware English → Persian typing.
- **Offline-Ready PWA & Diagnostics** — Atomic versioned Service Worker with update notification banner, per-level downloadable audio packs with partial-download recovery, and **Settings → Offline diagnostics**.
- **Local-First Privacy & Verified Backups** — Zero accounts or trackers; strict state validation, corruption backup recovery, and SHA-256 integrity-verified JSON export/import. See [`www/privacy.html`](www/privacy.html) and [`www/about.html`](www/about.html).

## Development

```bash
npm ci
npm run build
npm test
npm run test:browser
npm run dev
```

## Documentation

- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — Modular ES-module layout & boundaries
- [`docs/DEVELOPMENT.md`](docs/DEVELOPMENT.md) — Local setup & workflows
- [`docs/CONTENT_GUIDE.md`](docs/CONTENT_GUIDE.md) — Curriculum, stable IDs & dictionary rules
- [`docs/AUDIO_GUIDE.md`](docs/AUDIO_GUIDE.md) & [`docs/AUDIO.md`](docs/AUDIO.md) — Piper TTS pipeline & voice licenses
- [`docs/OFFLINE_GUIDE.md`](docs/OFFLINE_GUIDE.md) — Service Worker, caching & diagnostics
- [`docs/ANDROID_BUILD.md`](docs/ANDROID_BUILD.md) — Capacitor 8 native build & signing
- [`docs/TESTING.md`](docs/TESTING.md) — Automated Node.js & Playwright suites
- [`docs/BACKUP_AND_MIGRATION.md`](docs/BACKUP_AND_MIGRATION.md) — Storage schema, integrity & migrations
- [`docs/RELEASE_GUIDE.md`](docs/RELEASE_GUIDE.md) — Release checklist & rollback

## License

MIT License — see [`LICENSE`](LICENSE). Voice models from `rhasspy/piper-voices` retain their respective model card licenses. Built-in dictionary data from Wiktionary via `kaikki.org` is licensed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Self-hosted fonts are licensed under the SIL Open Font License.