// What is my collection worth?   node price-my-collection.js collection.csv
// Columns: card (as you would search for it), set, finish, count. Simple CSV, without commas inside a field.
import { readFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";
import { LimitReached, WhatTrack, pounds } from "whattrack";

const wt = new WhatTrack();
const [head, ...lines] = (await readFile(process.argv[2] ?? "collection.csv", "utf8")).replace(/^\uFEFF/, "").trim().split(/\r?\n/).map((l) => l.split(","));
const rows = lines.map((l) => Object.fromEntries(head.map((name, i) => [name.trim(), l[i]?.trim()])));

async function find({ card, set }) {
  while (true) {
    try {
      return (await wt.search(card, { set, lang: "en", limit: 50 })).cards;
    } catch (e) {
      if (!(e instanceof LimitReached) || e.code !== "minute_limit") throw e;
      console.log(`  ...waiting ${e.retryAfter} seconds, your plan allows only so many requests a minute`);
      await sleep((e.retryAfter ?? 60) * 1000);
    }
  }
}

let total = 0;
for (const row of rows) {
  const cards = await find(row), count = Number(row.count || 1);
  const fit = cards.length === 1 ? cards[0].prices.filter((p) => !p.grader && (!row.finish || p.finish === row.finish)) : [];
  let note;
  if (!cards.length) note = "no such card found";
  else if (cards.length > 1) note = `${cards.length} cards fit, add the number or the set`;
  else if (!fit.length) note = "no price yet";
  else if (fit.length > 1) note = `say which finish: ${fit.map((p) => p.finish).join(", ")}`;
  else {
    total += fit[0].price * count;
    note = fit[0].basis === "uk_sales" ? `from ${fit[0].sales} UK sale${fit[0].sales === 1 ? "" : "s"}` : "our UK estimate";
  }
  console.log(row.card.padEnd(32), String(count).padStart(3), "x", (fit.length === 1 ? pounds(fit[0].price) : "").padStart(10), "", note);
}
console.log(`\nTogether: ${pounds(total)}`);
