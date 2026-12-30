# My Collection: a sample application

20 Pokémon cards, what each one sells for in the UK, and what they are worth together. Add your own cards and it becomes your collection.

**[Open it](https://whattrack.github.io/whattrack-api/)** and paste your [free key](https://whattrack.io/api/signup/).

![My Collection with prices](my-collection.png)

It is a plain web page: no server, no build step, no other packages.

| File | What it does |
|---|---|
| `api.js` | Asks the API. The shortest example of how to call it from JavaScript |
| `cards.js` | The 20 cards, and the four searches that bring their prices |
| `app.js` | Draws the page and remembers your cards |
| `style.css` | The look. The colours are in the first lines |

## Few requests for many cards

One search answers up to 50 cards **with their prices** and counts as one request. The 20 cards come from four sets, so they cost 4 requests instead of 20. The page keeps the answers for the day, so opening it again costs nothing. A card you add yourself costs one request a day.

## Your key

It is saved in your browser, is sent to the WhatTrack API only, in the header and never in an address, and is gone when you press “Remove key”. There is no tracking.

**Never write a key into a page that others can open.** This page asks each visitor for their own. The API answers browser pages only from this address. For your own website, ask the API from your server, or start with the [price window](../examples/price-window), which runs on your computer.

## Licence

The code is under the [MIT licence](../LICENSE), the font Archivo under the [Open Font License](archivo-LICENSE.txt), the prices under the [API terms](https://whattrack.io/api/terms/). Prices are a guide, not a valuation.
