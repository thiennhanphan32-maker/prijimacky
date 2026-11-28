import { test } from "node:test";
import assert from "node:assert/strict";
import { gcd, lcm, frac, add, sub, mul, div, equals, compare, isInteger } from "../js/lib/fraction.js";

test("frac normalises sign and reduces", () => {
  assert.deepEqual(frac(6, -8), { n: -3, d: 4 });
  assert.deepEqual(frac(0, 5), { n: 0, d: 1 });
});

test("arithmetic", () => {
  assert.deepEqual(add(frac(1, 2), frac(1, 3)), { n: 5, d: 6 });
  assert.deepEqual(sub(frac(1, 4), frac(3, 4)), { n: -1, d: 2 });
  assert.deepEqual(mul(frac(2, 3), frac(9, 4)), { n: 3, d: 2 });
  assert.deepEqual(div(frac(3, 4), frac(3, 8)), { n: 2, d: 1 });
});

test("comparison", () => {
  assert.equal(equals(frac(2, 4), frac(1, 2)), true);
  assert.equal(compare(frac(1, 3), frac(1, 2)), -1);
  assert.equal(compare(frac(1, 2), frac(1, 3)), 1);
  assert.equal(compare(frac(1, 2), frac(2, 4)), 0);
  assert.equal(isInteger(frac(4, 2)), true);
  assert.equal(isInteger(frac(3, 2)), false);
});

test("gcd and lcm", () => {
  assert.equal(gcd(84, 36), 12);
  assert.equal(gcd(0, 7), 7);
  assert.equal(gcd(0, 0), 0);
  assert.equal(lcm(4, 6), 12);
  assert.equal(lcm(12, 15), 60);
});

test("neg", async () => {
  const { neg } = await import("../js/lib/fraction.js");
  assert.deepEqual(neg(frac(1, 2)), { n: -1, d: 2 });
  assert.deepEqual(neg(frac(0)), { n: 0, d: 1 });
});

test("invalid input throws RangeError", () => {
  assert.throws(() => frac(1, 0), RangeError);
  assert.throws(() => frac(1.5, 2), RangeError);
  assert.throws(() => div(frac(1, 2), frac(0)), RangeError);
});
