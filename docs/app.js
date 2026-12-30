// My Collection: a sample application for the WhatTrack price API. No server, no tracking, no other scripts.
import * as api from './api.js';
import { SAMPLE, SEARCHES } from './cards.js';

const SIGNUP = 'https://whattrack.io/api/signup/', PLANS = 'https://whattrack.io/api/#plans';
const HOUR = 3600e3;

// ---- what this browser remembers ----
const read = (name, other) => { try { return JSON.parse(localStorage.getItem('whattrack-' + name)) ?? other; } catch { return other; } };
const write = (name, value) => { try { value === null ? localStorage.removeItem('whattrack-' + name) : localStorage.setItem('whattrack-' + name, JSON.stringify(value)); } catch { /* a private window may refuse */ } };

let key = read('key', null);
let cards = read('cards', null) ?? structuredClone(SAMPLE);
let prices = read('prices', {}); // id: { until, list }
let run = 0; // a newer run stops an older one
let busy = false;

/** The prices of a card, or null if we have not asked today. */
const known = (id) => (prices[id]?.until > Date.now() ? prices[id].list : null);
function keep(answer) {
  // a free key gets yesterday's prices, so asking again the same day brings nothing new
  const until = Date.now() + (answer.plan === 'free' ? 24 : 1) * HOUR;
  for (const c of answer.cards ?? [answer.card]) if (cards.some((x) => x.id === c.id)) prices[c.id] = { until, list: c.prices };
  save();
}
function save() {
  prices = Object.fromEntries(Object.entries(prices).filter(([id, p]) => p.until > Date.now() && cards.some((c) => c.id === id)));
  write('cards', cards);
  write('prices', prices);
}

// ---- asking for the prices, with as few requests as possible ----
const missing = () => cards.filter((c) => !known(c.id));
function plan() {
  const need = missing(), searches = SEARCHES.filter((s) => need.filter((c) => c.set === s.set && SAMPLE.some((x) => x.id === c.id)).length > 1);
  const single = need.filter((c) => !searches.some((s) => s.set === c.set && SAMPLE.some((x) => x.id === c.id)));
  return { searches, single, requests: searches.length + single.length };
}

async function load() {
  const mine = ++run;
  const patient = async (question) => {
    for (;;) {
      try { return await question(); } catch (e) {
        if (e.code !== 'minute_limit' || mine !== run) throw e;
        say(`Your plan allows only so many requests a minute. The next prices come in ${e.wait} seconds.`);
        await new Promise((go) => setTimeout(go, e.wait * 1000));
        if (mine !== run) throw e;
        say('');
      }
    }
  };
  if (!key || !missing().length) return draw();
  busy = true; say(''); draw();
  try {
    for (const s of plan().searches) {
      const answer = await patient(() => api.search(key, { basis: 'uk_sales', ...s.ask }));
      if (mine !== run) return;
      keep(answer); draw();
    }
    for (const c of missing()) { // your own cards, and any the searches did not bring
      if (!cards.includes(c)) continue;
      const answer = await patient(() => api.card(key, c.id)).catch((e) => { if (e.code === 'no_card') return { card: { id: c.id, prices: [] } }; throw e; });
      if (mine !== run) return;
      keep(answer); draw();
    }
  } catch (e) {
    if (mine === run) fault(e);
  } finally {
    if (mine === run) { busy = false; draw(); }
  }
}

// ---- drawing ----
const $ = (id) => document.getElementById(id);
/** el('b', { class: 'x' }, 'text', child): text is always text, never HTML. */
function el(tag, more = {}, ...inside) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(more)) k.startsWith('on') ? e.addEventListener(k.slice(2), v) : v !== false && e.setAttribute(k, v);
  e.append(...inside.flat().filter((x) => x !== null && x !== undefined && x !== false && x !== ''));
  return e;
}
const pounds = (pence) => '£' + (pence / 100).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const FINISH = { normal: 'normal', holo: 'holo', reverse_holo: 'reverse holo' };
const printName = (p) => [p.grader ? `${p.grader} ${p.grade ?? ''}`.trim() : 'Ungraded', FINISH[p.finish] ?? p.finish?.replaceAll('_', ' ')].filter(Boolean).join(', ');
const printId = (p) => [p.finish, p.grader, p.grade].join('|');
const from = (p) => (p.basis === 'uk_sales' ? `${p.sales} UK sale${p.sales === 1 ? '' : 's'}` : 'our estimate');

