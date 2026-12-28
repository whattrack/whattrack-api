# WhatTrack: Pokémon card prices in pounds

**Pokémon card prices from real UK sales, in pounds, in your own app, in five lines of Python.**

**Real UK sales, in pounds.** When a card has sold in the UK in the last 90 days, its price comes from those sales, marked `uk_sales`. That is what cards really sold for in the UK, in pounds. It is not a dollar price converted. Without a recent UK sale you get our estimate, marked `estimate`, so your app always knows which it has.

```python
from whattrack import WhatTrack, pounds

wt = WhatTrack()
card = wt.search("pikachu ex 149")["cards"][0]
p = wt.price(card["id"], "holo")
print(f"{card['name']}, {card['set']['name']}: {pounds(p['price'])} from {p['sales']} UK sales")
```

```
Pikachu ex, 30th Celebration: £26.50 from 16 UK sales
```

That is a real answer, from 28 December 2026.

## Start in 60 seconds

1. [Get a free key](https://whattrack.io/api/signup/?plan=free). No payment card needed.
2. `export WHATTRACK_KEY="wtk_..."`
3. `pip install whattrack`

No dependencies, fully typed, Python 3.10 or newer.

## What you can do with it

- **Price a whole collection.** `wt.prices(ids)` takes any number of cards. [Example: from a CSV file](https://github.com/whattrack/whattrack-api/blob/main/python/examples/price_my_collection.py)
- **Real sales only, no estimates.** `wt.prices(ids, basis="uk_sales")`, and the same with `search`, `card` and `price`.
- **Know the moment your cards move.** `wt.live(ids)` sends you new prices the moment we have them, reconnects by itself and catches up on what you missed. Needs the plan [Live](https://whattrack.io/api/#live) and `pip install "whattrack[live]"`. [Example](https://github.com/whattrack/whattrack-api/blob/main/python/examples/watch_my_cards.py)
- **See the sales themselves.** `wt.sales(id)` gives you the single UK live-show sales of a card, with the plan [Business](https://whattrack.io/api/#plans).
- **Put a live price on your page.** `whattrack.badge(id)` gives you a picture of the price with a link, as HTML or with `markdown=True` for a README. No key needed. [What it looks like](https://whattrack.io/badge/)
- **Read errors that help.** `NoPriceYet`, `LimitReached` with the seconds to wait, `WrongKey` with the link to a new one.

All calls and plans: [github.com/whattrack/whattrack-api](https://github.com/whattrack/whattrack-api). Every field: [docs](https://whattrack.io/api/docs/).

## Good to know

Most prices are our estimates so far, each marked as one, and some cards have no price yet; a free key shows you what yours have. The Free and Developer plans are for personal and non-commercial use, Business is for anything that earns money. Paid plans are for buyers with a billing address in the UK. Prices are a guide, not a valuation.

The code is under the MIT licence. The prices stay under the [API terms](https://whattrack.io/api/terms/). Made by HiveCore Ltd, trading as WhatTrack: support@whattrack.io. Independent, not affiliated with, endorsed or sponsored by Nintendo or The Pokémon Company.
