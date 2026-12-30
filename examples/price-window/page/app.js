// The page. It asks app.py on your own computer, never the WhatTrack API itself: that is how your key stays out of here.
async function get(path, options) {
  const r = await fetch(path, options).catch(() => { throw { code: 'stopped' }; });
  const answer = await r.json();
  if (!r.ok) throw answer;
  return answer;
}
const back = {
  state: () => get('/api/state'),
  search: (q) => get('/api/search?q=' + encodeURIComponent(q)),
  card: (id) => get('/api/card/' + encodeURIComponent(id)),
  movers: () => get('/api/movers'),
  saveKey: (key) => get('/api/key', { method: 'POST', body: JSON.stringify({ key }) }),
  removeKey: () => get('/api/key', { method: 'POST', body: '{}' }),
};
const SITE = { signup: 'https://whattrack.io/api/signup/', plans: 'https://whattrack.io/api/#plans' };

const $ = (id) => document.getElementById(id);
const page = $('page');
const LANG = { en: 'English', ja: 'Japanese', ko: 'Korean', 'zh-Hans': 'Simplified Chinese', 'zh-Hant': 'Traditional Chinese' };
const FINISH = { normal: 'Normal', holo: 'Holo', reverse_holo: 'Reverse holo' };
let turn = 0; // an answer that comes after you have moved on is not shown

