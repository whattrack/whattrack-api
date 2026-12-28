"""Runs without a key and without the internet: a small server on this computer plays the API."""
import json
import os
import threading
import unittest
from http.server import BaseHTTPRequestHandler, HTTPServer
from unittest import mock

import whattrack
from whattrack import LimitReached, NoPriceYet, NotFound, PlanNeeded, Unavailable, WhatTrack, WhatTrackError, WrongKey, pounds

KEY = "test-key"
UNGRADED = {"grader": None, "grade": None, "sales": 3, "days": 30, "low": 1, "high": 9, "basis": "uk_sales", "last_sold": "2026-12-26"}
CARD = {"id": "a", "name": "Pikachu", "prices": [{"finish": "holo", "price": 2700, **UNGRADED}, {"finish": "holo", "price": 9900, **UNGRADED, "grader": "X", "grade": "10"}]}


class Api(BaseHTTPRequestHandler):
    seen, answers = [], []

    def do_GET(self):
        body = self.rfile.read(int(self.headers.get("Content-Length") or 0))
        Api.seen.append((self.command, self.path, self.headers, json.loads(body) if body else None))
        status, answer, headers = Api.answers.pop(0)
        raw = json.dumps(answer(json.loads(body)) if callable(answer) else answer).encode()
        self.send_response(status)
        for name, value in {"Content-Length": len(raw), **headers}.items():
            self.send_header(name, str(value))
        self.end_headers()
        self.wfile.write(raw)

    do_POST = do_GET

    def log_message(self, *_):
        pass


