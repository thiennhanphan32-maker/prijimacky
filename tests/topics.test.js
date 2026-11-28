import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { validateTopics, indexTopics } from "../js/lib/topics.js";

const real = JSON.parse(readFileSync(new URL("../data/topics.json", import.meta.url), "utf8"));
const clone = () => JSON.parse(JSON.stringify(real));

test("real topics validate", () => {
  assert.deepEqual(validateTopics(real), []);
});

test("counts and paper-only", () => {
  const idx = indexTopics(real);
  assert.equal(real.areas.length, 12);
  assert.equal(idx.topics.filter((t) => t.subject === "ma").length, 24);
  assert.equal(idx.topics.filter((t) => t.subject === "cj").length, 19);
  const paper = real.topics.filter((t) => t.paperOnly);
  assert.deepEqual(paper.map((t) => t.id), ["ma-konstrukce"]);
});

test("key ids exist and ids start with subject", () => {
  const idx = indexTopics(real);
  for (const id of ["ma-zlomky", "ma-procenta", "ma-rovnice", "ma-vyrazy", "ma-delitelnost", "cj-pravopis-iy"]) {
    assert.ok(idx.byId.has(id), id);
  }
  for (const t of idx.topics) assert.ok(t.id.startsWith(t.subject + "-"), t.id);
});

test("no removed-for-2027 words", () => {
  const banned = ["thalet", "absolutní hodnot", "promile", "těžnic", "periodick", "opsan", "objem válce", "povrch válce", "koul"];
  for (const t of real.topics) {
    const text = `${t.name} ${t.about}`.toLowerCase();
    for (const b of banned) assert.ok(!text.includes(b), `${t.id} contains ${b}`);
  }
});

test("validateTopics catches errors", () => {
  let d = clone();
  d.topics.push({ ...d.topics[0] });
  assert.ok(validateTopics(d).length > 0, "duplicate id");
  d = clone();
  d.topics[0].area = "nope";
  assert.ok(validateTopics(d).length > 0, "unknown area");
  d = clone();
  d.areas[0].subject = "xx";
  assert.ok(validateTopics(d).length > 0, "bad subject");
  d = clone();
  d.topics[0].name = "x".repeat(41);
  assert.ok(validateTopics(d).length > 0, "long name");
  d = clone();
  d.topics[0].about = "x".repeat(221);
  assert.ok(validateTopics(d).length > 0, "long about");
});

test("indexTopics", () => {
  const idx = indexTopics(real);
  assert.equal(idx.byId.get("ma-zlomky").subject, "ma");
  assert.deepEqual(idx.topics.map((t) => t.id), real.topics.map((t) => t.id));
  assert.equal(idx.areas.length, 12);
});
