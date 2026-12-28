# whattrack

Pokémon card prices in pounds, for over 100,000 cards. The Python client for the [WhatTrack price API](https://whattrack.io/api/).

```python
from whattrack import WhatTrack, pounds

wt = WhatTrack()  # the key comes from WHATTRACK_KEY
card = wt.search("pikachu ex 149")["cards"][0]
p = wt.price(card["id"], "holo")
print(f"{card['name']}: {pounds(p['price'])} from {p['sales']} UK sales")
```

Get a free key at [whattrack.io/api/signup](https://whattrack.io/api/signup/). Everything else is in the [docs](https://whattrack.io/api/docs/).

The code is under the MIT licence; the prices stay under the [API terms](https://whattrack.io/api/terms/). Made by HiveCore Ltd, not affiliated with Nintendo or The Pokémon Company.
