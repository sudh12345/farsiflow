#!/usr/bin/env python3
"""
Fast batched Piper TTS synthesizer for Persian (fa_IR).

Loads the ONNX voice model once into memory and synthesizes all requested
items from a JSON manifest file into WAV files.

Usage:
  python3 scripts/piper-batch.py --jobs jobs.json --voice fa_IR-ganji_adabi-medium --cache-dir .cache/piper
"""

import argparse
import json
import os
import sys
import urllib.request
import wave
from pathlib import Path

VOICES = {
    "fa_IR-ganji_adabi-medium": {
        "base": "https://huggingface.co/rhasspy/piper-voices/resolve/main/fa/fa_IR/ganji_adabi/medium",
        "onnx": "fa_IR-ganji_adabi-medium.onnx",
        "json": "fa_IR-ganji_adabi-medium.onnx.json",
    },
    "fa_IR-ganji-medium": {
        "base": "https://huggingface.co/rhasspy/piper-voices/resolve/main/fa/fa_IR/ganji/medium",
        "onnx": "fa_IR-ganji-medium.onnx",
        "json": "fa_IR-ganji-medium.onnx.json",
    },
    "fa_IR-amir-medium": {
        "base": "https://huggingface.co/rhasspy/piper-voices/resolve/main/fa/fa_IR/amir/medium",
        "onnx": "fa_IR-amir-medium.onnx",
        "json": "fa_IR-amir-medium.onnx.json",
    },
    "fa_IR-gyro-medium": {
        "base": "https://huggingface.co/rhasspy/piper-voices/resolve/main/fa/fa_IR/gyro/medium",
        "onnx": "fa_IR-gyro-medium.onnx",
        "json": "fa_IR-gyro-medium.onnx.json",
    },
    "fa_IR-reza_ibrahim-medium": {
        "base": "https://huggingface.co/rhasspy/piper-voices/resolve/main/fa/fa_IR/reza_ibrahim/medium",
        "onnx": "fa_IR-reza_ibrahim-medium.onnx",
        "json": "fa_IR-reza_ibrahim-medium.onnx.json",
    },
}


def download_file(url: str, dest: Path) -> None:
    tmp = dest.with_suffix(dest.suffix + ".part")
    print(f"[piper] Downloading {dest.name} ...", flush=True)
    req = urllib.request.Request(url, headers={"User-Agent": "FarsiFlow-AudioBuilder/2.1"})
    with urllib.request.urlopen(req, timeout=180) as resp, open(tmp, "wb") as out:
        while True:
            chunk = resp.read(1024 * 256)
            if not chunk:
                break
            out.write(chunk)
    os.replace(tmp, dest)


def ensure_voice(voice_name: str, cache_dir: Path) -> tuple[Path, Path]:
    if voice_name not in VOICES:
        available = ", ".join(sorted(VOICES.keys()))
        raise SystemExit(f"[piper] Unknown voice '{voice_name}'. Available: {available}")

    cache_dir.mkdir(parents=True, exist_ok=True)
    meta = VOICES[voice_name]
    onnx_path = cache_dir / meta["onnx"]
    json_path = cache_dir / meta["json"]

    if not onnx_path.exists() or onnx_path.stat().st_size < 1_000_000:
        download_file(f"{meta['base']}/{meta['onnx']}", onnx_path)
    if not json_path.exists() or json_path.stat().st_size < 100:
        download_file(f"{meta['base']}/{meta['json']}", json_path)

    return onnx_path, json_path


def synthesize_batch(voice, jobs: list[dict], length_scale: float) -> tuple[int, list[dict]]:
    ok = 0
    failed = []

    try:
        from piper.config import SynthesisConfig
        syn_cfg = SynthesisConfig(length_scale=length_scale)
    except Exception:
        syn_cfg = None

    total = len(jobs)
    for idx, job in enumerate(jobs, start=1):
        text = (job.get("spoken") or job.get("text") or "").strip()
        wav_path = Path(job["wav"])
        wav_path.parent.mkdir(parents=True, exist_ok=True)

        if not text:
            failed.append({"text": job.get("text", ""), "error": "empty text"})
            continue

        try:
            with wave.open(str(wav_path), "wb") as wf:
                if syn_cfg is not None:
                    voice.synthesize_wav(text, wf, syn_config=syn_cfg)
                else:
                    voice.synthesize_wav(text, wf)
            if wav_path.exists() and wav_path.stat().st_size > 120:
                ok += 1
            else:
                failed.append({"text": job.get("text", ""), "error": "empty wav"})
        except Exception as exc:
            try:
                with wave.open(str(wav_path), "wb") as wf:
                    voice.synthesize(text, wf, length_scale=length_scale)
                if wav_path.exists() and wav_path.stat().st_size > 120:
                    ok += 1
                else:
                    failed.append({"text": job.get("text", ""), "error": str(exc)})
            except Exception as exc2:
                failed.append({"text": job.get("text", ""), "error": f"{exc}; fallback: {exc2}"})

        if idx % 50 == 0 or idx == total:
            print(f"[piper] Progress: {idx}/{total} (ok={ok}, failed={len(failed)})", flush=True)

    return ok, failed


def main() -> int:
    parser = argparse.ArgumentParser(description="Batch synthesize Persian audio with Piper TTS.")
    parser.add_argument("--jobs", required=True, help="Path to JSON file containing list of synthesis jobs.")
    parser.add_argument("--voice", default=os.environ.get("PIPER_VOICE", "fa_IR-ganji_adabi-medium"))
    parser.add_argument("--cache-dir", default=".cache/piper")
    parser.add_argument("--length-scale", type=float, default=float(os.environ.get("PIPER_LENGTH_SCALE", "1.08")))
    parser.add_argument("--report", help="Optional path to write JSON report.")
    args = parser.parse_args()

    try:
        from piper import PiperVoice
    except ImportError as exc:
        print(f"[piper] piper-tts is not installed: {exc}", file=sys.stderr)
        return 2

    onnx_path, json_path = ensure_voice(args.voice, Path(args.cache_dir))
    print(f"[piper] Loading voice {args.voice} ...", flush=True)
    voice = PiperVoice.load(str(onnx_path), config_path=str(json_path))

    with open(args.jobs, "r", encoding="utf-8") as f:
        jobs = json.load(f)

    ok, failed = synthesize_batch(voice, jobs, args.length_scale)
    report = {"voice": args.voice, "total": len(jobs), "ok": ok, "failed": failed}

    if args.report:
        with open(args.report, "w", encoding="utf-8") as f:
            json.dump(report, f, ensure_ascii=False, indent=2)

    print(f"[piper] Done: {ok}/{len(jobs)} synthesized with {args.voice}", flush=True)
    return 0 if ok == len(jobs) and len(jobs) > 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())
