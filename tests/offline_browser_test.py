#!/usr/bin/env python3
"""
End-to-end browser tests for FarsiFlow offline support and atomic SW updates.

Verifies:
  1. Every file in www/ (excluding sw.js, audio/, dotfiles) is in sw.js PRECACHE_URLS.
  2. Load once online -> download audio pack -> go offline -> reload -> open lesson
     -> play downloaded audio from blob: URL (via AUDIO_CACHE).
  3. audio/manifest.json is available offline after one visit and across SW updates.
  4. No background refresh writes into the active build's shell cache.
  5. Partial SW install failure (HTTP 500 on one precached file) never replaces a
     working build and cleans up the partial cache.
  6. Updating Build 1 -> Build 2 (even with max-age=86400 HTTP caching) uses
     cache: 'reload' to serve 100% Build 2 offline with zero mixed files, deletes
     old shell cache, and preserves AUDIO_CACHE (manifest + MP3).
"""

import functools
import http.server
import json
import os
import re
import shutil
import subprocess
import tempfile
import threading
import time
import urllib.parse
from pathlib import Path

from playwright.sync_api import sync_playwright

REPO_ROOT = Path(__file__).resolve().parent.parent
WWW_SRC = REPO_ROOT / "www"
STAMP_SCRIPT = REPO_ROOT / "scripts" / "stamp-sw.mjs"

# Minimal valid silent MPEG-1 Layer 3 frame (fallback if ffmpeg isn't available)
def make_test_mp3(dest: Path) -> None:
    if shutil.which("ffmpeg"):
        subprocess.run(
            [
                "ffmpeg", "-y", "-loglevel", "error",
                "-f", "lavfi", "-i", "anullsrc=r=24000:cl=mono",
                "-t", "0.25", "-b:a", "32k", str(dest),
            ],
            check=True,
        )
        return
    # Valid 1-frame silent MP3 header + padding (104 bytes * 8 frames)
    frame = bytes([0xFF, 0xFB, 0x10, 0xC4]) + bytes(100)
    dest.write_bytes(frame * 8)


def parse_sw_metadata(sw_path: Path) -> tuple[str, list[str]]:
    src = sw_path.read_text("utf-8")
    m_cache = re.search(r"const SHELL_CACHE = '([^']+)';", src)
    m_urls = re.search(r"const PRECACHE_URLS = \[([\s\S]*?)\];", src)
    assert m_cache, f"Missing SHELL_CACHE in {sw_path}"
    assert m_urls, f"Missing PRECACHE_URLS in {sw_path}"
    urls = re.findall(r"'([^']+)'", m_urls.group(1))
    return m_cache.group(1), urls


def collect_expected_shell_urls(www_dir: Path) -> list[str]:
    rels: list[str] = []
    for root, dirs, files in os.walk(www_dir):
        root_path = Path(root)
        dirs[:] = sorted(d for d in dirs if not d.startswith(".") and not (root_path == www_dir and d == "audio"))
        for fname in sorted(files):
            if fname.startswith("."):
                continue
            if root_path == www_dir and fname == "sw.js":
                continue
            rel = (root_path / fname).relative_to(www_dir).as_posix()
            rels.append(f"./{rel}")
    return ["./"] + sorted(rels)


def ensure_audio_pack(www_dir: Path) -> tuple[str, str, str]:
    """
    Ensure www_dir/audio/manifest.json has a downloadable pack covering an item
    in the very first lesson. Returns (pack_key, item_fa, mp3_filename).
    """
    curriculum = json.loads((www_dir / "data" / "curriculum.json").read_text("utf-8"))
    first_unit = curriculum["units"][0]
    first_item = first_unit["words"][0]["fa"]
    pack_key = str(first_unit["level"])

    audio_dir = www_dir / "audio"
    manifest_path = audio_dir / "manifest.json"
    if manifest_path.exists():
        manifest = json.loads(manifest_path.read_text("utf-8"))
        entry = manifest.get("items", {}).get(first_item)
        if entry and entry.get("file") and (audio_dir / entry["file"]).exists():
            # Verify the pack actually contains this file
            for pk, files in (manifest.get("packs") or {}).items():
                if entry["file"] in files:
                    return str(pk), first_item, entry["file"]

    # Local checkout without built audio pack: synthesize a single valid MP3 clip.
    audio_dir.mkdir(parents=True, exist_ok=True)
    mp3_name = "test_voice-000000000001.mp3"
    make_test_mp3(audio_dir / mp3_name)
    manifest = {
        "version": 2,
        "audioVersion": "test_voice",
        "generatedAt": "2026-01-01T00:00:00Z",
        "total": 1,
        "bundled": 1,
        "providers": {"piper": 1},
        "models": {"piper": "test_voice"},
        "packs": {pack_key: [mp3_name]},
        "items": {
            first_item: {"file": mp3_name, "engine": "piper", "voice": "test_voice"}
        },
    }
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), "utf-8")
    return pack_key, first_item, mp3_name


