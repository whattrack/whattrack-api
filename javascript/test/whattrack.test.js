// Runs without a key and without the internet: a stand-in for fetch and for WebSocket plays the API.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { LimitReached, NoPriceYet, NotFound, PlanNeeded, Unavailable, WhatTrack, WhatTrackError, WrongKey, pounds } from "../index.js";

const KEY = "test-key";
const ungraded = { grader: null, grade: null };
const card = { id: "a", name: "Pikachu", prices: [{ finish: "holo", price: 2700, ...ungraded }, { finish: "holo", price: 9900, grader: "X", grade: "10" }] };

function api(...answers) {
  const seen = [];
  const fetch = async (url, options) => {
    seen.push({ path: url.pathname + url.search, ...options });
    const next = answers.shift();
    if (next instanceof Error) throw next;
    const [status, body, headers] = next;
    return new Response(JSON.stringify(typeof body === "function" ? body(JSON.parse(options.body)) : body), { status, headers });
  };
  return { seen, wt: new WhatTrack({ key: KEY, fetch }) };
}
const fault = (status, code, headers) => [status, { error: { code, message: "Words." } }, headers];

/** Makes every pause pass at once and notes how long it would have been. */
function noPauses(t) {
  const waits = [], real = globalThis.setTimeout;
  t.mock.method(globalThis, "setTimeout", (f, ms) => { waits.push(ms); return real(f, 0); });
  return waits;
}

test("search", async () => {
  const { wt, seen } = api([200, { found: 1, cards: [card] }, { "X-Plan": "free", "X-Daily-Remaining": "99", "X-RateLimit-Remaining": "9", "X-Daily-Reset": "60" }]);
  assert.equal((await wt.search("pikachu 4/102", { priced: true })).cards[0].id, "a");
  assert.equal(seen[0].path, "/v2/cards?q=pikachu+4%2F102&priced=1");
  assert.equal(seen[0].headers.Authorization, `Bearer ${KEY}`);
  assert.equal(seen[0].redirect, "error");
  assert.deepEqual(wt.limits, { plan: "free", minuteLeft: 9, dayLeft: 99, dayResetsIn: 60 });
});

test("one price", async () => {
  const ok = [200, { card }];
  const { wt } = api(ok, ok, ok, [200, { card: { prices: [...card.prices, { finish: "normal", price: 1, ...ungraded }] } }]);
  assert.equal((await wt.price("a")).price, 2700);
  assert.equal((await wt.price("a", { grader: "X", grade: "10" })).price, 9900);
  await assert.rejects(wt.price("a", { finish: "reverse_holo" }), NoPriceYet);
  await assert.rejects(wt.price("a"), /holo, normal/);
});

test("many cards go in parts of 100", async () => {
  const part = [200, (b) => ({ currency: "GBP", cards: Object.fromEntries(b.ids.filter((i) => i !== "7").map((id) => [id, { id, prices: [] }])), unknown: b.ids.filter((i) => i === "7") })];
  const { wt, seen } = api(part, part, part);
  const r = await wt.prices([...Array(250).keys(), 1, 2].map(String));
  assert.deepEqual(seen.map((s) => JSON.parse(s.body).ids.length), [100, 100, 50]);
  assert.deepEqual([Object.keys(r.cards).length, r.unknown, r.currency], [249, ["7"], "GBP"]);
});

test("UK sales only", async () => {
  const none = [200, { cards: {}, unknown: [] }];
  const { wt, seen } = api([200, {}], [200, { card: { ...card, prices: card.prices.slice(0, 1) } }], none, none);
  await wt.search("x", { basis: "uk_sales" });
  await wt.price("a", { basis: "uk_sales" });
  await wt.prices(["a"], { basis: "uk_sales" });
  await wt.prices(["a"]);
  assert.deepEqual(seen.slice(0, 2).map((s) => s.path), ["/v2/cards?q=x&basis=uk_sales", "/v2/cards/a?basis=uk_sales"]);
  assert.deepEqual(seen.slice(2).map((s) => JSON.parse(s.body)), [{ ids: ["a"], basis: "uk_sales" }, { ids: ["a"] }]);
});

test("other addresses", async () => {
  const calls = [[(w) => w.sets({ lang: "ja" }), "/v2/sets?lang=ja"], [(w) => w.usage(), "/v2/usage"], [(w) => w.sales("a", { days: 7 }), "/v2/cards/a/sales?days=7"], [(w) => w.sales(null, { before: "1.5" }), "/v2/sales?before=1.5"], [(w) => w.card("../x"), "/v2/cards/..%2Fx"]];
  for (const [call, path] of calls) {
    const { wt, seen } = api([200, {}]);
    await call(wt);
    assert.equal(seen[0].path, path);
  }
});

