# FarsiFlow Audio Guide — Piper Neural Persian TTS

FarsiFlow ships offline-ready Persian pronunciation synthesized with **Piper TTS** (`fa_IR-ganji_adabi-medium` by default), with device Text-to-Speech used only as a fallback when no audio clip is available.

- **No cloud API keys required.**
- **No robotic `espeak-ng` fallback in CI** — builds fail if any item is missing.
- **Versioned filenames** — every MP3 is named `<voiceSlug>-<sha1_12>.mp3`, hashing both the voice ID and text so voice changes never collide with old cached clips.
- **Automatic stale cache cleanup** — `www/js/audio.js` compares cached MP3s in `farsiflow-audio-v1` against `manifest.json` on load and deletes stale files.
- **Per-level offline packs** — `manifest.json` lists files by pack (`script`, `0`–`5`) so web users download only what they need.

## Build-Time Synthesis

```bash
sudo apt-get install -y ffmpeg
python3 -m pip install piper-tts

npm run build:audio
npm run validate:audio
```

## Available `fa_IR` Voices & Verified Licenses

Licenses checked directly against each model's `MODEL_CARD` in [`rhasspy/piper-voices`](https://huggingface.co/rhasspy/piper-voices/tree/main/fa/fa_IR):

| Voice ID | Dataset License | Source / Credit | Notes |
| :--- | :--- | :--- | :--- |
| `fa_IR-ganji_adabi-medium` *(default)* | **CC0** | `https://tts.datacula.com/` (fine-tuned from `ganji`) | Balanced standard/literary pace |
| `fa_IR-ganji-medium` | **CC0** | `https://tts.datacula.com/` (fine-tuned from `amir`) | Slightly slower on bare letters |
| `fa_IR-amir-medium` | **CC0** | `https://datacula.com/tts-databases` (fine-tuned from `rdh`, CC0) | Faster conversational delivery |
| `fa_IR-reza_ibrahim-medium` | **CC0** | RezaHedayatfar & IbrahimWalk datasets; trained by Ali Mahmoudi (`@mah92`) | Slowest on sentences & poetry |
| `fa_IR-gyro-medium` | **See URL** *(not CC0 in card)* | `https://github.com/gyroing` | Verify license before commercial use |

Switch voices via environment variable:

```bash
PIPER_VOICE=fa_IR-ganji-medium npm run build:audio
```

Or select a voice manually in GitHub Actions via `workflow_dispatch` on **Build FarsiFlow Android**.
