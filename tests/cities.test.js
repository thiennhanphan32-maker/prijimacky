import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CONTINENTS, FOUNDED, angleBetween, buildCities, buildRoads, cityPositions } from "../js/lib/cities.js";
import { indexTopics } from "../js/lib/topics.js";

const { topics } = indexTopics(JSON.parse(readFileSync(new URL("../data/topics.json", import.meta.url), "utf8")));

test("every topic of the catalog has its founded city, in a fixed order", () => {
  const ids = topics.map((t) => t.id);
  for (const id of ids) assert.ok(FOUNDED.includes(id), `${id}: add it to the END of FOUNDED in js/lib/cities.js`);
  assert.equal(new Set(FOUNDED).size, FOUNDED.length);
  // the order decides where the cities are: these must never move
  assert.deepEqual([FOUNDED[0], FOUNDED[23], FOUNDED[24], FOUNDED[42]], ["ma-delitelnost", "ma-uvaha", "cj-porozumeni", "cj-lit-druhy"]);
});

test("cities are on the continent of their subject and apart from each other", () => {
  const cities = buildCities(topics);
  assert.equal(cities.length, topics.length);
  cities.forEach((a, i) => {
    assert.ok(Math.abs(Math.hypot(...a.v) - 1) < 1e-9);
    const land = CONTINENTS[a.subject];
    assert.ok(angleBetween(a.v, land.v) <= land.r * 1.15, a.id);
    for (const b of cities.slice(0, i)) assert.ok(angleBetween(a.v, b.v) > 0.13, `${a.id} ${b.id}`);
  });
});

test("a city does not move when topics are added, removed or reordered", () => {
  const before = cityPositions(topics);
  const extra = [{ id: "ma-nove", subject: "ma" }, { id: "cj-a-nove", subject: "cj" }];
  const after = cityPositions([...extra, ...topics.slice(5).reverse()]);
  for (const t of topics.slice(5)) assert.deepEqual(after.get(t.id), before.get(t.id), t.id);
  assert.ok(after.has("ma-nove"));
});

test("the positions are always the same", () => {
  const [x, y, z] = cityPositions(topics).get("ma-zlomky");
  assert.deepEqual([x, y, z].map((n) => n.toFixed(6)), cityPositions(topics).get("ma-zlomky").map((n) => n.toFixed(6)));
  assert.deepEqual([x, y, z].map((n) => n.toFixed(4)), PINNED);
});
const PINNED = ["-0.8267", "-0.0412", "0.5611"];

test("roads join each city to the nearest older one on the same continent", () => {
  const cities = buildCities(topics);
  const roads = buildRoads(cities);
  assert.equal(roads.length, topics.length - 2);
  for (const [a, b] of roads) assert.equal(cities[a].subject, cities[b].subject);
  // everything on one continent is connected
  const group = cities.map((_, i) => i);
  for (const [a, b] of roads) {
    const [from, to] = [group[a], group[b]];
    group.forEach((g, i) => g === from && (group[i] = to));
  }
  assert.equal(new Set(group).size, 2);
});

test("no topics, no cities", () => {
  assert.deepEqual(buildCities([]), []);
  assert.deepEqual(buildRoads([]), []);
});