// The ordinary print comes first: a first edition can cost many times as much.
const rare = (p) => ({ normal: 0, holo: 0, reverse_holo: 1 })[p.finish] ?? 2;

/** The price of the print you own. Until you say which: ungraded, the ordinary print, from UK sales if there are any. */
function priceOf(c) {
  const list = known(c.id) ?? [];
  return list.find((p) => printId(p) === c.print)
    ?? list.filter((p) => !p.grader).sort((a, b) => rare(a) - rare(b) || (b.basis === 'uk_sales') - (a.basis === 'uk_sales') || b.sales - a.sales)[0] ?? null;
}

function picture(id) {
  const img = el('img', { alt: '', loading: 'lazy', src: `https://whattrack.io/card/img/${encodeURIComponent(id)}?big` });
  img.addEventListener('error', () => img.classList.add('none'));
  return el('span', { class: 'pic' }, img);
}

function drawCard(c) {
  const list = known(c.id), p = priceOf(c);
  const change = (by) => () => { c.count = Math.min(999, Math.max(1, c.count + by)); save(); draw(); };
  const value = p ? el('strong', {}, pounds(p.price * c.count)) : el('span', { class: 'wait' }, list ? 'No price yet' : busy ? 'Asking …' : '£ –');
  return el('li', { class: 'card' }, picture(c.id),
    el('b', {}, c.name), el('small', {}, `${c.set} ${c.number}`),
    p && el('small', {}, `${c.count > 1 ? pounds(p.price) + ' each, ' : ''}${from(p)}`),
    list?.length > 1 && el('select', { 'aria-label': `Which ${c.name} do you have?`, onchange: (e) => { c.print = e.target.value; save(); draw(); } },
      list.map((x) => { const o = el('option', { value: printId(x) }, printName(x)); o.selected = x === p; return o; })),
    el('span', { class: 'value' }, value, el('span', { class: 'many' },
      el('button', { 'aria-label': `One ${c.name} less`, onclick: change(-1), disabled: c.count < 2 && '' }, '−'), el('span', {}, c.count), el('button', { 'aria-label': `One ${c.name} more`, onclick: change(1) }, '+'))),
    el('button', { class: 'off', title: 'Remove', 'aria-label': `Remove ${c.name}`, onclick: () => { cards = cards.filter((x) => x !== c); save(); draw(); } }, '×'));
}

function drawBox() {
  if (!key) {
    const input = el('input', { type: 'password', id: 'key', placeholder: 'wtk_...', autocomplete: 'off', spellcheck: 'false', required: '' });
    return [el('h2', {}, 'See what this collection is worth'),
      el('p', {}, 'Real UK prices, from live shows and other UK sales. All you need is a free key: one minute, no payment card.'),
      el('a', { class: 'btn big', href: SIGNUP, target: '_blank', rel: 'noopener' }, 'Get my free key'),
      el('label', { for: 'key' }, 'Then paste it here'),
      el('form', { onsubmit: (e) => { e.preventDefault(); useKey(input.value.trim()); } }, input, el('button', { class: 'btn plain' }, 'Show prices')),
      el('small', {}, 'The key stays in this browser and is sent to the WhatTrack API only. ', el('span', { id: 'cost' }, cost()))];
  }
  const need = plan().requests;
  return [el('h2', {}, busy ? 'Getting your prices …' : need ? 'Some prices are missing' : 'Your prices are in'),
    el('p', {}, need && !busy ? cost() : 'They stay in this browser for the day, so coming back costs nothing. Each card you add costs one request a day.'),
    api.limits.left !== null && el('p', {}, el('b', {}, `${api.limits.left.toLocaleString('en-GB')} requests left today`)),
    el('p', { class: 'row' }, need && !busy ? el('button', { class: 'btn', onclick: load }, 'Get the prices') : null,
      el('a', { class: 'btn plain', href: PLANS, target: '_blank', rel: 'noopener' }, 'More requests'),
      el('button', { class: 'link', onclick: removeKey }, 'Remove key')),
    el('small', {}, 'The key is saved in this browser and is sent to the WhatTrack API only. On a shared computer, remove it when you are done.')];
}
const cost = () => { const n = plan().requests; return n ? `These prices cost ${n} of your requests${n === 1 ? '' : ', once a day'}.` : ''; };