test("errors are clear", async () => {
  for (const [status, code, Kind] of [[401, "wrong_key", WrongKey], [403, "plan", PlanNeeded], [404, "no_card", NotFound], [400, "bad_request", WhatTrackError]]) {
    await assert.rejects(api(fault(status, code)).wt.card("a"), (e) => e.constructor === Kind && e.code === code && e.status === status && e.name === Kind.name);
  }
  await assert.rejects(api(fault(429, "minute_limit", { "Retry-After": "17" })).wt.card("a"), (e) => e instanceof LimitReached && e.retryAfter === 17 && /17 seconds/.test(e.message));
});

test("tries again when the API is away", async (t) => {
  noPauses(t);
  assert.equal((await api(new TypeError("fetch failed"), fault(503, "starting"), [200, { card }]).wt.card("a")).card.id, "a");
  await assert.rejects(api(...Array(3).fill(fault(503, "starting"))).wt.card("a"), Unavailable);
});

test("the key", () => {
  const before = process.env.WHATTRACK_KEY;
  delete process.env.WHATTRACK_KEY;
  assert.throws(() => new WhatTrack(), /WHATTRACK_KEY/);
  process.env.WHATTRACK_KEY = KEY;
  assert.doesNotMatch(JSON.stringify(new WhatTrack()), new RegExp(KEY));
  if (before === undefined) delete process.env.WHATTRACK_KEY; else process.env.WHATTRACK_KEY = before;
});

test("one version everywhere", async () => {
  const { version } = JSON.parse(await readFile(new URL("../../package.json", import.meta.url), "utf8"));
  const { wt, seen } = api([200, {}]);
  await wt.usage();
  assert.equal(seen[0].headers["User-Agent"], `whattrack-js/${version}`);
  assert.equal((await readFile(new URL("../../python/src/whattrack/_version.py", import.meta.url), "utf8")).trim(), `__version__ = "${version}"`);
});

test("pounds", () => assert.deepEqual([pounds(5), pounds(123456)], ["£0.05", "£1,234.56"]));

// ---- the live connection ----
const on = { type: "subscribed", cards: 1, limit: 500, unknown: [], last_id: 10 };
/** Each script plays one connection: messages, then a closing code. null = never opens. */
function live(t, scripts, options) {
  const asks = [], urls = [], waits = noPauses(t);
  class Socket {
    readyState = 0;
    constructor(url) {
      urls.push(url);
      const script = scripts.shift();
      setImmediate(() => {
        if (!script) return this.onclose({ code: 1006, reason: "" });
        this.readyState = 1;
        this.onopen();
        for (const m of script.filter((x) => typeof x === "object")) this.onmessage({ data: JSON.stringify(m) });
        const code = script.find((x) => typeof x === "number");
        if (code) this.onclose({ code, reason: "Why." });
      });
    }
    send(text) { asks.push(JSON.parse(text)); }
    close() {}
  }
  const fetch = async (url, o) => (assert.equal(url.pathname + o.method, "/v2/live/ticketPOST"), Response.json({ ticket: "t/1", seconds: 60 }));
  const run = async () => {
    const got = [];
    try {
      for await (const m of new WhatTrack({ key: KEY, fetch, WebSocket: Socket }).live(["a"], options)) {
        got.push(m);
        if (m.last) break;
      }
    } catch (e) { got.push(e); }
    return got;
  };
  return { asks, urls, waits, run };
}

test("live: connects again and catches up", async (t) => {
  const l = live(t, [[{ type: "hello" }, on, { type: "price", id: 12, card_id: "a" }, 1012], [on, { type: "caught_up", last_id: 15 }, 1006], [{ ...on, last: true }]]);
  assert.deepEqual((await l.run()).map((m) => m.type), ["subscribed", "price", "subscribed", "caught_up", "subscribed"]);
  assert.deepEqual(l.asks.map((a) => a.since), [undefined, 12, 15]);
  assert.equal(l.urls[0], "wss://api.whattrack.io/v2/live?ticket=t%2F1");
  assert.equal(l.waits.filter((w) => w > 1000 && w < 3000).length, 2);
});

test("live: starts where you stopped", async (t) => {
  const l = live(t, [[on, 1012], [{ ...on, last: true }]], { since: 7 });
  await l.run();
  assert.deepEqual(l.asks.map((a) => a.since), [7, 7]);
});

test("live: stops when it must", async (t) => {
  for (const [code, Kind] of [[4001, WrongKey], [4003, PlanNeeded], [1008, LimitReached]]) assert.equal((await live(t, [[on, code]]).run()).at(-1).constructor, Kind);
  assert.equal((await live(t, [[{ type: "error", code: "card_limit", message: "Too many." }]]).run())[0].code, "card_limit");
  assert.ok((await live(t, [null]).run())[0] instanceof Unavailable);
});

test("live: a signal ends it", async (t) => {
  const stop = new AbortController();
  const l = live(t, [[on]], { signal: stop.signal });
  setImmediate(() => setImmediate(() => setImmediate(() => stop.abort())));
  assert.ok((await l.run()).length <= 1);
});
