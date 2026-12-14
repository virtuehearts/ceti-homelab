#!/usr/bin/env python3
"""
Mission CETI: Keeping Jero's Plants Alive — local launcher.

Serves the Window Herb Lab simulation (web/plantlab) on localhost and
opens it in your default web browser. Everything runs locally:

  * the greenhouse simulation (3 racks x 3 herbs, Toronto winter weather)
  * Mya, the custodian (Qwen3.5-0.8B in-browser via WebGPU/WASM, with a
    deterministic rule custodian fallback)
  * the Mya-03 voice (pre-rendered clips in web/plantlab/audio)
  * the sound engine (six-mood analog synth + EMU8000 sample synthesis)
  * the regula_core identity + signed action chain (ceti-node compatible)

The only network use is the optional one-time Qwen model download from
Hugging Face / the transformers.js CDN. No account, no cloud app, no
telemetry. The simulation itself works fully offline after first load.

Usage:
    python3 run_local.py              # serve on http://127.0.0.1:8765
    python3 run_local.py --port 9000
    python3 run_local.py --no-browser # just serve, open the URL yourself

Requires Python 3.8+ (standard library only).
"""

import argparse
import functools
import http.server
import os
import socketserver
import sys
import webbrowser

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "web", "plantlab")


class Handler(http.server.SimpleHTTPRequestHandler):
    # Correct types for the sim's assets on every platform.
    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        ".js": "text/javascript",
        ".mp3": "audio/mpeg",
        ".html": "text/html",
        ".json": "application/json",
        ".webp": "image/webp",
    }

    def log_message(self, fmt, *args):  # keep the console quiet
        pass


def main() -> int:
    ap = argparse.ArgumentParser(description="Run the CETI Window Herb Lab locally.")
    ap.add_argument("--port", type=int, default=8765, help="port to serve on (default 8765)")
    ap.add_argument("--host", default="127.0.0.1", help="interface to bind (default 127.0.0.1)")
    ap.add_argument("--no-browser", action="store_true", help="do not open a browser")
    args = ap.parse_args()

    if not os.path.isfile(os.path.join(ROOT, "index.html")):
        print("error: web/plantlab/index.html not found — run this from the repo root.", file=sys.stderr)
        return 1

    handler = functools.partial(Handler, directory=ROOT)
    try:
        httpd = socketserver.TCPServer((args.host, args.port), handler)
    except OSError as e:
        print(f"error: cannot bind {args.host}:{args.port} ({e}). Try --port with another number.", file=sys.stderr)
        return 1

    url = f"http://{args.host}:{args.port}/"
    print("Mission CETI: Keeping Jero's Plants Alive")
    print(f"  Window Herb Lab running at {url}")
    print("  Mya will greet you and ask for a sysop name (2-8 letters).")
    print("  Press Ctrl+C to stop.")
    if not args.no_browser:
        webbrowser.open(url)
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\nStopped. The greenhouse keeps its state in your browser (localStorage).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
