# FarsiFlow · فارسی‌فلو

**A calm, manuscript-inspired Persian (Farsi) learning studio from A1 to C2 — with an interactive Script Lab, SM-2 spaced repetition, and hybrid Gemini + Piper neural audio.**

[![Build FarsiFlow APK](https://github.com/sudh12345/farsiflow/actions/workflows/build-apk.yml/badge.svg)](https://github.com/sudh12345/farsiflow/actions/workflows/build-apk.yml)
[![Deploy Web App](https://github.com/sudh12345/farsiflow/actions/workflows/deploy-pages.yml/badge.svg)](https://sudh12345.github.io/farsiflow/)
![CEFR A1–C2](https://img.shields.io/badge/CEFR-A1%E2%80%93C2-0e7c7b)
![Audio Gemini + Piper](https://img.shields.io/badge/Audio-Gemini%20%2B%20Piper%20TTS-c97b18)
![License MIT](https://img.shields.io/badge/License-MIT-26408b)

**Try it live:** [sudh12345.github.io/farsiflow](https://sudh12345.github.io/farsiflow/)

FarsiFlow skips cartoon hearts, punitive timers, and cookie-cutter streaks in favor of an editorial study experience inspired by Persian manuscripts, *firoozeh* turquoise ceramics, and *za'farān* saffron warmth.

---

## Key Features

- **Unique Editorial UI** — Parchment & Firoozeh light theme and *Midnight Courtyard* dark theme with a desktop navigation rail and mobile-first bottom bar (`Fraunces` + `Plus Jakarta Sans` + `Vazirmatn` RTL typography).
- **Complete CEFR A1–C2 Curriculum** — **49 units**, **679 words & expressions**, **217 sentences, proverbs & classical couplets** (Ferdowsi, Saadi, Rumi, Hafez), and **6 everyday dialogues**, each paired with **grammar & culture notes**, optional **Urdu/Hindi cognates**, and **Formal (کتابی) / Spoken (محاوره) / Literary** register tags.
- **Interactive Persian Script Lab** — All **33 letters** (`32 + آ`) grouped by shape family with **Isolated / Initial / Medial / Final** forms, non-connector indicators, IPA pronunciation, writing tips, and audio examples.
- **Calm Practice Studio & SM-2 Spaced Repetition** — 3D flip flashcards, *Again / Good / Easy* scheduling, listening-first drills with **`0.7×` slow tutor replay**, word-bank sentence builder (LTR & RTL), matching pairs, fuzzy transliteration typing, and starred collections.
- **Searchable Lexicon & Phrasebook** — Filter across all CEFR levels, registers, and bookmarked items with inline mastery dots and audio buttons.
- **Hybrid Gemini + Piper Neural Audio** — Replaces broken/rate-limited legacy TTS endpoints with studio **Gemini 3.8 Flash TTS** and fast, offline neural **Piper Persian TTS** (`fa_IR-ganji_adabi-medium`), plus optional in-app live Gemini TTS with IndexedDB caching.
- **Android APK Ready** — Packaged via Capacitor 6 with custom *shamseh* geometric icons, dark/light splash screens, and an automated GitHub Actions APK pipeline.
- **Local-First Privacy** — Zero accounts or tracking; progress persists on-device with JSON export/import (Gemini API keys are never included in exported backups).

---

## Architecture & Repository Structure

```text
farsiflow/
├── .github/workflows/
│   └── build-apk.yml          # CI: validate → Gemini/Piper TTS → icons → Capacitor APK
├── android-src/
│   ├── MainActivity.java      # Capacitor bridge registering NativeTTSPlugin
│   └── NativeTTSPlugin.java   # Android TextToSpeech fallback (rate-aware)
├── docs/
│   └── AUDIO.md               # Detailed Gemini TTS & Piper TTS setup guide
├── scripts/
│   ├── build-assets.mjs       # Generates Firoozeh shamseh icons & splash PNGs
│   ├── build-audio.mjs        # Hybrid Gemini 3.8 Flash TTS → Piper TTS builder
│   ├── piper-batch.py         # Fast batched Piper ONNX synthesizer
│   ├── serve.mjs              # Zero-dependency local dev server
│   └── validate-content.mjs   # Schema, completeness & audio manifest validator
├── www/
│   ├── index.html             # Semantic HTML5 shell
│   ├── css/                   # Design tokens, base, layout, components, animations
│   ├── data/
│   │   ├── curriculum.json    # Structured A1–C2 units, vocab, sentences & notes
│   │   └── alphabet.json      # All 33 Persian letters with positional shapes
│   └── js/
│       ├── app.js             # Entrypoint, navigation & keyboard shortcuts
│       ├── audio.js           # Unified playback engine (Gemini, Piper, Native, Web)
│       ├── data.js            # Dataset loader & lookup indexes
│       ├── exercises.js       # Quiz generators & fuzzy transliteration grader
│       ├── state.js           # LocalStorage state, SM-2 scheduler & backups
│       ├── ui.js              # SVG icon set, sheets, toasts & progress rings
│       └── views/             # learn, script, studio, lexicon, lesson, settings
├── capacitor.config.json
├── package.json
└── README.md
```

---

## Quick Start

### 1. Run Locally (Web)

```bash
npm install
npm run validate
npm run dev
```

Open `http://localhost:4173`. (Because FarsiFlow uses ES modules and JSON datasets, serve it over HTTP rather than opening `index.html` directly via `file://`.)

### 2. Build Persian Audio (Gemini + Piper)

See [`docs/AUDIO.md`](docs/AUDIO.md) for full details and voice choices.

```bash
# Install dependencies once
sudo apt-get install -y ffmpeg espeak-ng
python3 -m pip install piper-tts

# Auto mode: uses Gemini 3.8 Flash TTS if GEMINI_API_KEY is set, otherwise Piper neural Persian
npm run build:audio

# Force Piper neural Persian (no API key required)
npm run build:audio:piper

# Force Gemini TTS studio audio (upgrades cached entries)
GEMINI_API_KEY=your_key npm run build:audio:gemini
```

### 3. Build Android APK

Every push to `main` runs `.github/workflows/build-apk.yml` and uploads `FarsiFlow-APK` as a build artifact:

- **With Gemini audio in CI**: add a `GEMINI_API_KEY` repository secret under **Settings → Secrets and variables → Actions**.
- **Without an API key**: CI automatically synthesizes all 964 items using **Piper neural Persian TTS** (`fa_IR-ganji_adabi-medium`).
- You can also trigger `workflow_dispatch` manually to pick between `auto` / `gemini` / `piper` and Piper voices (`fa_IR-ganji_adabi-medium`, `fa_IR-amir-medium`, `fa_IR-gyro-medium`).

---

## Keyboard Shortcuts

| Context | Key | Action |
| :--- | :--- | :--- |
| Lesson / Quiz | `1`–`4` | Choose multiple-choice option |
| Lesson / Quiz | `Enter` | Check answer / Continue |
| Lesson / Quiz | `Esc` | Prompt to exit session |
| Practice Studio | `Space` | Flip active flashcard |

---

## License

MIT License — see [`LICENSE`](LICENSE). Voice models downloaded from `rhasspy/piper-voices` retain their respective model card licenses.