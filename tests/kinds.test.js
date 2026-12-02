import { test } from "node:test";
import assert from "node:assert/strict";
import { KIND_LABELS, litShort, litText, newlyLit, topicKind, zOf, cityCounts } from "../js/lib/kinds.js";
import { masteryPercent } from "../js/lib/mastery.js";

const available = new Set(["a", "b", "p"]);

test("the kind of a topic", () => {
  assert.equal(topicKind({ id: "a" }, "strong", available), "strong");
  assert.equal(topicKind({ id: "a" }, undefined, available), "untested");
  assert.equal(topicKind({ id: "x" }, "untested", available), "soon");
  // what is already known stays known, as in the percentage
  assert.equal(topicKind({ id: "x" }, "strong", available), "strong");
  assert.equal(topicKind({ id: "p", paperOnly: true }, "strong", available), "paper");
  for (const kind of ["strong", "partial", "weak", "untested", "soon", "paper"]) assert.ok(KIND_LABELS[kind]);
  assert.equal(new Set(Object.values(KIND_LABELS)).size, 6);
});

test("the counts and the percentage have the same total", () => {
  const topics = [{ id: "a" }, { id: "b" }, { id: "c" }, { id: "p", paperOnly: true }];
  const statuses = new Map([["a", "strong"], ["b", "partial"], ["p", "strong"]]);
  const counts = cityCounts(topics, statuses);
  assert.deepEqual(counts, { lit: 1, half: 1, total: 3, uncounted: 1 });
  assert.equal(masteryPercent(topics, statuses), Math.round((100 * (counts.lit + counts.half / 2)) / counts.total));
});

test("how many cities are lit, in words", () => {
  assert.equal(litText({ lit: 0, half: 0, total: 42 }), "Zatím nesvítí žádné město.");
  assert.equal(litText({ lit: 0, half: 3, total: 42 }), "Svítí 0 ze 42 měst, 3 napůl.");
  assert.equal(litText({ lit: 12, half: 1, total: 42 }), "Svítí 12 ze 42 měst, 1 napůl.");
  assert.equal(litText({ lit: 42, half: 0, total: 42 }), "Svítí všechna města.");
  assert.equal(litText({ lit: 5, half: 0, total: 19 }), "Svítí 5 z 19 měst.");
});

test("cities that are not counted are not said to be lit", () => {
  assert.equal(litText({ lit: 42, half: 0, total: 42, uncounted: 1 }), "Svítí všechna města, která se počítají.");
  assert.equal(litText({ lit: 42, half: 0, total: 42, uncounted: 0 }), "Svítí všechna města.");
});

test("the line of a subject says the half-lit cities too", () => {
  assert.equal(litShort({ lit: 0, half: 12, total: 23 }), "svítí 0 z 23, 12 napůl");
  assert.equal(litShort({ lit: 5, half: 0, total: 30 }), "svítí 5 ze 30");
});

test("z or ze", () => {
  for (const n of [2, 3, 4, 6, 7, 13, 14, 16, 17, 30, 35, 40, 42, 60, 77, 100, 120]) assert.equal(zOf(n), "ze", String(n));
  for (const n of [1, 5, 8, 9, 10, 11, 12, 15, 18, 19, 20, 23, 55, 80, 99]) assert.equal(zOf(n), "z", String(n));
});

test("topics that are known now and were not before", () => {
  const before = new Map([["a", "partial"], ["b", "strong"], ["c", "strong"]]);
  const after = new Map([["a", "strong"], ["b", "strong"], ["c", "weak"], ["d", "strong"], ["p", "strong"]]);
  const topics = [{ id: "a" }, { id: "b" }, { id: "c" }, { id: "d" }, { id: "p", paperOnly: true }];
  assert.deepEqual(newlyLit(topics, before, after), ["a", "d"]);
  assert.deepEqual(newlyLit(topics, after, after), []);
});
