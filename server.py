#!/usr/bin/env python3
"""Local web server and game publisher for Crystal VR Station."""

from __future__ import annotations

import argparse
import json
import re
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any
from urllib.parse import urlparse


ROOT = Path(__file__).resolve().parent
GAMES_DIR = ROOT / "games"
CATALOG_PATH = GAMES_DIR / "catalog.json"
MAX_HTML_BYTES = 1_000_000
SEED_GAMES = [
    {
        "slug": "prism-garden",
        "title": "Prism Garden",
        "description": "A calm little place to explore color, light, and space.",
        "tag": "Station demo",
        "players": "Explore",
        "html": """<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>
body{margin:0;min-height:100vh;display:grid;place-items:center;background:radial-gradient(circle at 50% 40%,#4c42a2,#11152d 60%,#080b17);color:#fff;font:18px system-ui;text-align:center}main{padding:30px}h1{font-size:clamp(38px,9vw,76px);margin:0 0 12px}p{color:#d0d5ff}a{color:#8ce9e0}
</style></head><body><main><h1>Prism Garden</h1><p>A tiny demo world for your station.</p><p>Make a game of your own and publish it from the lobby.</p></main></body></html>""",
    },
    {
        "slug": "orbit-drift",
        "title": "Orbit Drift",
        "description": "Drift through a quiet field of stars and find your own path.",
        "tag": "Station demo",
        "players": "Explore",
        "html": """<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;overflow:hidden;background:#080e1d;color:#eef;font:16px system-ui}main{text-align:center;z-index:1}h1{font-size:clamp(40px,9vw,80px);margin:0;color:#9be9e4}p{color:#aab8d4}.star{position:fixed;width:5px;height:5px;border-radius:50%;background:#c9d9ff;box-shadow:0 0 14px #9fbaff;animation:drift 8s linear infinite}@keyframes drift{from{transform:translateY(110vh)}to{transform:translateY(-10vh)}}
</style></head><body><main><h1>Orbit Drift</h1><p>Look around. Take your time.</p></main><script>for(let i=0;i<80;i++){let s=document.createElement('i');s.className='star';s.style.left=Math.random()*100+'vw';s.style.animationDelay=-Math.random()*8+'s';document.body.append(s)}</script></body></html>""",
    },
]


def read_catalog() -> list[dict[str, Any]]:
    if not CATALOG_PATH.exists():
        GAMES_DIR.mkdir(parents=True, exist_ok=True)
        games = []
        for item in SEED_GAMES:
            game = {key: value for key, value in item.items() if key != "html"}
            game["url"] = f"/games/{game['slug']}/index.html"
            game_dir = GAMES_DIR / game["slug"]
            game_dir.mkdir(parents=True, exist_ok=True)
            (game_dir / "index.html").write_text(item["html"], encoding="utf-8")
            games.append(game)
        write_catalog(games)
        return games
    with CATALOG_PATH.open("r", encoding="utf-8") as file:
        catalog = json.load(file)
    if not isinstance(catalog, list):
        raise ValueError(f"{CATALOG_PATH} must contain a JSON array")
    return catalog


def write_catalog(games: list[dict[str, Any]]) -> None:
    GAMES_DIR.mkdir(parents=True, exist_ok=True)
    temporary_path = CATALOG_PATH.with_suffix(".tmp")
    temporary_path.write_text(json.dumps(games, indent=2), encoding="utf-8")
    temporary_path.replace(CATALOG_PATH)


def create_slug(title: str, catalog: list[dict[str, Any]]) -> str:
    base = re.sub(r"[^a-z0-9]+", "-", title.lower()).strip("-") or "new-game"
    slug = base[:48].strip("-") or "new-game"
    known = {game["slug"] for game in catalog}
    candidate = slug
    suffix = 2
    while candidate in known or (GAMES_DIR / candidate).exists():
        candidate = f"{slug[:42]}-{suffix}"
        suffix += 1
    return candidate


class StationHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args: Any, **kwargs: Any) -> None:
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def do_GET(self) -> None:
        if urlparse(self.path).path == "/api/games":
            try:
                self.send_json(200, {"games": read_catalog()})
            except (OSError, ValueError, json.JSONDecodeError) as error:
                self.send_json(500, {"error": f"Could not read game catalog: {error}"})
            return
        super().do_GET()

    def do_POST(self) -> None:
        if urlparse(self.path).path != "/api/publish":
            self.send_json(404, {"error": "Not found"})
            return
        content_length = self.headers.get("Content-Length")
        if content_length is None:
            self.send_json(411, {"error": "Content-Length is required"})
            return
        try:
            length = int(content_length)
        except ValueError:
            self.send_json(400, {"error": "Invalid Content-Length"})
            return
        if length < 0 or length > MAX_HTML_BYTES + 16_384:
            self.send_json(413, {"error": "Publish request is too large"})
            return
        try:
            payload = json.loads(self.rfile.read(length))
        except (json.JSONDecodeError, UnicodeDecodeError):
            self.send_json(400, {"error": "Request must be valid JSON"})
            return
        if not isinstance(payload, dict):
            self.send_json(400, {"error": "Request must be a JSON object"})
            return

        title = payload.get("title")
        description = payload.get("description")
        html = payload.get("html")
        if not isinstance(title, str) or not title.strip() or len(title.strip()) > 60:
            self.send_json(400, {"error": "Game name must be 1–60 characters"})
            return
        if not isinstance(description, str) or not description.strip() or len(description.strip()) > 180:
            self.send_json(400, {"error": "Description must be 1–180 characters"})
            return
        if not isinstance(html, str) or not html.strip():
            self.send_json(400, {"error": "Game HTML is required"})
            return
        if len(html.encode("utf-8")) > MAX_HTML_BYTES:
            self.send_json(413, {"error": "Game HTML must be 1 MB or smaller"})
            return

        try:
            catalog = read_catalog()
            slug = create_slug(title.strip(), catalog)
            game = {
                "slug": slug,
                "title": title.strip(),
                "description": description.strip(),
                "tag": "Community",
                "players": "Web",
                "url": f"/games/{slug}/index.html",
            }
            game_dir = GAMES_DIR / slug
            game_dir.mkdir(parents=True, exist_ok=False)
            (game_dir / "index.html").write_text(html, encoding="utf-8")
            write_catalog([*catalog, game])
        except (OSError, ValueError, json.JSONDecodeError) as error:
            self.send_json(500, {"error": f"Could not publish game: {error}"})
            return
        self.send_json(201, {"game": game})

    def send_json(self, status_code: int, payload: dict[str, Any]) -> None:
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status_code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def end_headers(self) -> None:
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        super().end_headers()


def main() -> None:
    parser = argparse.ArgumentParser(description="Run the Crystal VR Station lobby and publisher.")
    parser.add_argument("--host", default="127.0.0.1", help="host interface (default: 127.0.0.1)")
    parser.add_argument("--port", type=int, default=8000, help="HTTP port (default: 8000)")
    args = parser.parse_args()
    server = ThreadingHTTPServer((args.host, args.port), StationHandler)
    print(f"Crystal VR Station listening on http://{args.host}:{args.port}")
    print("WebXR needs HTTPS on a headset or localhost on this computer.")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopping Crystal VR Station.")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
