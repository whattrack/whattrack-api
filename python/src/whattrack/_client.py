from __future__ import annotations

import http.client
import json
import os
import urllib.error
import urllib.parse
import urllib.request
from collections.abc import Iterable, Iterator
from time import sleep
from typing import Any

from ._errors import NoPriceYet, Unavailable, WhatTrackError, WrongKey, from_answer
from ._version import __version__

Answer = dict[str, Any]


class _StayHere(urllib.request.HTTPRedirectHandler):
    """Never follows a redirect, so the key cannot travel to another address."""

    def redirect_request(self, *args: Any, **kwargs: Any) -> None:
        return None


def pounds(pence: int) -> str:
    """2700 -> '£27.00'"""
    return f"£{pence / 100:,.2f}"


class WhatTrack:
    """A client for the WhatTrack price API.

    The key comes from the environment variable WHATTRACK_KEY. Every method returns the
    answer as the docs show it, https://whattrack.io/api/docs/. Prices are in pence.
    """

    def __init__(self, key: str | None = None, *, base_url: str = "https://api.whattrack.io", timeout: float = 20):
        self._key = (key or os.environ.get("WHATTRACK_KEY") or "").strip()
        if not self._key:
            raise WrongKey("Set WHATTRACK_KEY to your key. Get a free one: https://whattrack.io/api/signup/", "no_key")
        self._base, self._timeout = base_url.rstrip("/"), timeout
        self._open = urllib.request.build_opener(_StayHere).open
        #: What is left of your plan, from the last answer: plan, minute_left, day_left, day_resets_in (seconds)
        self.limits: Answer = {}

    def __repr__(self) -> str:
        return "WhatTrack()"  # never the key

    def search(self, q: str = "", *, lang: str | None = None, set: str | None = None, priced: bool = False, basis: str | None = None, limit: int = 20, offset: int = 0) -> Answer:
        """Find cards by name, number or both: search("pikachu 149"). {"found", "cards": [...]}

        basis="uk_sales" = real sales only: just the cards with a price from UK sales, and no estimates.
        """
        return self._call("/v2/cards", {"q": q, "lang": lang, "set": set, "priced": 1 if priced else None, "basis": basis, "limit": limit, "offset": offset})

    def card(self, card_id: str, *, basis: str | None = None) -> Answer:
        """One card with all its prices, or with basis="uk_sales" only those from UK sales. {"card": {..., "prices": [...]}}"""
        return self._call(f"/v2/cards/{_part(card_id)}", {"basis": basis})

    def price(self, card_id: str, finish: str | None = None, *, grader: str | None = None, grade: str | None = None, basis: str | None = None) -> Answer:
        """One single price of a card. Raises NoPriceYet if there is none.

        Without grader and grade you get the price of the ungraded card.
        With basis="uk_sales" an estimate does not count as a price.
        """
        prices = self.card(card_id, basis=basis)["card"]["prices"]
        fit = [p for p in prices if finish in (None, p["finish"]) and p["grader"] == grader and p["grade"] == grade]
        if not fit:
            raise NoPriceYet("We have no such price for this card yet.", "no_price")
        if len(fit) > 1:
            raise WhatTrackError("This card has several prices. Say which finish: " + ", ".join(p["finish"] for p in fit), "which_finish")
        return fit[0]

    def prices(self, card_ids: Iterable[str], *, basis: str | None = None) -> Answer:
        """Many cards at once, any number: {"cards": {id: {"id", "prices"}}, "unknown": [...]}. Counts one request per card.

        With basis="uk_sales" a card without a UK sale has an empty list of prices.
        """
        ids = list(dict.fromkeys(card_ids))
        whole: Answer = {"cards": {}, "unknown": []}
        for i in range(0, len(ids), 100):
            part = self._call("/v2/prices", body={"ids": ids[i : i + 100], **({"basis": basis} if basis else {})})
            whole = {**part, "cards": {**whole["cards"], **part["cards"]}, "unknown": whole["unknown"] + part["unknown"]}
        return whole

    def sets(self, *, lang: str | None = None) -> Answer:
        """All sets, with how many cards each one has and how many of them have a price."""
        return self._call("/v2/sets", {"lang": lang})

    def sales(self, card_id: str | None = None, *, days: int | None = None, limit: int = 100, before: str | None = None) -> Answer:
        """Single live-show sales, of one card or the newest of all. Plan Business.

        `before` pages through the sales of all cards: pass the "next" of the last answer.
        """
        path = f"/v2/cards/{_part(card_id)}/sales" if card_id else "/v2/sales"
        return self._call(path, {"days": days, "limit": limit, "before": before})

    def usage(self) -> Answer:
        """Your plan, its limits and what you used. Costs nothing."""
        return self._call("/v2/usage")

    def live(self, card_ids: Iterable[str], *, since: int | str | None = None) -> Iterator[Answer]:
        """Follow cards over the live connection, plan Live. Yields every message as the docs show it.

        Connects again by itself after a break and asks for what it missed. To catch up after your own
        program was off, pass the "id" of the last message you handled as `since` (up to 24 hours back).
        """
        from ._live import follow

        return follow(self._base, self._key, list(dict.fromkeys(card_ids)), since)

    def _call(self, path: str, query: Answer | None = None, body: Answer | None = None) -> Answer:
        params = urllib.parse.urlencode({k: v for k, v in (query or {}).items() if v not in (None, "")})
        headers = {"Authorization": f"Bearer {self._key}", "Accept": "application/json", "User-Agent": f"whattrack-python/{__version__}"}
        data = None
        if body is not None:
            data, headers["Content-Type"] = json.dumps(body).encode(), "application/json"
        request = urllib.request.Request(self._base + path + ("?" + params if params else ""), data=data, headers=headers)
        for last in (False, False, True):
            try:
                with self._open(request, timeout=self._timeout) as r:
                    answer = json.load(r)
                    self._note(r.headers)
                    return answer
            except urllib.error.HTTPError as e:
                with e:
                    try:
                        fault = json.loads(e.read())
                    except (ValueError, OSError, http.client.HTTPException):
                        fault = None
                self._note(e.headers)
                if e.code < 500 or last:
                    raise from_answer(e.code, fault, e.headers.get("Retry-After")) from None
            except (OSError, ValueError, http.client.HTTPException) as e:
                if last:
                    raise Unavailable(f"The API could not be reached: {e}", "no_connection") from e
            sleep(1)
        raise AssertionError("unreachable")

    def _note(self, h: Any) -> None:
        number = lambda name: int(h[name]) if (h.get(name) or "").isdigit() else None  # noqa: E731
        if h.get("X-Plan"):
            self.limits = {"plan": h["X-Plan"], "minute_left": number("X-RateLimit-Remaining"), "day_left": number("X-Daily-Remaining"), "day_resets_in": number("X-Daily-Reset")}


def _part(card_id: str) -> str:
    return urllib.parse.quote(card_id, safe="")
