# Price window: a sample application

Search for a Pokémon card and see what it really sells for in the UK. It runs on your own computer, opens in your browser, and is yours to change.

![A card in the price window](window.png)

## Start it

You need [Python](https://www.python.org/downloads/) 3.10 or newer and a [free key](https://whattrack.io/api/signup/).

**1.** [Download this repository](https://github.com/whattrack/whattrack-api/archive/refs/heads/main.zip), unpack it and open a terminal in the folder `examples/price-window`.

**2.** Type:

```sh
pip install whattrack
python app.py
```

**3.** Your browser opens. Paste your key, and type a card at the top: `charizard 199`.

On a Mac or on Linux it may be `pip3` and `python3`.

## What you see

- **Search** by name, number or both.
- **A card** with its prices, ungraded and graded: how many UK sales stand behind each one, the lowest, the highest and the day of the newest. A price that is an estimate says so.
- **Top movers now**, from live shows and eBay UK. They cost none of your requests.
- **What is left today.** A free key has 100 requests a day and prices that are one day old. Ask for the same card again and the window remembers the answer, so it costs nothing. [More requests and current prices](https://whattrack.io/api/#plans)

## How it works

| File | What it does |
|---|---|
| `app.py` | Asks the API with the [`whattrack`](https://pypi.org/project/whattrack/) package and gives the page its answers |
| `page/app.js` | Draws the page |
| `page/style.css` | The look. Change the colours in the first lines |
| `test_app.py` | The tests: `python -m unittest`. They need no key |

The part that asks for prices is short:

```python
wt = WhatTrack(key)
wt.search("charizard 199", limit=20)
wt.card(card_id)
```

## Your key and your data

The key stays on your computer, in the file `.whattrack/key` in your own folder. You can also set `WHATTRACK_KEY` instead. The page never gets the key: it asks `app.py`, and `app.py` asks the API. Please keep it that way if you build on this, and do not put the window on the internet: everybody who opens it would use your key.

Your searches go to the WhatTrack API, and the pictures of the cards come from whattrack.io when they are shown. Nothing else is sent, and nothing is counted or tracked by this program.

## Using it for more

With a free key it is for your own use, and the line “Prices by WhatTrack” at the bottom stays. Something that earns money needs the [Business plan](https://whattrack.io/api/#plans). The code is under the [MIT licence](../../LICENSE), the font Archivo under the [Open Font License](page/archivo-LICENSE.txt), the prices under the [API terms](https://whattrack.io/api/terms/). Prices are a guide, not a valuation.
