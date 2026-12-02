// The planet of topics: one city for each topic, two continents, roads between neighbours.

const RAD = Math.PI / 180;

export const onSphere = (lon, lat) => [Math.cos(lat) * Math.sin(lon), Math.sin(lat), Math.cos(lat) * Math.cos(lon)];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const angleBetween = (a, b) => Math.acos(Math.max(-1, Math.min(1, dot(a, b))));
const unit = (v) => v.map((n) => n / Math.hypot(...v));
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

// v: the middle, r: how far from it (in radians) the cities are, slots: how many cities fill it
export const CONTINENTS = {
  ma: { v: onSphere(-34 * RAD, 10 * RAD), r: 0.66, slots: 28 },
  cj: { v: onSphere(56 * RAD, 8 * RAD), r: 0.58, slots: 22 },
};

// The order in which the cities were founded. It decides their places, so cities never move:
// do not change it, add the id of a new topic to the end.
export const FOUNDED = `
  ma-delitelnost ma-cela-cisla ma-desetinna ma-zlomky ma-mocniny ma-procenta ma-pomer ma-vyrazy ma-rovnice ma-soustavy
  ma-slovni-ulohy ma-umernost ma-data ma-jednotky ma-uhly ma-utvary ma-obvody-obsahy ma-kruh ma-pythagoras
  ma-shodnost-podobnost ma-soumernost ma-telesa ma-konstrukce ma-uvaha
  cj-porozumeni cj-fakta-nazory cj-navaznost cj-komunikace cj-utvary cj-pravopis-iy cj-koncovky cj-pravopis-dalsi
  cj-carky cj-vyznam-slov cj-spisovnost cj-stavba-slov cj-vetne-cleny cj-souveti cj-vystavba-vet cj-slovni-druhy
  cj-mluvnicke-kategorie cj-lit-pojmy cj-lit-druhy
`.trim().split(/\s+/);

const age = (id) => {
  const i = FOUNDED.indexOf(id);
  return i < 0 ? FOUNDED.length : i;
};

// 0 to 1, always the same for the same numbers
export function noise(x, y, z) {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1274126177);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function hash(text) {
  let n = 2166136261;
  for (let i = 0; i < text.length; i++) n = Math.imul(n ^ text.charCodeAt(i), 16777619);
  return n >>> 0;
}

// The slots are a sunflower: even distances, and slot numbers over `slots` only go further out.
function slotPosition(subject, slot) {
  const { v, r, slots } = CONTINENTS[subject];
  const east = unit(cross([0, 1, 0], v));
  const north = cross(v, east);
  const turn = slot * 2.39996 + (subject === "cj" ? 1 : 0);
  const far = r * Math.sqrt((slot + 0.5) / slots);
  return unit([0, 1, 2].map((i) =>
    v[i] * Math.cos(far) + (east[i] * Math.cos(turn) + north[i] * Math.sin(turn)) * Math.sin(far)));
}

// Map id => place on the unit sphere. The id chooses the slot, the older city has it first; then the place inside
// the slot is nudged a little, also by the id. Cities of removed topics keep their slots.
export function cityPositions(topics) {
  const all = new Map(FOUNDED.map((id) => [id, id.slice(0, 2)]));
  const added = topics.filter((t) => !all.has(t.id)).sort((a, b) => (a.id < b.id ? -1 : 1));
  for (const t of added) all.set(t.id, t.subject);
  const taken = { ma: new Set(), cj: new Set() };
  const places = new Map();
  for (const [id, subject] of all) {
    const { slots } = CONTINENTS[subject];
    const size = Math.max(slots, taken[subject].size + 1);
    let slot = hash(id) % size;
    while (taken[subject].has(slot)) slot = (slot + 1) % size;
    taken[subject].add(slot);
    const nudge = (k) => (noise(hash(id), k, 5) - 0.5) * 0.03;
    places.set(id, unit(slotPosition(subject, slot).map((n, i) => n + nudge(i))));
  }
  const ids = new Set(topics.map((t) => t.id));
  return new Map([...places].filter(([id]) => ids.has(id)));
}

// In the order of founding, so a new city never changes the roads of the older ones.
export function buildCities(topics) {
  const places = cityPositions(topics);
  return topics
    .map(({ id, subject, name }) => ({ id, subject, name, v: places.get(id) }))
    .sort((a, b) => age(a.id) - age(b.id) || (a.id < b.id ? -1 : 1));
}

// [[city, older city], ...] as indexes: each city to the nearest older one of the same continent.
export function buildRoads(cities) {
  const roads = [];
  cities.forEach((city, i) => {
    let best = -1;
    for (let j = 0; j < i; j++) {
      if (cities[j].subject !== city.subject) continue;
      if (best < 0 || dot(city.v, cities[j].v) > dot(city.v, cities[best].v)) best = j;
    }
    if (best >= 0) roads.push([i, best]);
  });
  return roads;
}
