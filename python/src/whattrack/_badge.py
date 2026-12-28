"""The price badge for web pages: builds the address and the link, asks nothing and needs no key."""
from __future__ import annotations

import html
import re

_SITE = "https://whattrack.io"
_ID = re.compile(r"[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}")


def badge(card_id: str, finish: str | None = None, *, grader: str | None = None, grade: str | None = None, name: str | None = None, light: bool = False, markdown: bool = False) -> str:
    """The live UK price of one card as a picture that links to the card's page: HTML, or Markdown for a README.

    Needs no key. Without finish you get the price the card's page shows first; a graded
    price needs finish, grader and grade. name is for people who cannot see the picture. light=True gives the light picture.
    """
    card = str(card_id).strip().lower()
    if not _ID.fullmatch(card):
        raise ValueError("card_id must be the id of a card: the long part of its address on whattrack.io")
    if (grader or grade) and not (finish and grader and grade):
        raise ValueError("A graded price needs finish, grader and grade, for example holo, PSA and 10")
    part = re.sub(r"[^A-Za-z0-9_.]+", "-", "-".join(x for x in (finish, grader, grade) if x))
    query = "&".join(x for x in (f"p={part}" if part else "", "theme=light" if light else "") if x)
    image, link = f"{_SITE}/card/badge/{card}.svg" + (f"?{query}" if query else ""), f"{_SITE}/card/{card}"
    alt = f"{name}: UK price on WhatTrack" if name else "UK card price on WhatTrack"
    if markdown:
        alt = re.sub(r"\s+", " ", re.sub(r"([\\\[\]])", r"\\\1", alt))
        return f"[![{alt}]({image})]({link})"
    return f'<a href="{link}" rel="nofollow"><img src="{html.escape(image)}" width="360" height="80" alt="{html.escape(alt)}" loading="lazy"></a>'
