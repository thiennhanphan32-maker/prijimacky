import { test } from "node:test";
import assert from "node:assert/strict";
import { createRng, randInt, pick, shuffle, randomSeed } from "../js/lib/rng.js";

const take = (rng, k) => Array.from({ length: k }, () => rng());

test("same seed gives same sequence, different seed differs", () => {
  assert.deepEqual(take(createRng(42), 5), take(createRng(42), 5));
  assert.notEqual(createRng(42)(), createRng(43)());
});

test("values are in [0, 1)", () => {
  for (const v of take(createRng(7), 1000)) assert.ok(v >= 0 && v < 1);
});

test("randInt is inclusive on both ends", () => {
  const rng = createRng(1);
  const seen = new Set();
  for (let i = 0; i < 2000; i++) {
    const v = randInt(rng, 3, 7);
    assert.ok(Number.isInteger(v) && v >= 3 && v <= 7);
    seen.add(v);
  }
  assert.ok(seen.has(3) && seen.has(7));
});

test("pick returns an element of the array", () => {
  const arr = ["a", "b", "c"];
  const rng = createRng(3);
  for (let i = 0; i < 50; i++) assert.ok(arr.includes(pick(rng, arr)));
});

test("shuffle is a deterministic permutation and leaves input alone", () => {
  const input = [1, 2, 3, 4, 5];
  const out = shuffle(createRng(5), input);
  assert.deepEqual(input, [1, 2, 3, 4, 5]);
  assert.deepEqual([...out].sort(), [1, 2, 3, 4, 5]);
  assert.deepEqual(shuffle(createRng(5), input), out);
  assert.notEqual(out, input);
});

test("randomSeed is an integer in 1..2147483646", () => {
  for (let i = 0; i < 200; i++) {
    const s = randomSeed();
    assert.ok(Number.isInteger(s) && s >= 1 && s <= 2147483646);
  }
});