MIME = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".mjs": "text/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".webmanifest": "application/manifest+json; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".webp": "image/webp",
    ".mp3": "audio/mpeg",
    ".wav": "audio/wav",
    ".woff2": "font/woff2",
}


class TestServerState:
    def __init__(self, doc_root: Path):
        self.doc_root = doc_root
        self.lock = threading.Lock()
        self.offline = False
        self.fail_paths: set[str] = set()
        self.cache_control_default = "public, max-age=86400"
        self.requests: list[tuple[str, str]] = []

    def reset_log(self):
        with self.lock:
            self.requests.clear()


def make_handler(state: TestServerState):
    class Handler(http.server.BaseHTTPRequestHandler):
        def log_message(self, format, *args):  # noqa: A002
            pass

        def _send(self, status: int, body: bytes, content_type: str = "text/plain; charset=utf-8", cache_control: str = "no-store"):
            try:
                self.send_response(status)
                self.send_header("Content-Type", content_type)
                self.send_header("Content-Length", str(len(body)))
                self.send_header("Cache-Control", cache_control)
                self.end_headers()
                self.wfile.write(body)
            except (BrokenPipeError, ConnectionResetError):
                pass

        def do_GET(self):
            parsed = urllib.parse.urlsplit(self.path)
            req_path = urllib.parse.unquote(parsed.path)
            with state.lock:
                state.requests.append((req_path, self.headers.get("Cache-Control", "")))
                if state.offline:
                    self._send(503, b"Offline")
                    return
                if req_path in state.fail_paths:
                    self._send(500, b"Injected 500 error")
                    return
                doc_root = state.doc_root
                cc_default = state.cache_control_default

            rel = req_path.lstrip("/") or "index.html"
            target = (doc_root / rel).resolve()
            if not str(target).startswith(str(doc_root.resolve())) or not target.is_file():
                self._send(404, b"Not found")
                return

            data = target.read_bytes()
            cc = "no-cache" if rel == "sw.js" else cc_default
            self._send(200, data, MIME.get(target.suffix.lower(), "application/octet-stream"), cc)

    return Handler


def run_stamp(work_dir: Path) -> None:
    subprocess.run(["node", str(STAMP_SCRIPT)], cwd=str(work_dir), check=True)


def wait_for_controller(page) -> None:
    page.wait_for_function("() => navigator.serviceWorker.controller !== null", timeout=15000)