class Requests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = HTTPServer(("127.0.0.1", 0), Api)
        threading.Thread(target=cls.server.serve_forever, daemon=True).start()

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()

    def setUp(self):
        Api.seen, Api.answers = [], []
        self.wt = WhatTrack(KEY, base_url=f"http://127.0.0.1:{self.server.server_port}")
        patch = mock.patch("whattrack._client.sleep")
        patch.start()
        self.addCleanup(patch.stop)

    def say(self, status, answer, **headers):
        Api.answers.append((status, answer, {k.replace("_", "-"): v for k, v in headers.items()}))

    def fault(self, status, code, **headers):
        self.say(status, {"error": {"code": code, "message": "Words."}}, **headers)

    def test_search(self):
        self.say(200, {"found": 1, "cards": [CARD]}, X_Plan="free", X_Daily_Remaining=99, X_RateLimit_Remaining=9, X_Daily_Reset=60)
        self.assertEqual(self.wt.search("pikachu 4/102", priced=True)["cards"][0]["id"], "a")
        _, path, headers, _ = Api.seen[0]
        self.assertEqual(path, "/v2/cards?q=pikachu+4%2F102&priced=1&limit=20&offset=0")
        self.assertEqual(headers["Authorization"], "Bearer " + KEY)
        self.assertEqual(self.wt.limits, {"plan": "free", "minute_left": 9, "day_left": 99, "day_resets_in": 60})

    def test_price(self):
        for _ in range(4):
            self.say(200, {"card": CARD})
        self.assertEqual(self.wt.price("a")["price"], 2700)
        self.assertEqual(self.wt.price("a", grader="X", grade="10")["price"], 9900)
        with self.assertRaises(NoPriceYet):
            self.wt.price("a", "reverse_holo")
        with self.assertRaises(NoPriceYet):
            self.wt.price("a", grader="X", grade="9")
        self.say(200, {"card": {"prices": CARD["prices"] + [{"finish": "normal", "price": 1, **UNGRADED}]}})
        with self.assertRaisesRegex(WhatTrackError, "holo, normal"):
            self.wt.price("a")

    def test_many_cards_go_in_parts_of_100(self):
        for _ in range(3):
            self.say(200, lambda b: {"currency": "GBP", "cards": {i: {"id": i, "prices": []} for i in b["ids"] if i != "7"}, "unknown": [i for i in b["ids"] if i == "7"]})
        r = self.wt.prices([str(i) for i in range(250)] + ["1", "2"])
        self.assertEqual([len(x[3]["ids"]) for x in Api.seen], [100, 100, 50])
        self.assertEqual((len(r["cards"]), r["unknown"], r["currency"]), (249, ["7"], "GBP"))

    def test_uk_sales_only(self):
        for call, path in ((lambda: self.wt.search("x", basis="uk_sales"), "/v2/cards?q=x&basis=uk_sales&limit=20&offset=0"), (lambda: self.wt.price("a", basis="uk_sales"), "/v2/cards/a?basis=uk_sales")):
            self.say(200, {"card": {**CARD, "prices": CARD["prices"][:1]}})
            call()
            self.assertEqual(Api.seen[-1][1], path)
        for basis, body in (("uk_sales", {"ids": ["a"], "basis": "uk_sales"}), (None, {"ids": ["a"]})):
            self.say(200, {"cards": {}, "unknown": []})
            self.wt.prices(["a"], basis=basis)
            self.assertEqual(Api.seen[-1][3], body)

    def test_badge(self):
        a = "0255cf83-94c8-4c67-b06f-71b852209fdf"
        self.assertEqual(whattrack.badge(a), f'<a href="https://whattrack.io/card/{a}" rel="nofollow"><img src="https://whattrack.io/card/badge/{a}.svg" width="360" height="80" alt="UK card price on WhatTrack" loading="lazy"></a>')
        self.assertEqual(whattrack.badge(a, "holo", grader="PSA", grade="10", name="Mew [1]", markdown=True), f"[![Mew \\[1\\]: UK price on WhatTrack](https://whattrack.io/card/badge/{a}.svg?p=holo-PSA-10)](https://whattrack.io/card/{a})")
        self.assertIn(".svg?p=holo&amp;theme=light\"", whattrack.badge(a, "holo", light=True))
        self.assertNotIn("<script>", whattrack.badge(a, name='"><script>'))
        for bad in ("pikachu", a + '"', ""):
            self.assertRaises(ValueError, whattrack.badge, bad)
        self.assertRaises(ValueError, whattrack.badge, a, grade="10")
        self.assertEqual(Api.seen, [])

    def test_other_addresses(self):
        for call, path in ((lambda: self.wt.sets(lang="ja"), "/v2/sets?lang=ja"), (self.wt.usage, "/v2/usage"), (lambda: self.wt.sales("a", days=7), "/v2/cards/a/sales?days=7&limit=100"), (lambda: self.wt.sales(before="1.5"), "/v2/sales?limit=100&before=1.5"), (lambda: self.wt.card("../x"), "/v2/cards/..%2Fx")):
            self.say(200, {})
            call()
            self.assertEqual(Api.seen[-1][1], path)

    def test_errors_are_clear(self):
        for status, code, kind in ((401, "wrong_key", WrongKey), (403, "plan", PlanNeeded), (404, "no_card", NotFound), (400, "bad_request", WhatTrackError)):
            self.fault(status, code)
            with self.assertRaises(kind) as e:
                self.wt.card("a")
            self.assertEqual((e.exception.code, e.exception.status), (code, status))
        self.fault(429, "minute_limit", Retry_After=17)
        with self.assertRaisesRegex(LimitReached, "17 seconds") as e:
            self.wt.card("a")
        self.assertEqual(e.exception.retry_after, 17)

    def test_tries_again_when_the_api_is_away(self):
        self.fault(503, "starting")
        self.say(200, {"card": CARD})
        self.assertEqual(self.wt.card("a")["card"]["id"], "a")
        for _ in range(3):
            self.fault(503, "starting")
        with self.assertRaises(Unavailable):
            self.wt.card("a")
        with self.assertRaises(Unavailable):
            WhatTrack(KEY, base_url="http://127.0.0.1:1").usage()

    def test_the_key_stays_here(self):
        self.say(302, {}, Location="http://127.0.0.1:1/elsewhere")
        with self.assertRaises(WhatTrackError):
            self.wt.usage()
        self.assertNotIn(KEY, repr(self.wt))
        with mock.patch.dict(os.environ, clear=True), self.assertRaisesRegex(WrongKey, "WHATTRACK_KEY"):
            WhatTrack()
        with mock.patch.dict(os.environ, {"WHATTRACK_KEY": KEY}):
            WhatTrack()

    def test_pounds(self):
        self.assertEqual((pounds(5), pounds(123456)), ("£0.05", "£1,234.56"))
        self.assertTrue(whattrack.__version__)


