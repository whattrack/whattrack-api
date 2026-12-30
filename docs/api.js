// Asks the WhatTrack price API. Docs: https://whattrack.io/api/docs/
const API = 'https://api.whattrack.io';

/** The API said no. `code` says why, `wait` how many seconds to wait. */
export class Fault extends Error {
  constructor(code, wait) { super(code); this.code = code; this.wait = wait; }
}

/** What is left of the plan, from the last answer */
export const limits = { left: null };

async function get(path, key) {
  let answer, body;
  try {
    // the key goes into the header, never into the address
    answer = await fetch(API + path, { headers: { Authorization: `Bearer ${key}` }, referrerPolicy: 'no-referrer' });
    body = await answer.json();
  } catch {
    throw new Fault('offline');
  }
  const left = answer.headers.get('X-Daily-Remaining');
  if (left !== null) limits.left = Number(left);
  if (!answer.ok) throw new Fault(body.error?.code, Number(answer.headers.get('Retry-After')) || 60);
  return body;
}

/** Up to 50 cards with their prices: one request. */
export const search = (key, ask) => get('/v2/cards?' + new URLSearchParams({ lang: 'en', limit: 50, ...ask }), key);

/** One card with all its prices: one request. */
export const card = (key, id) => get('/v2/cards/' + encodeURIComponent(id), key);

/** Is the key valid? Costs nothing. */
export async function usage(key) {
  const u = await get('/v2/usage', key);
  limits.left = u.left_today ?? limits.left;
}
