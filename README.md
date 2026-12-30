# WhatTrack API: Pokémon card prices in pounds

**Pokémon card prices from real UK sales, in pounds, in your own app, in five lines of code.**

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

- **No guessing.** Each price tells you how many UK sales stand behind it, the lowest, the highest and the day of the newest, or that it is our estimate.
- **Small.** Python and JavaScript, TypeScript types included. No dependencies; Python needs one package for the live connection only.
- **Live, if you want it.** Follow up to 500 cards and get new prices the moment we have them. The client reconnects by itself and catches up on what you missed.

## Start in 60 seconds

**1. Get a free key** at [whattrack.io/api/signup](https://whattrack.io/api/signup/). No payment card needed.

**2. Put it in your environment**, never in your code:

```sh
export WHATTRACK_KEY="wtk_..."
```

**3. Install**

```sh
# Python 3.10 or newer
pip install whattrack

# JavaScript, Node 18 or newer
npm install whattrack
```

**4. Ask.** The Python version is above. The same in JavaScript:

```js
import { WhatTrack, pounds } from "whattrack";

const wt = new WhatTrack();
const { cards: [card] } = await wt.search("pikachu ex 149");
const p = await wt.price(card.id, { finish: "holo" });
console.log(`${card.name}, ${card.set.name}: ${pounds(p.price)} from ${p.sales} UK sales`);
```

## What you can ask

| Python | JavaScript | You get |
|---|---|---|
| `wt.search("charizard 199", set="MEW")` | `wt.search("charizard 199", { set: "MEW" })` | Cards that fit, with their prices |
| `wt.card(id)` | `wt.card(id)` | One card with all its prices |
| `wt.price(id, "holo")` | `wt.price(id, { finish: "holo" })` | One single price |
| `wt.prices(ids)` | `wt.prices(ids)` | Many cards at once, any number |
| `wt.prices(ids, basis="uk_sales")` | `wt.prices(ids, { basis: "uk_sales" })` | Real sales only, estimates are left out. Works with `search`, `card` and `price` too |
| `wt.sets(lang="en")` | `wt.sets({ lang: "en" })` | All sets, and how many of their cards have a price |
| `wt.sales(id)` | `wt.sales(id)` | The single live-show sales of a card (Business) |
| `wt.usage()` | `wt.usage()` | Your plan and what is left today |
| `wt.live(ids)` | `wt.live(ids)` | New prices as they come (Live) |

Only want to show a price on your page? The [price badge](https://whattrack.io/badge/) is a picture with a link: `whattrack.badge(id)` in Python, or one line of HTML. No key needed.

Prices are whole pence, so `2650` is £26.50. Apart from `price`, every call returns the answer just as the [docs](https://whattrack.io/api/docs/) show it. The same as a file for your tools: [openapi.json](https://whattrack.io/api/docs/openapi.json).

## Live: know the moment your cards move

```python
for m in wt.live(["18f4dbd0-150d-4b3a-968f-57e63b996de2"]):
    if m["type"] == "price":
        print(m["card_id"], m["was"], "->", m["price"], m["basis"])
```

```js
for await (const m of wt.live(["18f4dbd0-150d-4b3a-968f-57e63b996de2"])) {
  if (m.type === "price") console.log(m.card_id, m.was, "->", m.price, m.basis);
}
```

The line broke? The client connects again and asks for what it missed. Your own program was off? Pass the `id` of the last message you handled as `since`, up to 24 hours back. After a longer gap you get the prices of now, and `complete` in the message `caught_up` is false.

Python needs `pip install websockets` for this, JavaScript needs Node 22.

## Examples that do something

- **My Collection, in plain JavaScript, no framework:** 20 cards, what each sells for and what they are worth together. [Open it](https://whattrack.github.io/whattrack-api/) or [see the code](docs)
- **A window with prices:** search, prices and top movers in your browser, ready to use: [price window](examples/price-window)
- **What is my collection worth?** Prices a CSV file: [Python](python/examples/price_my_collection.py), [JavaScript](javascript/examples/price-my-collection.js)
- **Tell me when one of my cards moves:** [Python](python/examples/watch_my_cards.py), [JavaScript](javascript/examples/watch-my-cards.js)

## When something is wrong

Every error is a `WhatTrackError` with a `code` for your program and a sentence for you.

| Error | Meaning |
|---|---|
| `NoPriceYet` | We know the card, but have no such price for it yet |
| `LimitReached` | Too many requests. `retry_after` (JavaScript: `retryAfter`) says how many seconds to wait |
| `WrongKey` | No key, or not a valid one |
| `PlanNeeded` | Your plan does not include this |
| `NotFound` | There is no card with this id |
| `Unavailable` | The API could not be reached, after three tries |

`wt.limits` always holds what is left for this minute and today.

## Plans

| | Free | Developer | Business | Live |
|---|---|---|---|---|
| | £0 | £14.99 a month | £49.99 a month | £9.99 a month |
| Requests a day | 100 | 5,000 | 50,000 | alone: as Free |
| Prices | one day old | current | current | new ones sent to you, up to 500 cards |
| Single live sales | | | yes | sent for your cards |
| Use | personal, with a “Prices by WhatTrack” link | personal and non-commercial | commercial | personal; commercial with Business |
| | [Get a free key](https://whattrack.io/api/signup/?plan=free) | [Choose Developer](https://whattrack.io/api/signup/?plan=developer) | [Choose Business](https://whattrack.io/api/signup/?plan=business) | [Go Live](https://whattrack.io/api/signup/?plan=live) |

Pay by the year and two months are free. Live works on its own or added to Developer or Business. A card asked for with `prices` counts as one request. Most prices are our estimates so far, each marked as one, and some cards have no price yet; a free key shows you what yours have. Paid plans are for buyers with a billing address in the UK. Prices are a guide, not a valuation. [All about the plans](https://whattrack.io/api/#plans)

## Keep your key secret

Use it on your server or your own computer, never in a web page or in an app you give away. The client sends it only to the API and follows no redirects.

## Tests

They need neither a key nor the internet:

```sh
cd python && pip install -e ".[live]" && python -m unittest discover tests
npm test
```

## Licence

The code is under the [MIT licence](LICENSE). The prices are not part of it: they stay under the [API terms](https://whattrack.io/api/terms/).

Made by HiveCore Ltd, trading as WhatTrack. Questions: support@whattrack.io. WhatTrack is independent and not affiliated with, endorsed or sponsored by Nintendo or The Pokémon Company.