/** el('b', {class: 'up'}, 'text', child): text is always text, never HTML. */
function el(tag, more = {}, ...inside) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(more)) k.startsWith('on') ? e.addEventListener(k.slice(2), v) : e.setAttribute(k, v);
  e.append(...inside.flat().filter((x) => x !== null && x !== undefined && x !== false && x !== ''));
  return e;
}
const link = (to, text, plain) => el('a', { class: plain ? 'btn plain' : 'btn', href: to, target: '_blank', rel: 'noopener' }, text);
const show = (...inside) => { page.replaceChildren(...inside); page.scrollTop = 0; };
const pounds = (pence) => '£' + (pence / 100).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const day = (iso) => new Date(iso + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const waiting = (s) => (s < 5400 ? `${Math.max(1, Math.round(s / 60))} minutes` : `about ${Math.round(s / 3600)} hours`);
const finish = (f) => FINISH[f] ?? f.replaceAll('_', ' ').replace(/^./, (x) => x.toUpperCase());
const number = (c) => (c.number ? c.number + (c.set.total && /^\d+$/.test(c.number) ? '/' + c.set.total : '') : '');
const sales = (n) => `${n} UK sale${n === 1 ? '' : 's'}`;

function picture(id, big) {
  const img = el('img', { alt: '', loading: 'lazy', src: `https://whattrack.io/card/img/${id}${big ? '?big' : ''}` });
  img.addEventListener('error', () => img.classList.add('none'));
  return el('span', { class: 'pic' }, img);
}

// The ordinary print comes first: a first edition can cost many times as much.
const rare = (p) => ({ normal: 0, holo: 0, reverse_holo: 1 })[p.finish] ?? 2;

/** The price shown first: ungraded, the ordinary print, from UK sales if there are any, most sales first. */
function first(prices) {
  const plain = prices.filter((p) => !p.grader);
  return [...plain].sort((a, b) => rare(a) - rare(b) || (b.basis === 'uk_sales') - (a.basis === 'uk_sales') || b.sales - a.sales)[0] ?? null;
}

function status(s) {
  $('day').textContent = !s.key ? 'Live shows, real UK prices' : s.plan === 'free' ? "Free key: yesterday's prices" : s.plan ? 'Current prices' : '';
  $('left').textContent = s.key && s.left !== null && s.left !== undefined ? `${s.left.toLocaleString('en-GB')} requests left today` : '';
}
const refresh = async () => { const s = await back.state().catch(() => ({ key: true, plan: null })); status(s); return s; };

function fault(e) {
  const code = e?.code ?? '';
  const text = {
    no_key: 'Add your free key first.',
    wrong_key: 'This key is not valid. Please check it in the settings.',
    day_limit: `You have used today's requests. New ones come ${e?.wait ? 'in ' + waiting(e.wait) : 'tomorrow'}. Cards you opened today still open.`,
    minute_limit: `That was quick. Please wait ${e?.wait ?? 60} seconds and try again.`,
    stopped: 'The program app.py is not running any more. Please start it again.',
    offline: 'WhatTrack could not be reached. Check your internet connection and try again.',
  }[code] ?? 'Something went wrong. Please try again.';
  const more = code === 'wrong_key' || code === 'no_key' ? el('button', { class: 'btn', onclick: settings }, 'Open settings')
    : code === 'day_limit' ? link(SITE.plans, 'See the plans') : null;
  return el('div', { class: 'panel' }, el('p', { class: 'say bad' }, text), more && el('div', {}, more));
}

/** Runs one question and shows its answer, unless something else was asked meanwhile. */
async function ask(question, draw) {
  const mine = ++turn;
  show(el('p', { class: 'muted' }, 'One moment …'));
  try {
    const answer = await question();
    if (mine === turn) show(...draw(answer));
  } catch (e) {
    if (mine === turn) show(fault(e));
  }
  refresh();
}

const line = (id, name, small, amount, note) =>
  el('li', {}, el('button', { class: 'card', onclick: () => card(id) }, picture(id),
    el('span', {}, el('b', {}, name), small.map((x) => el('small', {}, x))), el('span', { class: 'amt' }, amount, el('small', {}, note))));

function mover(m) {
  const change = Math.round(m.percent);
  return line(m.id, m.name, [[m.set, m.number].filter(Boolean).join(' '), [m.finish && finish(m.finish), m.marketplace === 'live_show' ? 'Live shows' : m.marketplace === 'ebay' ? 'eBay UK' : '', `${m.sales_now} sales now, ${m.sales_before} before`].filter(Boolean).join(' · ')],
    el('b', { class: change > 0 ? 'up' : 'down' }, `${change > 0 ? '▲' : '▼'} ${Math.abs(change)}%`), `${pounds(m.was)} → ${pounds(m.now)}`);
}

const side = (title, list) => el('section', {}, el('h2', {}, title), list.length ? el('ul', {}, list.map(mover)) : el('p', { class: 'muted' }, 'No card moved enough right now.'));

async function home() {
  const mine = ++turn;
  $('q').value = '';
  const s = await refresh();
  if (mine !== turn) return;
  if (!s.key) return welcome();
  try {
    const m = await back.movers();
    if (mine !== turn) return;
    show(el('div', { class: 'head' }, el('h1', {}, 'Top movers now'), el('p', { class: 'muted' }, `From UK sales, ${new Date(m.made).toLocaleString('en-GB', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}`)),
      el('div', { class: 'two' }, side('Going up', m.up), side('Going down', m.down)));
  } catch {
    if (mine === turn) show(el('div', { class: 'panel' }, el('h2', {}, 'What is your card worth?'), el('p', {}, 'Type its name or number at the top and press Enter.')));
  }
}

function search(q) {
  ask(() => back.search(q), (a) => {
    if (!a.cards.length) return [el('div', { class: 'panel' }, el('h2', {}, `Nothing found for “${q}”`), el('p', {}, 'Try the name and the number from the card, for example “charizard 199”.'))];
    return [el('div', { class: 'head' }, el('h1', {}, `“${q}”`), el('p', { class: 'muted' }, a.found > a.cards.length ? `First ${a.cards.length} of ${a.found.toLocaleString('en-GB')}. Add the number to find yours.` : a.cards.length === 1 ? '1 card' : `${a.cards.length} cards`)),
      el('ul', {}, a.cards.map((c) => {
        const p = first(c.prices);
        return line(c.id, c.name, [[c.set.name, number(c)].filter(Boolean).join(' '), [LANG[c.lang] ?? c.lang, c.variant, c.rarity].filter(Boolean).join(' · ')],
          p ? el('b', {}, pounds(p.price)) : '', p ? (p.basis === 'uk_sales' ? sales(p.sales) : 'estimate') : c.prices.length ? 'graded only' : 'no price yet');
      }))];
  });
}

function card(id) {
  ask(() => back.card(id), ({ card: c }) => {
    const p = first(c.prices);
    const from = p && (p.basis === 'uk_sales' ? `Price from ${sales(p.sales)}, ungraded` : 'Our estimate, ungraded');
    const table = c.prices.length > 0 && el('table', {}, el('thead', {}, el('tr', {}, ['Card', 'Price', 'From', 'Sold between', 'Newest'].map((x) => el('th', {}, x)))),
      el('tbody', {}, [...c.prices].sort((a, b) => !!a.grader - !!b.grader || b.price - a.price).map((x) => el('tr', {},
        el('td', {}, x.grader ? `${x.grader} ${x.grade}, ${finish(x.finish).toLowerCase()}` : `Ungraded, ${finish(x.finish).toLowerCase()}`), el('td', { class: 'n' }, pounds(x.price)),
        el('td', {}, x.basis === 'uk_sales' ? sales(x.sales) : 'Estimate'), el('td', {}, x.low !== null && x.high !== null ? `${pounds(x.low)} and ${pounds(x.high)}` : ''), el('td', {}, x.last_sold ? day(x.last_sold) : '')))));
    return [el('div', { class: 'one' }, picture(c.id, true), el('div', {},
      el('p', { class: 'muted' }, c.set.name ?? ''), el('h1', {}, c.name), el('p', { class: 'muted' }, [number(c), c.variant, c.rarity, LANG[c.lang] ?? c.lang].filter(Boolean).join(' · ')),
      p ? [el('p', { class: 'from' }, from + (c.prices.filter((x) => !x.grader).length > 1 ? `, ${finish(p.finish).toLowerCase()}` : '')), el('div', { class: 'price' }, pounds(p.price)),
        p.low !== null && p.high !== null && el('p', { class: 'muted' }, `Sold between ${pounds(p.low)} and ${pounds(p.high)}` + (p.last_sold ? `, newest on ${day(p.last_sold)}` : ''))]
        : el('div', {}, el('div', { class: 'price none' }, c.prices.length ? 'No ungraded price yet' : 'No price yet')),
      table, link('https://whattrack.io/card/' + c.id, 'See it on whattrack.io')))];
  });
}

function keyForm(button) {
  const input = el('input', { type: 'password', placeholder: 'wtk_…', autocomplete: 'off', spellcheck: 'false', required: '' });
  const said = el('p', { class: 'say bad', hidden: '' });
  return el('form', { onsubmit: async (e) => {
    e.preventDefault();
    said.hidden = true;
    try {
      await back.saveKey(input.value.trim());
      input.value = '';
      home();
    } catch (x) {
      said.textContent = {
        wrong_key: 'This key is not valid. Please copy it again, it starts with wtk_.',
        minute_limit: `Too many requests at once, so the key was not saved. Please try again in ${x?.wait ?? 60} seconds.`,
        offline: 'WhatTrack could not be reached, so the key was not saved. Please try again.',
        stopped: 'The program app.py is not running any more. Please start it again.',
      }[x?.code] ?? 'The key could not be saved. Please try again.';
      said.hidden = false;
    }
  } }, el('label', {}, 'Your key', input), said, el('div', { class: 'row' }, el('button', { class: 'btn' }, button)));
}

function welcome() {
  show(el('div', { class: 'panel' }, el('h1', {}, 'What is your card worth?'),
    el('p', {}, 'Real UK prices for Pokémon cards, from live shows and other UK sales. To start you need a free key. It takes a minute, and no payment card.'),
    el('ol', {}, el('li', {}, 'Get your free key on our website.'), el('li', {}, 'Paste it here.')),
    el('div', {}, link(SITE.signup, 'Get a free key')), keyForm('Start')));
}

async function settings() {
  const mine = ++turn;
  const s = await refresh();
  if (mine !== turn) return;
  show(el('div', { class: 'panel' }, el('h1', {}, 'Settings'),
    s.key ? el('p', { class: 'say' }, `Your key is saved on this computer.${s.plan ? ` Plan: ${s.plan[0].toUpperCase() + s.plan.slice(1)}.` : ''}`)
      : el('p', {}, 'You need a free key from whattrack.io.'),
    keyForm(s.key ? 'Save new key' : 'Save key'),
    el('p', { class: 'muted' }, 'The key is kept in a file in your own folder on this computer. It goes to WhatTrack only and to nobody else.'),
    el('div', { class: 'row' }, link(s.key ? SITE.plans : SITE.signup, s.key ? 'See the plans' : 'Get a free key', true),
      s.key && el('button', { class: 'btn plain', onclick: async () => { await back.removeKey(); home(); } }, 'Remove key')),
    el('p', { class: 'muted' }, 'Prices are a guide, not a valuation.')));
}

$('find').addEventListener('submit', (e) => { e.preventDefault(); const q = $('q').value.trim(); if (q) search(q); });
$('home').addEventListener('click', home);
$('settings').addEventListener('click', settings);
home();
