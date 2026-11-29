import { test } from "node:test";
import assert from "node:assert/strict";
import { weighted, retry, nonZero, num, poly, signed, MINUS } from "../js/generators/util.js";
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

test("signed writes a sign and the absolute value", () => {
  assert.equal(MINUS, "−");
  assert.equal(signed(3), " + 3");
  assert.equal(signed(-3), " − 3");
  assert.equal(signed(-1200), " − 1 200");
});

test("num and poly use the Czech formats", () => {
  assert.equal(num(-5), "−5");
  assert.equal(poly([[1, 1], [-4, 0]]), "x − 4");
  assert.equal(poly([[-1, 2], [0, 1], [3, 0]]), "−x² + 3");
});

test("nonZero stays in range and avoids 0 and the excluded values", () => {
  const rng = createRng(5);
  const seen = new Set();
  for (let i = 0; i < 500; i++) {
    const v = nonZero(rng, -3, 3, 1, -2);
    assert.ok(v >= -3 && v <= 3 && v !== 0 && v !== 1 && v !== -2, String(v));
    seen.add(v);
  }
  assert.deepEqual([...seen].sort((a, b) => a - b), [-3, -1, 2, 3]);
});
