import { test } from "node:test";
import assert from "node:assert/strict";
import { weighted, retry } from "../js/generators/util.js";
import { createRng } from "../js/lib/rng.js";

test("weighted returns only table names and is deterministic", () => {
  const table = [["a", 3], ["b", 1], ["c", 2]];
  const run = () => {
    const rng = createRng(9);
    return Array.from({ length: 200 }, () => weighted(rng, table));
  };
  const first = run();
  assert.deepEqual(first, run());
  assert.ok(first.every((n) => ["a", "b", "c"].includes(n)));
  assert.equal(new Set(first).size, 3);
});

test("retry returns the first non-null result", () => {
  let calls = 0;
  const result = retry("t", () => (++calls < 3 ? null : { calls }));
  assert.deepEqual(result, { calls: 3 });
});

test("retry throws after exactly 1000 calls and names the label", () => {
  let calls = 0;
  assert.throws(() => retry("moje-sablona", () => (calls++, null)), (e) => e instanceof Error && e.message.includes("moje-sablona"));
  assert.equal(calls, 1000);
});