def main() -> None:
    with tempfile.TemporaryDirectory(prefix="farsiflow-offline-test-") as tmp:
        tmp_path = Path(tmp)
        work_dir = tmp_path / "site"
        www_dir = work_dir / "www"
        shutil.copytree(WWW_SRC, www_dir)

        pack_key, first_item, mp3_name = ensure_audio_pack(www_dir)
        run_stamp(work_dir)

        build1_cache, precache_urls = parse_sw_metadata(www_dir / "sw.js")
        expected_urls = collect_expected_shell_urls(www_dir)
        assert precache_urls == expected_urls, (
            f"PRECACHE_URLS mismatch!\nMissing: {set(expected_urls) - set(precache_urls)}\n"
            f"Extra: {set(precache_urls) - set(expected_urls)}"
        )
        assert "./js/back.js" in precache_urls, "./js/back.js missing from PRECACHE_URLS"
        assert any(u.startswith("./fonts/") and u.endswith(".woff2") for u in precache_urls), "fonts missing from PRECACHE_URLS"
        print(f"[PASS] Precached list matches www/ ({len(precache_urls)} URLs, cache={build1_cache})")

        state = TestServerState(www_dir)
        server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), make_handler(state))
        port = server.server_address[1]
        base_url = f"http://127.0.0.1:{port}/"
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()

        try:
            with sync_playwright() as p:
                browser = p.chromium.launch()
                context = browser.new_context(viewport={"width": 390, "height": 844})

                # Record Audio.play() calls and speechSynthesis fallbacks across reloads
                context.add_init_script("""
                  window.__playedAudio = [];
                  window.__ttsFallback = [];
                  const origPlay = HTMLMediaElement.prototype.play;
                  HTMLMediaElement.prototype.play = function () {
                    window.__playedAudio.push({ src: this.src || '', currentSrc: this.currentSrc || '' });
                    return origPlay.apply(this, arguments).catch(() => Promise.resolve());
                  };
                  if (window.speechSynthesis && window.speechSynthesis.speak) {
                    const origSpeak = window.speechSynthesis.speak.bind(window.speechSynthesis);
                    window.speechSynthesis.speak = function (u) {
                      window.__ttsFallback.push(u?.text || '');
                      return origSpeak(u);
                    };
                  }
                """)

                page = context.new_page()
                page_errors: list[str] = []
                page.on("pageerror", lambda err: page_errors.append(str(err)))

                # --- 1. Single online visit ---
                page.goto(base_url, wait_until="networkidle")
                page.wait_for_selector(".hero-card", timeout=10000)
                wait_for_controller(page)

                cache_info = page.evaluate("""async (expectedCache) => {
                  const keys = await caches.keys();
                  const shell = await caches.open(expectedCache);
                  const shellUrls = (await shell.keys()).map(r => new URL(r.url).pathname);
                  const audio = await caches.open('farsiflow-audio-v1');
                  const audioUrls = (await audio.keys()).map(r => new URL(r.url).pathname);
                  return { keys, shellUrls, audioUrls };
                }""", build1_cache)
                assert build1_cache in cache_info["keys"], f"Build 1 cache missing: {cache_info['keys']}"
                assert "/js/back.js" in cache_info["shellUrls"], "js/back.js not cached"
                assert any(u.startswith("/fonts/") for u in cache_info["shellUrls"]), "Fonts not cached"
                assert "/audio/manifest.json" in cache_info["audioUrls"], (
                    f"audio/manifest.json not in AUDIO_CACHE after first visit: {cache_info['audioUrls']}"
                )
                print("[PASS] First visit cached full app shell (incl. js/back.js & fonts) + audio/manifest.json")

                # Dismiss onboarding & download the audio pack covering lesson 1
                skip_btn = page.locator('[data-act="onboard-skip"]')
                if skip_btn.count():
                    skip_btn.click()

                page.locator('#bottom-nav [data-tab="settings"]').click()
                dl_btn = page.locator(f'[data-act="pack-download"][data-pack="{pack_key}"]')
                dl_btn.wait_for(state="visible", timeout=5000)
                dl_btn.click()
                page.locator(f'[data-act="pack-remove"][data-pack="{pack_key}"]').wait_for(state="visible", timeout=30000)
                page.locator('#bottom-nav [data-tab="learn"]').click()
                page.wait_for_selector(".hero-card", timeout=5000)

                has_mp3 = page.evaluate(
                    """async (fname) => {
                      const audio = await caches.open('farsiflow-audio-v1');
                      const keys = (await audio.keys()).map(r => new URL(r.url).pathname);
                      return keys.includes('/audio/' + fname);
                    }""",
                    mp3_name,
                )
                assert has_mp3, f"Downloaded MP3 {mp3_name} missing from AUDIO_CACHE"
                print(f"[PASS] Downloaded audio pack '{pack_key}' ({mp3_name}) into AUDIO_CACHE")

                # --- 2. Go offline, reload, open lesson, play downloaded audio ---
                with state.lock:
                    state.offline = True
                context.set_offline(True)

                page.reload(wait_until="load")
                page.wait_for_selector(".hero-card", timeout=10000)
                assert not page_errors, f"Page errors on offline reload: {page_errors}"

                loaded_fonts = page.evaluate("""async () => {
                  await document.fonts.ready;
                  return [...new Set([...document.fonts].filter(f => f.status === 'loaded').map(f => f.family.replace(/['"]/g, '')))];
                }""")
                for fam in ("Fraunces", "Plus Jakarta Sans", "Vazirmatn"):
                    assert fam in loaded_fonts, f"Font '{fam}' failed to load offline (loaded={loaded_fonts})"

                manifest_offline = page.evaluate("""async () => {
                  const res = await fetch('audio/manifest.json', { cache: 'no-cache' });
                  return { ok: res.ok, status: res.status, json: await res.json() };
                }""")
                assert manifest_offline["ok"] and manifest_offline["json"]["version"] == 2, (
                    f"audio/manifest.json failed offline: {manifest_offline}"
                )

                # Open first lesson and play audio for our downloaded item
                page.locator('[data-act="start-lesson"]').first.click()
                page.wait_for_selector("#lesson:not(.hidden) .teach-row", timeout=10000)
                page.evaluate("() => { window.__playedAudio = []; window.__ttsFallback = []; }")

                speaker = page.locator(f'#lesson [data-act="say-text"][data-fa="{first_item}"]').first
                speaker.click()
                page.wait_for_function("() => window.__playedAudio.length > 0", timeout=5000)
                played = page.evaluate("() => ({ audio: window.__playedAudio, tts: window.__ttsFallback })")
                assert played["audio"][0]["src"].startswith("blob:"), (
                    f"Expected offline audio to play from blob: cache URL, got {played}"
                )
                assert not played["tts"], f"Unexpected TTS fallback offline: {played['tts']}"
                assert "isn't available offline" not in page.locator("#toast-root").inner_text()

                # Navigate to about.html offline as well
                page.goto(f"{base_url}about.html", wait_until="load")
                assert "About" in page.title()
                page.goto(base_url, wait_until="load")
                page.wait_for_selector(".hero-card", timeout=10000)
                print("[PASS] Offline reload, audio/manifest.json, about.html, lesson open, and blob: MP3 playback succeeded")

                # --- 3. Verify no background refresh writes into active shell cache ---
                context.set_offline(False)
                with state.lock:
                    state.offline = False
                state.reset_log()

                orig_ref = (www_dir / "data" / "reference.json").read_text("utf-8")
                # Replace cleanly with valid JSON marker
                ref_obj = json.loads(orig_ref)
                ref_obj["__stale_test"] = "server-mutated"
                (www_dir / "data" / "reference.json").write_text(json.dumps(ref_obj), "utf-8")

                fetched_ref = page.evaluate("() => fetch('./data/reference.json').then(r => r.json())")
                assert "__stale_test" not in fetched_ref, "Active shell served mutated server file instead of its own cache!"
                time.sleep(0.3)
                with state.lock:
                    ref_reqs = [p for p, _ in state.requests if p == "/data/reference.json"]
                assert not ref_reqs, f"Background refresh unexpectedly requested /data/reference.json: {ref_reqs}"

                # Double-check the cached copy itself wasn't overwritten
                cached_ref = page.evaluate(
                    """async (c) => (await (await caches.open(c)).match('./data/reference.json')).json()""",
                    build1_cache,
                )
                assert "__stale_test" not in cached_ref, "Background refresh polluted active build cache!"
                (www_dir / "data" / "reference.json").write_text(orig_ref, "utf-8")
                print("[PASS] No background refresh writes into active build shell cache")

                # --- 4. Prepare Build 2 and test partial install failure ---
                index_html = (www_dir / "index.html").read_text("utf-8")
                (www_dir / "index.html").write_text(
                    index_html.replace(
                        "<title>FarsiFlow — Learn Persian (A1–C2)</title>",
                        "<title>FarsiFlow — Build 2</title>\n  <meta name=\"ff-build\" content=\"build-2\">",
                    ),
                    "utf-8",
                )
                app_js = (www_dir / "js" / "app.js").read_text("utf-8")
                (www_dir / "js" / "app.js").write_text(
                    "window.__FF_BUILD__ = 'build-2';\n" + app_js,
                    "utf-8",
                )
                run_stamp(work_dir)
                build2_cache, _ = parse_sw_metadata(www_dir / "sw.js")
                assert build2_cache != build1_cache, "Build 2 cache hash should differ from Build 1"

                # Inject HTTP 500 on ./js/back.js so Build 2 install MUST fail
                with state.lock:
                    state.fail_paths.add("/js/back.js")

                update_result = page.evaluate("""async () => {
                  const reg = await navigator.serviceWorker.getRegistration();
                  await reg.update();
                  // Wait for installing worker to fail & turn redundant
                  await new Promise((resolve) => {
                    const sw = reg.installing;
                    if (!sw) return setTimeout(resolve, 500);
                    sw.addEventListener('statechange', () => {
                      if (sw.state === 'redundant' || sw.state === 'activated') resolve();
                    });
                    setTimeout(resolve, 5000);
                  });
                  const keys = await caches.keys();
                  return {
                    keys,
                    activeState: reg.active?.state,
                    hasWaiting: !!reg.waiting
                  };
                }""")
                assert not update_result["hasWaiting"], f"Failed Build 2 should not be waiting: {update_result}"
                assert build1_cache in update_result["keys"], f"Build 1 cache was lost on failed update: {update_result}"
                assert build2_cache not in update_result["keys"], (
                    f"Partial Build 2 cache was left behind: {update_result}"
                )

                with state.lock:
                    state.offline = True
                context.set_offline(True)
                page.reload(wait_until="load")
                page.wait_for_selector(".hero-card", timeout=10000)
                build_state = page.evaluate("() => ({ htmlBuild: document.querySelector('meta[name=\"ff-build\"]')?.content || null, marker: window.__FF_BUILD__ || null })")
                assert build_state["htmlBuild"] is None, f"Partial install leaked Build 2 HTML: {build_state}"
                assert build_state["marker"] is None, f"Partial install leaked Build 2 JS: {build_state}"
                print(f"[PASS] Failed Build 2 install rejected cleanly; Build 1 ({build1_cache}) intact offline")

                # --- 5. Clean update Build 1 -> Build 2 (with max-age=86400 HTTP cache!) ---
                with state.lock:
                    state.fail_paths.clear()
                    state.offline = False
                context.set_offline(False)

                page.evaluate("""async (expectedV2) => {
                  const reg = await navigator.serviceWorker.getRegistration();
                  await reg.update();
                  await new Promise((resolve, reject) => {
                    const timer = setTimeout(() => reject(new Error('SW v2 did not activate')), 10000);
                    const check = async () => {
                      const keys = await caches.keys();
                      if (keys.includes(expectedV2) && !keys.some(k => k.startsWith('farsiflow-shell-') && k !== expectedV2)) {
                        clearTimeout(timer);
                        resolve();
                      } else {
                        setTimeout(check, 50);
                      }
                    };
                    check();
                  });
                }""", build2_cache)

                after_update = page.evaluate("""async () => {
                  const keys = await caches.keys();
                  const audio = await caches.open('farsiflow-audio-v1');
                  const audioUrls = (await audio.keys()).map(r => new URL(r.url).pathname);
                  return { keys, audioUrls };
                }""")
                assert build2_cache in after_update["keys"], f"Build 2 cache missing: {after_update}"
                assert build1_cache not in after_update["keys"], f"Old Build 1 cache was not deleted: {after_update}"
                assert "/audio/manifest.json" in after_update["audioUrls"], "audio/manifest.json lost on SW update!"
                assert f"/audio/{mp3_name}" in after_update["audioUrls"], "Downloaded MP3 lost on SW update!"

                # Go offline and reload into Build 2
                with state.lock:
                    state.offline = True
                context.set_offline(True)
                page.reload(wait_until="load")
                page.wait_for_selector(".hero-card", timeout=10000)

                v2_state = page.evaluate("() => ({ htmlBuild: document.querySelector('meta[name=\"ff-build\"]')?.content || null, marker: window.__FF_BUILD__ || null })")
                assert v2_state["htmlBuild"] == "build-2", f"Expected Build 2 HTML marker offline, got {v2_state}"
                assert v2_state["marker"] == "build-2", f"Expected Build 2 JS offline (no stale max-age mix), got {v2_state}"

                # Verify Offline Diagnostics panel displays active cache version & audio count offline
                page.locator('#bottom-nav [data-tab="settings"]').click()
                page.locator('#diag-details summary').click()
                page.locator('#offline-diagnostics-body .diag-grid').wait_for(state="visible", timeout=5000)
                diag_text = page.locator('#offline-diagnostics-body').inner_text()
                assert build2_cache in diag_text, f"Diagnostics missing Build 2 cache version {build2_cache}: {diag_text}"
                assert "MP3 clips" in diag_text, f"Diagnostics missing saved audio count: {diag_text}"
                page.locator('#bottom-nav [data-tab="learn"]').click()
                page.wait_for_selector(".hero-card", timeout=5000)

                manifest_v2_offline = page.evaluate("() => fetch('audio/manifest.json', { cache: 'no-cache' }).then(r => r.json())")
                assert manifest_v2_offline["version"] == 2

                # Play downloaded MP3 offline in Build 2
                page.locator('[data-act="start-lesson"]').first.click()
                page.wait_for_selector("#lesson:not(.hidden) .teach-row", timeout=10000)
                page.evaluate("() => { window.__playedAudio = []; window.__ttsFallback = []; }")
                page.locator(f'#lesson [data-act="say-text"][data-fa="{first_item}"]').first.click()
                page.wait_for_function("() => window.__playedAudio.length > 0", timeout=5000)
                played_v2 = page.evaluate("() => ({ audio: window.__playedAudio, tts: window.__ttsFallback })")
                assert played_v2["audio"][0]["src"].startswith("blob:"), f"Build 2 offline audio failed: {played_v2}"
                assert not played_v2["tts"], f"Build 2 used TTS fallback offline: {played_v2}"
                assert not page_errors, f"Page errors during test: {page_errors}"

                print(f"[PASS] Clean update {build1_cache} -> {build2_cache} succeeded offline with zero mixed files and persistent audio cache")
                browser.close()
        finally:
            server.shutdown()


if __name__ == "__main__":
    main()
