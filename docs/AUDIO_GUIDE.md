# Audio Guide — Piper Neural Persian TTS

See also [`docs/AUDIO.md`](AUDIO.md) for the complete `fa_IR` voice license table.

## Playback Hierarchy

1. **Offline Cache API / Bundled Piper MP3** (`www/audio/<voiceSlug>-<sha1_12>.mp3`)
2. **Capacitor Android `NativeTTSPlugin`** (`fa-IR`, falling back to `fa` locale if installed)
3. **Browser `speechSynthesis`** (`fa-IR` / `fa` voice)

## Key Features in `www/js/services/audio.js`

- **Single source of truth:** Uses `spokenFormForTTS()` and `LETTER_NAMES` from `www/js/domain/persian-text.js` in both runtime and `scripts/build-audio.mjs`.
- **Retryable manifest loading:** Failed offline fetches of `audio/manifest.json` are not permanently cached in memory.
- **Partial download recovery:** `downloadAudioPack()` checks Cache API for already-saved clips, rejects HTML fallback responses, skips marking a pack complete on failure, and resumes cleanly when retried.
- **Playback controls:** Supports speed selection (`0.75×`–`1.15×`), slow replay (`0.7×`), repeat playback (`×2`), and monotonic playback token cancellation.
- **Stale clip cleanup:** `pruneStaleAudioCache()` deletes obsolete voice MP3s when `audioVersion` changes.

## Regenerating Audio (Explicit Only)

Ordinary builds do **not** regenerate audio. To synthesize after content edits:

```bash
sudo apt-get install -y ffmpeg
python3 -m pip install piper-tts
npm run build:audio
npm run validate:audio
```
