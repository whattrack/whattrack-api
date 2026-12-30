"""Runs without a key and without the internet: a stand-in plays the WhatTrack client."""
import json
import os
import tempfile
import threading
import unittest
import urllib.error
import urllib.request
from http.server import ThreadingHTTPServer
from pathlib import Path
from unittest import mock

import app
from whattrack import LimitReached, WrongKey

KEY = "wtk_not_a_real_key"
CARD = {"plan": "free", "card": {"id": "a", "name": "Lapras", "prices": []}}


class Client:
    """Knows one key and one card, and counts how often it is asked."""

    asked, fault = [], None

    def __init__(self, key):
        self.key, self.limits = key, {}

    def usage(self):
        if self.key != KEY:
            raise WrongKey("Words.", "wrong_key", 401)
        self.limits = {"plan": "free", "day_left": 87}

    def search(self, words, limit):
        return self.ask(words, {"plan": "free", "found": 1, "cards": [CARD["card"]]})

    def card(self, card_id):
        return self.ask(card_id, CARD)

    def ask(self, what, answer):
        Client.asked.append(what)
        if Client.fault:
            raise Client.fault
        return answer


class Page(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.file = Path(folder.name) / "whattrack" / "key"
        for patch in (mock.patch.object(app, "KEY_FILE", self.file), mock.patch.object(app, "WhatTrack", Client), mock.patch.dict("os.environ", {"WHATTRACK_KEY": ""})):
            patch.start()
            self.addCleanup(patch.stop)
        Client.asked, Client.fault = [], None
        app.Window.prices = app.Prices()
        self.server = ThreadingHTTPServer(("127.0.0.1", 0), app.Window)
        threading.Thread(target=self.server.serve_forever, daemon=True).start()
        self.addCleanup(self.server.server_close)
        self.addCleanup(self.server.shutdown)

    def get(self, path, send=None, **headers):
        r = urllib.request.Request(f"http://127.0.0.1:{self.server.server_port}{path}", data=None if send is None else json.dumps(send).encode(), headers=headers)
        try:
            with urllib.request.urlopen(r, timeout=5) as a:
                return a.status, a.read().decode()
        except urllib.error.HTTPError as e:
            with e:
                return e.code, e.read().decode()

    def ask(self, path, send=None):
        status, text = self.get(path, send)
        self.assertNotIn(KEY, text)
        return status, json.loads(text)

    def test_from_the_first_start_to_a_price(self):
        self.assertEqual(self.ask("/api/state"), (200, {"key": False}))
        self.assertEqual(self.ask("/api/search?q=lapras"), (502, {"code": "no_key"}))
        self.assertEqual(self.ask("/api/key", {"key": "wtk_wrong"}), (502, {"code": "wrong_key"}))
        self.assertFalse(self.file.exists())
        self.assertEqual(self.ask("/api/key", {"key": f" {KEY} "})[0], 200)
        self.assertEqual(self.file.read_text(), KEY)
        if os.name == "posix":
            self.assertEqual(self.file.stat().st_mode & 0o777, 0o600)
        self.assertEqual(self.ask("/api/state")[1], {"key": True, "plan": "free", "left": 87})
        self.assertEqual(self.ask("/api/search?q=%20Lapras%20%20131")[1]["found"], 1)
        self.assertEqual(self.ask("/api/card/a")[1]["card"]["name"], "Lapras")
        self.assertIsNotNone(app.Prices().wt)  # the next start knows the key
        self.ask("/api/key", {})
        self.assertFalse(self.file.exists())

    def test_the_same_question_costs_one_request(self):
        self.ask("/api/key", {"key": KEY})
        for q in ("Lapras", "lapras", "lapras%20"):
            self.ask("/api/search?q=" + q)
        self.assertEqual(self.ask("/api/search?q=")[1]["found"], 0)
        self.assertEqual(Client.asked, ["Lapras"])

    def test_the_day_is_used_up(self):
        self.ask("/api/key", {"key": KEY})
        Client.fault = LimitReached("Words.", "day_limit", 429, 7200)
        self.assertEqual(self.ask("/api/card/a"), (429, {"code": "day_limit", "wait": 7200}))

    def test_movers_cost_nothing_and_outlive_a_broken_line(self):
        answer = mock.MagicMock()
        answer.__enter__.return_value.read.return_value = b'{"up": [], "down": []}'
        prices = app.Window.prices
        with mock.patch.object(app.urllib.request, "urlopen", side_effect=[OSError, answer, OSError]) as ask:
            self.assertRaises(app.Unavailable, prices.movers)
            self.assertEqual(prices.movers(), {"up": [], "down": []})
            prices.movers()  # kept for an hour
            self.assertEqual(ask.call_count, 2)
            prices.top = (0, prices.top[1])
            self.assertEqual(prices.movers()["up"], [])  # the last list
        self.assertEqual((ask.call_count, Client.asked), (3, []))

    def test_only_this_page_may_ask(self):
        self.assertEqual(self.get("/")[0], 200)
        self.assertEqual(self.get("/api/state", Origin="https://example.com")[0], 403)
        self.assertEqual(self.get("/api/key", {"key": KEY}, Origin="null")[0], 403)
        self.assertEqual(self.get("/api/state", Host="example.com")[0], 403)
        self.assertEqual(self.get("/../app.py")[0], 404)


if __name__ == "__main__":
    unittest.main()