try:
    from websockets.sync.server import serve
except ImportError:
    serve = None


@unittest.skipUnless(serve, "needs: pip install websockets")
class Live(unittest.TestCase):
    def follow(self, *scripts, ids=("a",), door=None, **more):
        """Each script plays one connection. Returns the asks the server got, and the messages or the error."""
        asks, scripts = [], list(scripts)

        def handler(socket):
            asks.append(json.loads(socket.recv()))
            scripts.pop(0)(socket)

        got = []
        with serve(handler, "127.0.0.1", 0, process_request=door) as server, mock.patch("whattrack._live.sleep") as sleep:
            threading.Thread(target=server.serve_forever, daemon=True).start()
            port = server.socket.getsockname()[1]
            try:
                for m in WhatTrack(KEY, base_url=f"http://127.0.0.1:{port}").live(ids, **more):
                    got.append(m)
                    if m.get("last"):
                        break
            except Exception as e:
                got.append(e)
            server.shutdown()
        self.waits = [c.args[0] for c in sleep.call_args_list]
        return asks, got

    @staticmethod
    def play(*messages, close=None):
        def script(socket):
            for m in messages:
                socket.send(json.dumps(m))
            if close:
                socket.close(close, "Why.")
            else:
                try:
                    socket.recv(timeout=5)
                except Exception:
                    pass

        return script

    ON = {"type": "subscribed", "cards": 1, "limit": 500, "unknown": [], "last_id": 10}

    def test_reconnects_and_catches_up(self):
        price = {"type": "price", "id": 12, "card_id": "a", "price": 5, "was": 4}
        for code in (1012, 1000, 1013):
            asks, got = self.follow(self.play({"type": "hello"}, self.ON, price, close=code), self.play(self.ON, {"type": "caught_up", "last_id": 15, "complete": True}, close=1012), self.play({**self.ON, "last": True}))
            self.assertEqual([a.get("since") for a in asks], [None, 12, 15])
            self.assertEqual([m["type"] for m in got], ["subscribed", "price", "subscribed", "caught_up", "subscribed"])
            self.assertTrue(all(1 < w < 3 for w in self.waits), self.waits)

    def test_nothing_happened_before_the_break(self):
        asks, _ = self.follow(self.play(self.ON, close=1012), self.play({**self.ON, "last": True}))
        self.assertEqual(asks[1]["since"], 10)

    def test_starts_where_you_stopped(self):
        asks, _ = self.follow(self.play(self.ON, close=1012), self.play({**self.ON, "last": True}), since=7)
        self.assertEqual([a["since"] for a in asks], [7, 7])  # the missed ones never came, so it asks for them again

    def test_stops_when_it_must(self):
        for code, kind in ((4001, WrongKey), (4003, PlanNeeded), (1008, LimitReached)):
            _, got = self.follow(self.play(self.ON, close=code))
            self.assertIs(type(got[-1]), kind)
        _, got = self.follow(self.play({"type": "error", "code": "card_limit", "message": "Too many."}))
        self.assertEqual(got[0].code, "card_limit")

    def test_refused_at_the_door(self):
        def door(connection, request):
            self.assertEqual(request.headers["Authorization"], "Bearer " + KEY)
            return connection.respond(403, '{"error":{"code":"plan","message":"Your plan does not include the live connection."}}')

        _, got = self.follow(door=door)
        self.assertIsInstance(got[0], PlanNeeded)
        self.assertIn("live connection", str(got[0]))


if __name__ == "__main__":
    unittest.main()