function draw() {
  const count = cards.reduce((n, c) => n + c.count, 0), priced = cards.map((c) => [c, priceOf(c)]).filter(([, p]) => p);
  $('count').textContent = count ? `${count} card${count === 1 ? '' : 's'}, ${cards.length} different` : 'No cards yet. Add your first one below.';
  $('total').textContent = priced.length ? pounds(priced.reduce((sum, [c, p]) => sum + p.price * c.count, 0)) : '£ ?';
  const guess = priced.filter(([, p]) => p.basis !== 'uk_sales').length;
  $('basis').textContent = !priced.length ? 'Its value in the UK, card by card'
    : [priced.length < cards.length && `${priced.length} of ${cards.length} cards have a price.`, guess ? `${priced.length - guess} from UK sales, ${guess} from our estimate.` : 'From UK sales.'].filter(Boolean).join(' ');
  if (!key && $('key')) $('cost').textContent = cost(); // you may be typing: leave the field alone
  else $('box').replaceChildren(...drawBox().filter(Boolean));
  $('cards').replaceChildren(...cards.map(drawCard));
}

// ---- what you can do ----
function say(text, bad) { $('say').textContent = text; $('say').hidden = !text; $('say').classList.toggle('bad', !!bad); }
function fault(e) {
  const hours = Math.max(1, Math.round((e.wait ?? 0) / 3600));
  say({
    wrong_key: 'This key is not valid. Please check it.',
    day_limit: `You have used today's requests. New ones come in about ${hours} hour${hours === 1 ? '' : 's'}.`,
    minute_limit: `That was quick. Please wait ${e.wait} seconds and try again.`,
    offline: 'WhatTrack could not be reached. Check your internet connection and try again.',
  }[e.code] ?? 'Something went wrong. Please try again.', true);
}

async function useKey(text) {
  try {
    if (!/^wtk_[\w-]+$/.test(text)) throw new api.Fault('wrong_key');
    await api.usage(text);
  } catch (e) { return fault(e); }
  key = text; write('key', key); $('box').replaceChildren();
  load();
}
function removeKey() {
  run++; busy = false; key = null; prices = {}; api.limits.left = null;
  write('key', null); save(); say(''); $('found').replaceChildren(); draw();
}

$('find').addEventListener('submit', async (e) => {
  e.preventDefault();
  const q = $('q').value.trim();
  if (!q) return;
  if (!key) { say('Searching needs your free key. Get it above, it takes a minute.'); return $('key').focus(); }
  say('');
  let answer;
  try { answer = await api.search(key, { q, limit: 12 }); } catch (x) { return fault(x); }
  const close = () => { $('found').replaceChildren(); $('q').value = ''; };
  const add = (c) => () => {
    const mine = cards.find((x) => x.id === c.id);
    if (mine) mine.count++;
    else cards.unshift({ id: c.id, name: c.name, set: c.set.name, number: c.number + (c.set.total && /^\d+$/.test(c.number) ? '/' + c.set.total : ''), count: 1 });
    keep({ plan: answer.plan, card: c }); // the search brought its prices too
    close(); draw();
  };
  $('found').replaceChildren(answer.cards.length
    ? el('ul', { class: 'found' }, answer.cards.map((c) => el('li', {}, picture(c.id), el('span', {}, el('b', {}, c.name), el('small', {}, `${c.set.name} ${c.number}`)), el('button', { class: 'btn', onclick: add(c) }, 'Add'))))
    : el('p', { class: 'muted' }, 'No card found. Try its name and its number, like charizard 199.'),
  el('p', { class: 'row' }, answer.found > answer.cards.length && el('span', { class: 'muted' }, 'There are more. Add the number to find yours.'), el('button', { class: 'link', onclick: close }, 'Close')));
  draw();
});
$('empty').addEventListener('click', () => { run++; busy = false; cards = []; save(); draw(); });
$('sample').addEventListener('click', () => { cards = structuredClone(SAMPLE); save(); load(); });

load();
