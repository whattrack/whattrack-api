from __future__ import annotations


class WhatTrackError(Exception):
    """Every error of this package. `code` is for your program, the text is for you."""

    def __init__(self, message: str, code: str = "", status: int | None = None, retry_after: int | None = None):
        super().__init__(message)
        self.code, self.status, self.retry_after = code, status, retry_after


class WrongKey(WhatTrackError):
    """There is no key, or it is not valid."""


class PlanNeeded(WhatTrackError):
    """Your plan does not include this."""


class NotFound(WhatTrackError):
    """There is no card with this id."""


class NoPriceYet(WhatTrackError):
    """We know the card, but have no price for it yet."""


class LimitReached(WhatTrackError):
    """You asked too often. `retry_after` says how many seconds to wait."""


class Unavailable(WhatTrackError):
    """The API could not be reached, or cannot answer right now."""


def from_answer(status: int, body: object, retry_after: str | None = None) -> WhatTrackError:
    fault = body.get("error") if isinstance(body, dict) else None
    fault = fault if isinstance(fault, dict) else {}
    code, message = str(fault.get("code") or ""), str(fault.get("message") or f"The API answered with status {status}.")
    wait = int(retry_after) if retry_after and retry_after.isdigit() else None
    if status == 401:
        kind, message = WrongKey, message + " Get a free key: https://whattrack.io/api/signup/"
    elif status == 403:
        kind, message = PlanNeeded, message + " Plans: https://whattrack.io/api/#plans"
    elif status == 404:
        kind = NotFound
    elif status == 429:
        kind, message = LimitReached, message + (f" Try again in {wait} seconds." if wait else "")
    else:
        kind = Unavailable if status >= 500 else WhatTrackError
    return kind(message, code, status, wait)
