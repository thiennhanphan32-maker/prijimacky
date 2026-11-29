import { test } from "node:test";
import assert from "node:assert/strict";
import { makeRef, parseRef } from "../js/lib/refs.js";
import { buildQuestion, resolveQuestion } from "../js/lib/resolve.js";
import { GENERATORS } from "../js/generators/index.js";
import { assertValidQuestion, forSeeds } from "./helpers/questions.js";
import { fakeGenerators, fakeBank } from "./helpers/fakes.js";

test("GENERATORS is a plain object", () => {
  assert.equal(typeof GENERATORS, "object");
  assert.ok(GENERATORS !== null && !Array.isArray(GENERATORS));
});

test("makeRef and parseRef", () => {
  assert.equal(makeRef("g", "ma-zlomky", 123), "g:ma-zlomky/123");
  assert.deepEqual(parseRef("g:ma-zlomky/123"), { source: "g", topicId: "ma-zlomky", key: "123" });
  assert.equal(parseRef("x:a/1"), null);
  assert.equal(parseRef("g:ma-zlomky"), null);
});

test("buildQuestion adds ref and topicId", () => {
  const q = buildQuestion(fakeGenerators, "ma-fake", 5);
  assert.equal(q.ref, "g:ma-fake/5");
  assert.equal(q.topicId, "ma-fake");
  assertValidQuestion(q);
  assert.equal(buildQuestion(fakeGenerators, "ma-unknown", 5), null);
});

test("forSeeds calls fn for seeds 1..n", () => {
  const seen = [];
  forSeeds(fakeGenerators, "ma-fake", 4, (q, seed) => seen.push([q.ref, seed]));
  assert.deepEqual(seen.map((s) => s[1]), [1, 2, 3, 4]);
  assert.equal(seen[3][0], "g:ma-fake/4");
});

test("resolveQuestion rebuilds generator and bank refs", () => {
  const ctx = { generators: fakeGenerators, banks: new Map([["cj-fake", fakeBank()]]) };
  assert.deepEqual(resolveQuestion("g:ma-fake/7", ctx), buildQuestion(fakeGenerators, "ma-fake", 7));
  const b = resolveQuestion("b:cj-fake/ab-002", ctx);
  assert.equal(b.ref, "b:cj-fake/ab-002");
  assertValidQuestion(b);
  assert.equal(resolveQuestion("g:unknown/1", ctx), null);
  assert.equal(resolveQuestion("b:cj-fake/ab-999", ctx), null);
  assert.equal(resolveQuestion("junk", ctx), null);
  for (const bad of ["abc", "1-2", "007", "0", "2147483647"]) {
    assert.equal(resolveQuestion("g:ma-fake/" + bad, ctx), null, bad);
  }
  assert.equal(resolveQuestion("g:ma-fake/2147483646", ctx).ref, "g:ma-fake/2147483646");
  assert.equal(resolveQuestion("g:ma-fake/5", ctx).ref, "g:ma-fake/5");
});
