// Pokémon card prices in pounds. Docs: https://whattrack.io/api/docs/

/** Every error of this package. `code` is for your program, the text is for you. */
export class WhatTrackError extends Error {
  constructor(message, { code = "", status, retryAfter, cause } = {}) {
    super(message, cause === undefined ? undefined : { cause });
    this.name = new.target.name;
    Object.assign(this, { code, status, retryAfter });
  }
}
/** There is no key, or it is not valid. */
export class WrongKey extends WhatTrackError {}
/** Your plan does not include this. */
export class PlanNeeded extends WhatTrackError {}
/** There is no card with this id. */
export class NotFound extends WhatTrackError {}
/** We know the card, but have no price for it yet. */
export class NoPriceYet extends WhatTrackError {}
/** You asked too often. `retryAfter` says how many seconds to wait. */
export class LimitReached extends WhatTrackError {}
/** The API could not be reached, or cannot answer right now. */
export class Unavailable extends WhatTrackError {}

function fromAnswer(status, body, retryAfterHeader) {
  const code = body?.error?.code ?? "";
  const retryAfter = /^\d+$/.test(retryAfterHeader ?? "") ? Number(retryAfterHeader) : undefined;
  let message = body?.error?.message ?? `The API answered with status ${status}.`;
  let Kind = status >= 500 ? Unavailable : WhatTrackError;
  if (status === 401) { Kind = WrongKey; message += " Get a free key: https://whattrack.io/api/signup/"; }
  if (status === 403) { Kind = PlanNeeded; message += " Plans: https://whattrack.io/api/#plans"; }
  if (status === 404) Kind = NotFound;
  if (status === 429) { Kind = LimitReached; if (retryAfter) message += ` Try again in ${retryAfter} seconds.`; }
  return new Kind(message, { code, status, retryAfter });
}

/** 2700 -> "£27.00" */
export const pounds = (pence) => new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" }).format(pence / 100);

const sleep = (ms, signal) => new Promise((done) => {
  if (signal?.aborted) return done();
  const end = () => { clearTimeout(timer); signal?.removeEventListener("abort", end); done(); };
  const timer = setTimeout(end, ms);
  signal?.addEventListener("abort", end);
});
const env = (name) => globalThis.process?.env?.[name];
// Closing codes after which a new connection would not help
const FINAL = { 1008: LimitReached, 1009: WhatTrackError, 4001: WrongKey, 4003: PlanNeeded };

/**
 * A client for the WhatTrack price API. The key comes from the environment variable WHATTRACK_KEY.
 * Every method returns the answer as the docs show it. Prices are in pence.
 */
export class WhatTrack {
  #key; #base; #timeout; #fetch; #WebSocket;
  /** What is left of your plan, from the last answer. */
  limits = {};

