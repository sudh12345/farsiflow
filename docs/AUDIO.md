# FarsiFlow Audio Guide — Gemini TTS & Piper TTS

Legacy free endpoints such as unofficial Google Translate TTS routinely rate-limit or return HTTP 403/429 in CI and browsers, which previously forced robotic `espeak-ng` audio. FarsiFlow v2 replaces that with a **two-tier neural speech pipeline**:

1. **Primary — Gemini 3.8 Flash TTS** (studio-grade Iranian Persian with style metadata)
2. **Offline Neural — Piper TTS** (local ONNX neural Persian voice, zero API key required)
3. **Optional Emergency Fallback — `espeak-ng`** (only when explicitly enabled via `--allow-espeak`)

---

## Build-Time Synthesis (`scripts/build-audio.mjs`)

The script reads `www/data/curriculum.json` and `www/data/alphabet.json` directly, caches synthesized MP3s inside `.cache/audio/`, and writes `www/audio/manifest.json` (v2 format with per-item engine attribution).

### Option A — Piper Neural Persian (Free & Offline)

No API key is required. `scripts/piper-batch.py` loads the ONNX voice model **once** into memory and synthesizes all ~964 items rapidly.

```bash
sudo apt-get install -y ffmpeg
python3 -m pip install piper-tts

npm run build:audio:piper
```

Available official `rhasspy/piper-voices` Persian models:

| Voice ID | Notes |
| :--- | :--- |
| `fa_IR-ganji_adabi-medium` | Default. Clear, well-articulated standard/literary Persian |
| `fa_IR-amir-medium` | Natural conversational Persian voice |
| `fa_IR-gyro-medium` | Warm male Persian voice |

Switch voices via environment variable:

```bash
PIPER_VOICE=fa_IR-amir-medium npm run build:audio:piper
```

### Option B — Gemini 3.8 Flash TTS (Studio Quality)

Both `gemini-3.8-flash-tts` and `gemini-3.8-flash-lite-tts` officially support **Iranian Persian** via the `v1beta/interactions` endpoint.

```bash
export GEMINI_API_KEY="your-google-ai-studio-key"
npm run build:audio:gemini
```

Optional overrides:

| Variable | Default | Options |
| :--- | :--- | :--- |
| `GEMINI_TTS_MODEL` | `gemini-3.8-flash-tts` | `gemini-3.8-flash-tts`, `gemini-3.8-flash-lite-tts` |
| `GEMINI_TTS_VOICE` | `Kore` | `Kore`, `Sulafat`, `Puck`, `Charon`, `Aoede`, `Iapetus`, `Despina`, etc. |

### Option C — Hybrid `auto` Mode (Default in CI)

```bash
npm run build:audio
```

- Uses **Gemini TTS** first if `GEMINI_API_KEY` is set.
- Any item that hits quota or fails automatically falls back to **Piper neural Persian** (never silently shipping robotic audio unless `--allow-espeak` is explicitly passed).
- Unchanged cached items in `.cache/audio/` are reused so you never waste quota re-synthesizing unchanged words.

---

## GitHub Actions Secret Setup

To build APKs with studio Gemini voices automatically:

1. Open your repository on GitHub → **Settings → Secrets and variables → Actions**.
2. Click **New repository secret**.
3. Name: `GEMINI_API_KEY`, Value: your Google AI Studio API key.
4. Re-run **Build FarsiFlow APK** (or push to `main`).

If you leave `GEMINI_API_KEY` unset, CI automatically synthesizes the full audio pack using **Piper neural Persian TTS** and caches both `.cache/piper` and `.cache/audio`.

---

## In-App Live Gemini TTS (Optional)

Users can also open **Settings → Voice & Audio Engine** inside FarsiFlow to:

- View exact bundled offline counts (`Bundled Gemini`, `Bundled Piper`, `Offline Ready`).
- Change default playback speed (`0.75×` – `1.15×`) or tap **`0.7×`** on any word/sentence for slow tutor replay.
- Optionally enter their own Gemini API key locally (`localStorage` only; excluded from JSON backups). Synthesized clips are cached permanently in **IndexedDB** for instant offline replay.
- Play back via Android's `NativeTTSPlugin` or browser `speechSynthesis` (`fa-IR`) if no bundled pack is present.
