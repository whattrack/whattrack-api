"""A window with UK Pokémon card prices, on your own computer.

    pip install whattrack
    python app.py

It opens in your browser. The page asks this program, and this program asks the WhatTrack API.
So your key stays here and never gets into the page.
"""
import json
import os
import sys
import threading
import time
import urllib.request
import webbrowser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlsplit

from whattrack import LimitReached, NotFound, Unavailable, WhatTrack, WhatTrackError, WrongKey

PORT = 8765
KEY_FILE = Path.home() / ".whattrack" / "key"  # where the settings page puts your key
MOVERS = "https://whattrack.io/market/movers.json"  # the same for everybody: no key, and it does not count
DAY = 24 * 60 * 60


class Prices:
    """Asks the API, and keeps each answer for a while, so that a free key goes a long way."""

    def __init__(self):
        self.wt = None
        self.kept = {}
        self.top = (0, None)
        key = os.environ.get("WHATTRACK_KEY") or (KEY_FILE.read_text().strip() if KEY_FILE.exists() else "")
        if key:
            self.wt = WhatTrack(key)

    def state(self):
        """What the page shows at the bottom: your plan and what is left today."""
        if not self.wt:
            return {"key": False}
        if not self.wt.limits:
            self.wt.usage()  # costs nothing
        return {"key": True, "plan": self.wt.limits.get("plan"), "left": self.wt.limits.get("day_left")}

    def search(self, words):
        return self.keep(("search", words.lower()), lambda: self.wt.search(words, limit=20))

    def card(self, card_id):
        return self.keep(("card", card_id), lambda: self.wt.card(card_id))

    def movers(self):
        """New once an hour. Without an answer you see the last list there is."""
        until, answer = self.top
        if time.time() > until:
            try:
                with urllib.request.urlopen(MOVERS, timeout=10) as r:
                    answer = json.load(r)
                self.top = (time.time() + 3600, answer)
            except (OSError, ValueError):
                if not answer:
                    raise Unavailable("No movers right now.") from None
        return answer

    def keep(self, name, ask):
        if not self.wt:
            raise WrongKey("There is no key yet.", "no_key")
        until, answer = self.kept.get(name, (0, None))
        if time.time() > until:
            answer = ask()
            # the prices of a free key are a day old anyway
            self.kept[name] = (time.time() + (DAY if answer["plan"] == "free" else 600), answer)
        return answer

    def use_key(self, key):
        wt = WhatTrack(key)
        wt.usage()  # raises WrongKey if it is not valid
        KEY_FILE.parent.mkdir(mode=0o700, exist_ok=True)
        KEY_FILE.touch(mode=0o600)  # only you can read it
        KEY_FILE.write_text(key)
        self.wt, self.kept = wt, {}

    def remove_key(self):
        KEY_FILE.unlink(missing_ok=True)
        self.wt, self.kept = None, {}


class Window(SimpleHTTPRequestHandler):
    """Gives the browser the page, and answers its questions under /api/."""

    prices = None

    def __init__(self, *args):
        super().__init__(*args, directory=Path(__file__).parent / "page")

    def do_GET(self):
        url = urlsplit(self.path)
        if not url.path.startswith("/api/"):
            super().do_GET()
        elif url.path == "/api/state":
            self.answer(self.prices.state)
        elif url.path == "/api/movers":
            self.answer(self.prices.movers)
        elif url.path == "/api/search":
            words = " ".join(parse_qs(url.query).get("q", [""])[0].split())[:100]
            self.answer(lambda: self.prices.search(words) if words else {"found": 0, "cards": []})
        elif url.path.startswith("/api/card/"):
            self.answer(lambda: self.prices.card(unquote(url.path.removeprefix("/api/card/"))))
        else:
            self.send_error(404)

    def do_POST(self):
        if self.path != "/api/key":
            return self.send_error(404)
        sent = json.loads(self.rfile.read(min(int(self.headers.get("Content-Length") or 0), 1000)) or "{}")
        key = str(sent.get("key") or "").strip()
        self.answer(lambda: self.prices.use_key(key) if key else self.prices.remove_key())

    def answer(self, ask):
        try:
            status, body = 200, ask()
        except LimitReached as e:
            status, body = 429, {"code": e.code, "wait": e.retry_after}
        except WhatTrackError as e:
            kinds = {WrongKey: e.code or "wrong_key", NotFound: "no_card", Unavailable: "offline"}
            status, body = 502, {"code": kinds.get(type(e), "other")}
        text = json.dumps(body).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(text)))
        self.end_headers()
        self.wfile.write(text)

    def parse_request(self):
        """Only this page may ask: other websites open in your browser are turned away."""
        if not super().parse_request():
            return False
        here = f"127.0.0.1:{self.server.server_port}"
        if self.headers.get("Host") == here and self.headers.get("Origin") in (None, f"http://{here}"):
            return True
        self.send_error(403)
        return False

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Security-Policy", "default-src 'self'; img-src 'self' https://whattrack.io; frame-ancestors 'none'")
        super().end_headers()

    def log_message(self, *_):
        pass


def main():
    Window.prices = Prices()
    try:
        server = ThreadingHTTPServer(("127.0.0.1", PORT), Window)
    except OSError:
        sys.exit(f"Port {PORT} is in use. Is the window open already? http://127.0.0.1:{PORT}")
    address = f"http://127.0.0.1:{PORT}"
    print(f"Your prices: {address}   (Ctrl+C ends it)")
    threading.Timer(0.5, webbrowser.open, [address]).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print()


if __name__ == "__main__":
    main()
