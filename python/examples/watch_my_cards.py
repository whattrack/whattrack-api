"""Tell me when one of my cards moves. Needs the plan Live: https://whattrack.io/api/#live

    python watch_my_cards.py <card id> <card id> ...

Remembers where it stopped, so the next start first shows what you missed (up to 24 hours).
"""
import pathlib
import sys

from whattrack import WhatTrack, pounds

ids = sys.argv[1:] or sys.exit(__doc__)
wt = WhatTrack()
names = {i: wt.card(i)["card"]["name"] for i in ids}
place = pathlib.Path("last-seen.txt")
since = int(place.read_text()) if place.exists() else None

for m in wt.live(ids, since=since):
    if m["type"] == "subscribed":
        print(f"Watching {m['cards']} cards. Stop with Ctrl+C.")
    elif m["type"] == "price":
        name = names.get(m["card_id"], m["card_id"])
        was, now = (pounds(x) if x is not None else "no price" for x in (m["was"], m["price"]))
        print(f"{name} ({m['finish']}): {was} -> {now}{'  (our UK estimate)' if m['basis'] == 'estimate' else ''}")
    elif m["type"] == "sale":
        print(f"{names.get(m['card_id'], m['card_id'])} ({m['finish']}) just sold for {pounds(m['price'])}")
    if "id" in m:
        place.write_text(str(m["id"]))
