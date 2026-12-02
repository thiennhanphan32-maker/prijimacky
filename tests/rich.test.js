import { test } from "node:test";
import assert from "node:assert/strict";
import { richToText, richToSpeech, validateRich } from "../js/lib/rich.js";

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

test("richToText uses U+2212 for negative plain numbers", () => {
  assert.equal(richToText([{ frac: [-3, 4] }]), "\u22123/4");
  assert.equal(richToText([{ pow: [-2, 2] }]), "\u22122\u00B2");
  assert.equal(richToText([{ sqrt: -4 }]), "\u221A\u22124");
});

test("validateRich rejects a zero denominator and non-finite numbers", () => {
  assert.ok(validateRich([{ frac: [1, 0] }]).length >= 1);
  assert.ok(validateRich([{ frac: [NaN, 2] }]).length >= 1);
  assert.deepEqual(validateRich([{ frac: [0, 2] }]), []);
  assert.deepEqual(validateRich([{ frac: [1, [{ pow: ["x", 2] }]] }]), []);
});

test("richToText: a Rich part with a space is wrapped in parentheses", () => {
  assert.equal(richToText([{ frac: [["x \u2212 3"], 4] }]), "(x \u2212 3)/4");
  assert.equal(richToText([{ frac: [["5 \u00B7 7"], ["4 \u00B7 2"]] }]), "(5 \u00B7 7)/(4 \u00B7 2)");
  assert.equal(richToText([{ frac: [3, 4] }]), "3/4");
  assert.equal(richToText([{ frac: [["3"], ["4"]] }]), "3/4");
  assert.equal(richToText([{ frac: [[{ frac: [1, 2] }], 3] }]), "(1/2)/3");
});

test("richToSpeech reads fractions and roots as words", () => {
  assert.equal(richToSpeech([{ frac: [3, 4] }]), "3 lomeno 4");
  assert.equal(richToSpeech([{ frac: [-3, 4] }]), "−3 lomeno 4");
  assert.equal(richToSpeech([{ frac: [[{ frac: [1, 2] }], [{ frac: [3, 4] }]] }]), "(1 lomeno 2) lomeno (3 lomeno 4)");
  assert.equal(richToSpeech([{ frac: [["x + 1"], 2] }]), "(x + 1) lomeno 2");
  assert.equal(richToSpeech([{ sqrt: 49 }]), "odmocnina z 49");
  assert.equal(richToSpeech(["b", { gap: 0 }, "k"], ["ý"]), "býk");
});
