// The sample collection. Every card has its WhatTrack ID, which never changes: put your own cards here if you like.
const card = (id, name, set, number, count = 1) => ({ id, name, set, number, count });

export const SAMPLE = [
  card('5becd47a-9a84-44bf-a89f-4288247640b7', 'Charizard ex', '151', '199/165'),
  card('720c3a47-5eb0-44a5-9633-0c82d92e710b', 'Umbreon VMAX', 'Evolving Skies', '215/203'),
  card('011addd6-16ab-4f97-b2ba-6b0cc04de46d', 'Charizard', 'Base Set', '4/102'),
  card('bc3a0281-8b0a-447a-8873-f90ab3025f43', 'Gengar ex', '30th Celebration', '154/128', 2),
  card('aeda8ffc-e210-4ad2-b0e5-dc284146512d', 'Blastoise', 'Base Set', '2/102'),
  card('16978f00-5029-4daa-acaa-cf5358493351', 'Pikachu ex', '30th Celebration', '150/128', 2),
  card('a38d6174-f76c-4d96-b0cd-2240d204c29f', 'Rayquaza VMAX', 'Evolving Skies', '218/203'),
  card('a8f047b4-cab2-4265-88df-64b3dc38a0bd', 'Zapdos ex', '151', '202/165'),
  card('9e55e385-8568-48a3-8c06-635b2d64629b', 'Mew ex', '30th Celebration', '158/128'),
  card('11940fce-5cd1-49d8-bc31-eff870be4ed1', 'Alakazam', 'Base Set', '1/102'),
  card('91c25144-f8b0-4b38-b819-a5132c987fe4', 'Sylveon VMAX', 'Evolving Skies', '212/203'),
  card('577f7308-f922-438a-a86b-28384018d30f', 'Blastoise ex', '151', '200/165'),
  card('10d8dd54-c38a-4c9e-84ed-c2c7b20459b0', 'Clefairy', 'Base Set', '5/102'),
  card('0a479aef-edb4-4584-9b0d-84a07f639024', 'Sylveon ex', '30th Celebration', '153/128'),
  card('87575fbb-c111-400e-a979-6f7917f9f51d', 'Venusaur ex', '151', '198/165'),
  card('476906d5-394e-46ee-bdfd-a953bdf41480', 'Chansey', 'Base Set', '3/102'),
  card('de4bb734-e6c1-4da5-80b3-89e4f05e7e33', 'Alakazam ex', '151', '201/165'),
  card('7468f0c5-bfed-49da-9f2e-dda011fbe0e1', 'Charmander', 'Base Set', '46/102', 3),
  card('0d8e0d93-843a-43de-82e1-2418c2077ad1', 'Mew ex', '151', '205/165'),
  card('b671e249-a93a-4df2-92a8-b6dec3793b8b', 'Bulbasaur', 'Base Set', '44/102', 4),
];

// One search answers up to 50 cards with their prices and counts as one request.
// These four find the whole sample, so it costs 4 requests instead of 20.
export const SEARCHES = [
  { set: 'Base Set', ask: { set: 'BS' } },
  { set: '151', ask: { set: 'MEW', q: 'ex' } },
  { set: 'Evolving Skies', ask: { set: 'EVS', q: 'vmax' } },
  { set: '30th Celebration', ask: { set: '30C', q: 'ex' } },
];
