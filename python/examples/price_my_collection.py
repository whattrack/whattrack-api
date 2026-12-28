"""What is my collection worth? Reads collection.csv, writes collection-priced.csv.

    python price_my_collection.py collection.csv

Columns: card (as you would search for it), and if you like set, finish and count.
"""
import csv
import sys
import time

from whattrack import LimitReached, WhatTrack, pounds

wt = WhatTrack()


def find(row):
    while True:
        try:
            return wt.search(row["card"], set=row.get("set") or None, lang="en", limit=50)["cards"]
        except LimitReached as e:
            if e.code != "minute_limit":
                raise  # the day is used up
            print(f"  ...waiting {e.retry_after} seconds, your plan allows only so many requests a minute")
            time.sleep(e.retry_after or 60)


path = sys.argv[1] if len(sys.argv) > 1 else "collection.csv"
total, priced = 0, []
with open(path, newline="", encoding="utf-8-sig") as f:
    for row in csv.DictReader(f):
        cards, count = find(row), int(row.get("count") or 1)
        fit = [p for p in cards[0]["prices"] if p["grader"] is None and p["finish"] == (row.get("finish") or p["finish"])] if len(cards) == 1 else []
        if not cards:
            note = "no such card found"
        elif len(cards) > 1:
            note = f"{len(cards)} cards fit, add the number or the set"
        elif not fit:
            note = "no price yet"
        elif len(fit) > 1:
            note = "say which finish: " + ", ".join(p["finish"] for p in fit)
        else:
            p = fit[0]
            total += p["price"] * count
            note = f"from {p['sales']} UK sale{'s' if p['sales'] != 1 else ''}" if p["basis"] == "uk_sales" else "our UK estimate"
        price = pounds(fit[0]["price"]) if len(fit) == 1 else ""
        print(f"{row['card'][:32]:32} {count:3} x {price:>10}  {note}")
        priced.append({**row, "price": price, "note": note, "id": cards[0]["id"] if len(cards) == 1 else ""})

print(f"\nTogether: {pounds(total)}")
if priced:
    out = path.removesuffix(".csv") + "-priced.csv"
    with open(out, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, priced[0].keys())
        w.writeheader()
        w.writerows(priced)
    print(f"Written to {out}")
