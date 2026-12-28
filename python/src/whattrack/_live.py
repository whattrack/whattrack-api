from __future__ import annotations

import json
import random
from collections.abc import Iterator
from time import sleep
from typing import Any

from ._errors import LimitReached, PlanNeeded, Unavailable, WhatTrackError, WrongKey, from_answer

FINAL = {1008: LimitReached, 1009: WhatTrackError, 4001: WrongKey, 4003: PlanNeeded}  # closing codes after which a new connection would not help


def follow(base: str, key: str, cards: list[str], since: int | str | None) -> Iterator[dict[str, Any]]:
    try:
        from websockets.exceptions import ConnectionClosed, InvalidStatus, WebSocketException
        from websockets.sync.client import connect
    except ImportError:
        raise ImportError("The live connection needs one more package: pip install websockets") from None
    if not cards:
        raise ValueError("Give at least one card id.")

    worked, tries = False, 0
    while True:
        wait = 0.0
        try:
            with connect(base.replace("http", "ws", 1) + "/v2/live", additional_headers={"Authorization": f"Bearer {key}"}, max_size=None) as socket:
                for i in range(0, len(cards), 1000):
                    ask: dict[str, Any] = {"do": "subscribe", "cards": cards[i : i + 1000]}
                    socket.send(json.dumps(ask if since is None else {**ask, "since": since}))
                while True:
                    message = json.loads(socket.recv())
                    kind = message.get("type")
                    if kind == "error":
                        raise WhatTrackError(message.get("message", ""), message.get("code", ""))
                    if kind == "hello":
                        continue
                    if kind == "subscribed":
                        worked, tries = True, 0
                    yield message
                    # Moved on only after your program has handled the message: a break in between loses nothing
                    if kind in ("price", "sale", "correction"):
                        since = max(since, message["id"]) if isinstance(since, int) else message["id"]
                    elif kind == "caught_up" or kind == "subscribed" and since is None:
                        since = message["last_id"]
        except ConnectionClosed as e:
            if e.rcvd and e.rcvd.code in FINAL:
                raise FINAL[e.rcvd.code](e.rcvd.reason or "The connection was closed.", f"closed_{e.rcvd.code}") from None
            if not worked:
                raise Unavailable((e.rcvd and e.rcvd.reason) or "The live connection was closed at once.", "closed") from None
        except InvalidStatus as e:
            try:
                fault = json.loads(bytes(e.response.body or b""))
            except ValueError:
                fault = None
            error = from_answer(e.response.status_code, fault, e.response.headers.get("Retry-After"))
            if not worked or not isinstance(error, (LimitReached, Unavailable)):
                raise error from None
            wait = error.retry_after or 0
        except (OSError, WebSocketException) as e:
            if not worked:
                raise Unavailable(f"The live connection could not be opened: {e}", "no_connection") from e
        tries += 1
        sleep(max(wait, min(60, 2**tries) * random.uniform(0.75, 1.25)))