  constructor({ key = env("WHATTRACK_KEY"), baseUrl = "https://api.whattrack.io", timeout = 20_000, fetch = globalThis.fetch, WebSocket = globalThis.WebSocket } = {}) {
    this.#key = (key ?? "").trim();
    if (!this.#key) throw new WrongKey("Set WHATTRACK_KEY to your key. Get a free one: https://whattrack.io/api/signup/", { code: "no_key" });
    this.#base = baseUrl.replace(/\/+$/, "");
    this.#timeout = timeout;
    this.#fetch = fetch;
    this.#WebSocket = WebSocket;
  }

  /** Find cards by name, number or both: search("pikachu 149"). With basis "uk_sales": real sales only, no estimates. */
  search(q = "", { lang, set, priced, basis, limit, offset } = {}) {
    return this.#call("/v2/cards", { q, lang, set, priced: priced ? 1 : undefined, basis, limit, offset });
  }

  /** One card with all its prices, or with basis "uk_sales" only those from UK sales. */
  card(cardId, { basis } = {}) {
    return this.#call(`/v2/cards/${encodeURIComponent(cardId)}`, { basis });
  }

  /** One single price of a card; the ungraded one unless you name grader and grade. Throws NoPriceYet if there is none. */
  async price(cardId, { finish, grader = null, grade = null, basis } = {}) {
    const { card } = await this.card(cardId, { basis });
    const fit = card.prices.filter((p) => (finish === undefined || p.finish === finish) && p.grader === grader && p.grade === grade);
    if (!fit.length) throw new NoPriceYet("We have no such price for this card yet.", { code: "no_price" });
    if (fit.length > 1) throw new WhatTrackError(`This card has several prices. Say which finish: ${fit.map((p) => p.finish).join(", ")}`, { code: "which_finish" });
    return fit[0];
  }

  /** Many cards at once, any number. Counts one request per card. With basis "uk_sales" a card without a UK sale has an empty list. */
  async prices(cardIds, { basis } = {}) {
    const ids = [...new Set(cardIds)];
    let whole = { cards: {}, unknown: [] };
    for (let i = 0; i < ids.length; i += 100) {
      const part = await this.#call("/v2/prices", {}, { ids: ids.slice(i, i + 100), basis });
      whole = { ...part, cards: { ...whole.cards, ...part.cards }, unknown: [...whole.unknown, ...part.unknown] };
    }
    return whole;
  }

  /** All sets, with how many cards each one has and how many of them have a price. */
  sets({ lang } = {}) {
    return this.#call("/v2/sets", { lang });
  }

  /** Single live-show sales, of one card or the newest of all. Plan Business. */
  sales(cardId, { days, limit, before } = {}) {
    return this.#call(cardId ? `/v2/cards/${encodeURIComponent(cardId)}/sales` : "/v2/sales", { days, limit, before });
  }

  /** Your plan, its limits and what you used. Costs nothing. */
  usage() {
    return this.#call("/v2/usage");
  }

  /**
   * Follow cards over the live connection, plan Live. Connects again by itself after a break and asks for what it missed.
   * To catch up after your own program was off, pass the `id` of the last message you handled as `since` (up to 24 hours back).
   */
  async *live(cardIds, { since, signal } = {}) {
    const cards = [...new Set(cardIds)];
    if (!cards.length) throw new TypeError("Give at least one card id.");
    if (!this.#WebSocket) throw new TypeError("The live connection needs Node 22 or newer, or pass a WebSocket: new WhatTrack({ WebSocket })");
    let worked = false;
    for (let tries = 0; !signal?.aborted; ) {
      let wait = 0;
      try {
        // A WebSocket here cannot send headers, so the key buys a ticket that is good once
        const { ticket } = await this.#call("/v2/live/ticket", {}, {});
        for await (const message of this.#connection(ticket, cards, since, signal)) {
          if (message.type === "error") throw new WhatTrackError(message.message, { code: message.code });
          if (message.type === "hello") continue;
          if (message.type === "subscribed") { worked = true; tries = 0; }
          yield message;
          // Moved on only after your program has handled the message: a break in between loses nothing
          if (["price", "sale", "correction"].includes(message.type)) since = typeof since === "number" ? Math.max(since, message.id) : message.id;
          else if (message.type === "caught_up" || (message.type === "subscribed" && since === undefined)) since = message.last_id;
        }
      } catch (error) {
        const passing = error instanceof Unavailable || (error instanceof LimitReached && error.status === 429);
        if (!worked || !passing) throw error;
        wait = (error.retryAfter ?? 0) * 1000;
      }
      tries += 1;
      await sleep(Math.max(wait, Math.min(60, 2 ** tries) * 1000 * (0.75 + Math.random() / 2)), signal);
    }
  }

  async *#connection(ticket, cards, since, signal) {
    const socket = new this.#WebSocket(`${this.#base.replace(/^http/, "ws")}/v2/live?ticket=${encodeURIComponent(ticket)}`);
    const queue = [];
    let wake = () => {}, heard = Date.now(), opened = false, over;
    const end = (reason) => { over ??= reason; wake(); };
    const abort = () => end({});
    // A line that died in silence sends no close: ask for a sign of life after a quiet minute
    const pulse = setInterval(() => {
      const quiet = Date.now() - heard;
      if (quiet > 90_000) end({});
      else if (quiet > 60_000 && socket.readyState === 1) socket.send('{"do":"list"}');
    }, 15_000);
    socket.onopen = () => {
      opened = true;
      for (let i = 0; i < cards.length; i += 1000) socket.send(JSON.stringify({ do: "subscribe", cards: cards.slice(i, i + 1000), since }));
    };
    socket.onmessage = ({ data }) => {
      heard = Date.now();
      const message = JSON.parse(data);
      if (message.type !== "list") queue.push(message);
      wake();
    };
    socket.onerror = () => {};
    socket.onclose = ({ code, reason }) => end({ code, reason, never: !opened });
    signal?.addEventListener("abort", abort);
    try {
      while (true) {
        while (queue.length && !signal?.aborted) yield queue.shift();
        if (signal?.aborted) return;
        if (over) break;
        await new Promise((go) => { wake = go; });
      }
      if (over.never) throw new Unavailable("The live connection could not be opened. Are three connections open already?", { code: "no_connection" });
      if (FINAL[over.code]) throw new FINAL[over.code](over.reason || "The connection was closed.", { code: `closed_${over.code}` });
      throw new Unavailable(over.reason || "The live connection was closed.", { code: "closed" });
    } finally {
      clearInterval(pulse);
      signal?.removeEventListener("abort", abort);
      socket.close();
    }
  }

  async #call(path, query = {}, body) {
    const url = new URL(this.#base + path);
    for (const [name, value] of Object.entries(query)) if (value !== undefined && value !== null && value !== "") url.searchParams.set(name, value);
    const headers = { Authorization: `Bearer ${this.#key}`, Accept: "application/json", "User-Agent": "whattrack-js/0.1.1" };
    if (body) headers["Content-Type"] = "application/json";
    for (let tries = 1; ; tries++) {
      let error;
      try {
        // No redirects, so the key cannot travel to another address
        const r = await this.#fetch(url, { method: body ? "POST" : "GET", headers, body: body && JSON.stringify(body), redirect: "error", signal: AbortSignal.timeout(this.#timeout) });
        this.#note(r.headers);
        if (r.ok) return await r.json();
        error = fromAnswer(r.status, await r.json().catch(() => null), r.headers.get("Retry-After"));
      } catch (cause) {
        error = new Unavailable(`The API could not be reached: ${cause.cause?.message ?? cause.message}`, { code: "no_connection", cause });
      }
      if (!(error instanceof Unavailable) || tries === 3) throw error;
      await sleep(1000);
    }
  }

  #note(h) {
    const number = (name) => (h.get(name) === null ? undefined : Number(h.get(name)));
    if (h.get("X-Plan")) this.limits = { plan: h.get("X-Plan"), minuteLeft: number("X-RateLimit-Remaining"), dayLeft: number("X-Daily-Remaining"), dayResetsIn: number("X-Daily-Reset") };
  }
}
