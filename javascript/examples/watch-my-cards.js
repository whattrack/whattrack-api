// Tell me when one of my cards moves.   node watch-my-cards.js <card id> <card id> ...
// Needs Node 22 and the plan Live: https://whattrack.io/api/#live
import { WhatTrack, pounds } from "whattrack";

const ids = process.argv.slice(2);
if (!ids.length) throw new Error("Which cards? node watch-my-cards.js <card id> <card id> ...");
const wt = new WhatTrack();
const names = new Map();
for (const id of ids) names.set(id, (await wt.card(id)).card.name);
const show = (pence) => (pence === null ? "no price" : pounds(pence));

for await (const m of wt.live(ids)) {
  if (m.type === "subscribed") console.log(`Watching ${m.cards} cards. Stop with Ctrl+C.`);
  if (m.type === "price") console.log(`${names.get(m.card_id) ?? m.card_id} (${m.finish}): ${show(m.was)} -> ${show(m.price)}${m.basis === "estimate" ? "  (our UK estimate)" : ""}`);
  if (m.type === "sale") console.log(`${names.get(m.card_id) ?? m.card_id} (${m.finish}) just sold for ${pounds(m.price)}`);
}
