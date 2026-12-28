export type Finish = "normal" | "holo" | "reverse_holo" | (string & {});
export type Plan = "free" | "developer" | "business";

export interface Price {
  finish: Finish;
  /** The grading company, null for an ungraded card */
  grader: string | null;
  grade: string | null;
  /** In pence */
  price: number;
  /** How many UK sales it rests on, 0 for an estimate */
  sales: number;
  days: number | null;
  /** In pence */
  low: number | null;
  /** In pence */
  high: number | null;
  /** Real UK sales, or our UK estimate because we saw no UK sale lately */
  basis: "uk_sales" | "estimate";
  last_sold: string | null;
}
export interface Card {
  /** Never changes */
  id: string;
  game: string;
  lang: string;
  name: string;
  name_local: string | null;
  number: string | null;
  set: { code: string | null; name: string | null; released: string | null; total: number | null };
  variant: string | null;
  rarity: string | null;
  /** Empty if we have no price yet */
  prices: Price[];
}
export interface CardSet {
  game: string;
  lang: string;
  code: string | null;
  name: string | null;
  released: string | null;
  total: number | null;
  cards: number;
  with_price: number;
}
export interface Sale {
  card_id: string;
  finish: Finish;
  grader: string | null;
  grade: string | null;
  /** In pence */
  price: number;
  sold_at: string;
  place: string;
}
export interface Answer {
  currency: "GBP";
  /** The moment the prices are of. On the Free plan 24 hours ago */
  as_of: string;
  plan: Plan;
}
export interface Usage {
  plan: Plan;
  limits: { minute: number; day: number };
  used_today: number;
  left_today: number;
  days: { day: string; used: number }[];
}
export interface Limits {
  plan?: Plan;
  minuteLeft?: number;
  dayLeft?: number;
  /** Seconds */
  dayResetsIn?: number;
}

interface LiveChange {
  id: number;
  at: string;
  card_id: string;
  /** true if it happened while you were not connected */
  missed?: boolean;
}
export type LiveMessage =
  | { type: "subscribed"; cards: number; limit: number; unknown: string[]; last_id: number }
  | { type: "prices"; at: string; cards: Record<string, Price[]> }
  | (LiveChange & { type: "price"; finish: Finish; grader: string | null; grade: string | null; price: number | null; was: number | null; basis: "uk_sales" | "estimate" | null; sales: number })
  | (LiveChange & { type: "sale"; sale: string; finish: Finish; grader: string | null; grade: string | null; price: number; sold_at: string })
  | (LiveChange & { type: "correction"; sale: string; withdrawn: boolean; finish?: Finish; grader?: string | null; grade?: string | null; price?: number; sold_at?: string })
  | { type: "caught_up"; events: number; complete: boolean; last_id: number };

export interface Options {
  /** Default: the environment variable WHATTRACK_KEY */
  key?: string;
  baseUrl?: string;
  /** Milliseconds, default 20000 */
  timeout?: number;
  fetch?: typeof globalThis.fetch;
  /** Only for the live connection on Node older than 22 */
  WebSocket?: new (url: string) => any;
}

export class WhatTrack {
  constructor(options?: Options);
  /** What is left of your plan, from the last answer */
  limits: Limits;
  search(q?: string, options?: { lang?: string; set?: string; priced?: boolean; basis?: "uk_sales"; limit?: number; offset?: number }): Promise<Answer & { found: number; cards: Card[] }>;
  card(cardId: string, options?: { basis?: "uk_sales" }): Promise<Answer & { asked?: string; card: Card }>;
  /** Throws NoPriceYet if there is none */
  price(cardId: string, options?: { finish?: Finish; grader?: string | null; grade?: string | null; basis?: "uk_sales" }): Promise<Price>;
  prices(cardIds: Iterable<string>, options?: { basis?: "uk_sales" }): Promise<Answer & { cards: Record<string, { id: string; prices: Price[] }>; unknown: string[] }>;
  sets(options?: { lang?: string }): Promise<Answer & { sets: CardSet[] }>;
  /** Plan Business */
  sales(cardId?: string | null, options?: { days?: number; limit?: number; before?: string }): Promise<Answer & { id?: string; sales: Sale[]; next?: string | null }>;
  usage(): Promise<Usage>;
  /** Plan Live */
  live(cardIds: Iterable<string>, options?: { since?: number | string; signal?: AbortSignal }): AsyncGenerator<LiveMessage, void, void>;
}

export class WhatTrackError extends Error {
  code: string;
  status?: number;
  /** Seconds */
  retryAfter?: number;
}
export class WrongKey extends WhatTrackError {}
export class PlanNeeded extends WhatTrackError {}
export class NotFound extends WhatTrackError {}
export class NoPriceYet extends WhatTrackError {}
export class LimitReached extends WhatTrackError {}
export class Unavailable extends WhatTrackError {}

/** 2700 -> "£27.00" */
export function pounds(pence: number): string;
