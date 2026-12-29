# FarsiFlow · فارسی‌فلو

**A calm, manuscript-inspired Persian (Farsi) learning studio from A1 to C2 — with an interactive Script Lab, spaced repetition, dialogues, and offline Piper neural audio.**

[![Build FarsiFlow Android](https://github.com/sudh12345/farsiflow/actions/workflows/build-apk.yml/badge.svg)](https://github.com/sudh12345/farsiflow/actions/workflows/build-apk.yml)
[![Deploy Web App](https://github.com/sudh12345/farsiflow/actions/workflows/deploy-pages.yml/badge.svg)](https://sudh12345.github.io/farsiflow/)
![CEFR A1–C2](https://img.shields.io/badge/CEFR-A1%E2%80%93C2-0e7c7b)
![Audio Piper TTS](https://img.shields.io/badge/Audio-Piper%20TTS-a6600e)
![License MIT](https://img.shields.io/badge/License-MIT-26408b)

**Try it live:** [sudh12345.github.io/farsiflow](https://sudh12345.github.io/farsiflow/)

---

## Features

- **Decluttered Manuscript UI** — Parchment & Firoozeh light theme and *Midnight Courtyard* dark theme, self-hosted `Fraunces`, `Plus Jakarta Sans`, and `Vazirmatn` fonts, mobile-first bottom bar and desktop rail.
- **CEFR A1–C2 Curriculum** — **49 units**, **193 lessons**, **679 words & expressions**, **217 sentences, proverbs & classical couplets**, and **6 everyday dialogues**, each with grammar & culture notes, register tags, and optional Urdu/Hindi cognates.
- **Interactive Script Lab** — All **33 letters** (`32 + آ`) with mobile bottom-sheet details, **Vowels & Special Signs**, **Special Letters** minimal-pair quiz, and **Join the Letters** drills.
- **Search-First Lexicon & Reference** — Incremental word list with filter & detail sheets, **26-verb stem table**, and **Grammar Guide**.
- **Practice Studio & SM-2 Spaced Repetition** — 3D flip flashcards, listening drills with `0.7×` slow replay, word-bank builder, matching pairs, transliteration typing, and English → Persian typing with an on-screen Persian keyboard.
- **Offline-Ready PWA & Audio Packs** — Installable web app with a Service Worker and per-level offline audio downloads (`Script`, `A1`–`C2`).
- **Tactile Sound & Haptics** — Instant Web Audio tap, tile, flip, match, and completion chimes (never overlapping Persian speech) plus optional vibration feedback.
- **Local-First Privacy** — Zero accounts or trackers; progress stays on-device with JSON export/import. See [`www/privacy.html`](www/privacy.html) and [`www/about.html`](www/about.html).

## Development

```bash
npm install
npm run validate
npm test
npm run dev
```

### Content Integrity

```bash
node scripts/inventory-content.mjs --save /tmp/baseline.json
node scripts/inventory-content.mjs --compare /tmp/baseline.json
```

### Audio Build (Piper Neural Persian)

See [`docs/AUDIO.md`](docs/AUDIO.md).

```bash
npm run build:audio
npm run validate:audio
```

### Android Release Signing (GitHub Secrets)

`.github/workflows/build-apk.yml` targets **Android 16 (API 36)** and builds signed release **AAB** and **APK** artifacts when these repository secrets are configured under **Settings → Secrets and variables → Actions**:

- `ANDROID_KEYSTORE_BASE64`
- `ANDROID_KEYSTORE_PASSWORD`
- `ANDROID_KEY_ALIAS`
- `ANDROID_KEY_PASSWORD`

Without signing secrets (for example, on pull requests), the workflow builds an unsigned release AAB and debug APK to verify compilation.

## License

MIT License — see [`LICENSE`](LICENSE). Voice models from `rhasspy/piper-voices` retain their respective model card licenses. Built-in dictionary data from Wiktionary via `kaikki.org` is licensed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Self-hosted fonts are licensed under the SIL Open Font License.