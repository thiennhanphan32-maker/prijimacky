import { test } from "node:test";
import assert from "node:assert/strict";
import { frac } from "../js/lib/fraction.js";
import { formatNumber, formatFraction, formatPoly, inParens } from "../js/lib/format.js";

const M = "\u2212";
const S = "\u00A0";

test("formatNumber basics", () => {
  assert.equal(formatNumber(-3), `${M}3`);
  assert.equal(formatNumber(0.5), "0,5");
  assert.equal(formatNumber(2.25), "2,25");
  assert.equal(formatNumber(0.1 + 0.2), "0,3");
});

test("formatNumber thousands separator is U+00A0", () => {
  assert.equal(formatNumber(1200), `1${S}200`);
  assert.equal(formatNumber(12500), `12${S}500`);
  assert.equal(formatNumber(-1200.5), `${M}1${S}200,5`);
  assert.equal(formatNumber(999), "999");
});

test("formatNumber with Frac", () => {
  assert.equal(formatNumber(frac(3, 4)), "0,75");
  assert.equal(formatNumber(frac(1, 3)), "1/3");
  assert.equal(formatNumber(frac(-7, 2)), `${M}3,5`);
});

test("formatFraction", () => {
  assert.equal(formatFraction(frac(-3, 4)), `${M}3/4`);
  assert.equal(formatFraction(frac(5)), "5");
});

test("formatPoly", () => {
  assert.equal(formatPoly([[2, 2], [-3, 1], [1, 0]]), `2x\u00B2 ${M} 3x + 1`);
  assert.equal(formatPoly([[1, 1], [-1, 0]]), `x ${M} 1`);
  assert.equal(formatPoly([[-1, 1]]), `${M}x`);
  assert.equal(formatPoly([[0, 2], [5, 0]]), "5");
  assert.equal(formatPoly([[0, 1]]), "0");
  assert.equal(formatPoly([[-4, 2], [0, 1], [9, 0]]), `${M}4x\u00B2 + 9`);
  assert.equal(formatPoly([[1, 3], [-1, 1]]), `x\u00B3 ${M} x`);
  assert.equal(formatPoly([[3, 1], [-2, 0]], "y"), `3y ${M} 2`);
});

test("inParens", () => {
  assert.equal(inParens(-3), `(${M}3)`);
  assert.equal(inParens(4), "4");
});
