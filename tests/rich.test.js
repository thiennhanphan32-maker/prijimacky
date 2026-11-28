import { test } from "node:test";
import assert from "node:assert/strict";
import { richToText, validateRich } from "../js/lib/rich.js";

const good = [
  ["Vypočítej ", { frac: [3, 4] }, " + 1"],
  [{ frac: [[{ frac: [1, 2] }], [{ frac: [3, 4] }]] }],
  [{ pow: ["x", 2] }, " + ", { pow: [10, 3] }],
  [{ sqrt: 49 }],
  [{ sqrt: ["x + 1"] }],
  ["b", { gap: 0 }, "k"],
];

test("richToText", () => {
  assert.equal(richToText(good[0]), "Vypočítej 3/4 + 1");
  assert.equal(richToText(good[1]), "(1/2)/(3/4)");
  assert.equal(richToText(good[2]), "x² + 10³");
  assert.equal(richToText(good[3]), "√49");
  assert.equal(richToText(good[4]), "√(x + 1)");
  assert.equal(richToText(good[5]), "b_k");
  assert.equal(richToText(good[5], ["ý"]), "býk");
});

test("richToText: superscript digits for any exponent", () => {
  assert.equal(richToText([{ pow: ["a", 10] }]), "a¹⁰");
  assert.equal(richToText([{ pow: ["x", 4] }]), "x⁴");
});

test("validateRich accepts valid rich text", () => {
  for (const r of good) assert.deepEqual(validateRich(r), []);
});

test("validateRich rejects broken rich text", () => {
  const bad = [
    [{ frac: [1] }],
    [{ gap: "a" }],
    [42],
    [undefined],
    [{ color: "red" }],
    "not an array",
    ["cena undefined Kč"],
  ];
  for (const r of bad) assert.ok(validateRich(r).length >= 1, JSON.stringify(r));
});
