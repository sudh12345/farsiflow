# FarsiFlow Audio Guide — Piper Neural Persian TTS

FarsiFlow ships offline-ready Persian pronunciation synthesized with **Piper TTS** (`fa_IR-ganji_adabi-medium` by default), with device Text-to-Speech used only as a fallback when no audio clip is available.

- **No cloud API keys required.**
- **No robotic `espeak-ng` fallback in CI** — builds fail if any item is missing.
- **Per-level offline packs** — `scripts/build-audio.mjs` emits `packs` inside `www/audio/manifest.json` so web users can download only the levels they need for offline study.

---

## Build-Time Synthesis

```bash
sudo apt-get install -y ffmpeg
python3 -m pip install piper-tts

npm run build:audio
npm run validate:audio
```

Available official `rhasspy/piper-voices` Persian models:

| Voice ID | Notes |
| :--- | :--- |
| `fa_IR-ganji_adabi-medium` | Default. Measured standard/literary Persian diction |
| `fa_IR-ganji-medium` | Calm, steady pacing on single letters and words |
| `fa_IR-amir-medium` | Faster conversational delivery |
| `fa_IR-gyro-medium` | Fastest delivery; compact pauses |
| `fa_IR-reza_ibrahim-medium` | Slowest on full sentences and classical poetry |

Switch voices via environment variable:

```bash
PIPER_VOICE=fa_IR-ganji-medium npm run build:audio
```

Or select a voice manually in GitHub Actions via `workflow_dispatch` on **Build FarsiFlow Android**.
