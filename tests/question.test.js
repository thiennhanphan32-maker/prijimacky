import { test } from "node:test";
import assert from "node:assert/strict";
import { validateQuestion } from "../js/lib/question.js";

const num = () => ({
  ref: "g:ma-zlomky/7",
  topicId: "ma-zlomky",
  kind: "number",
  prompt: ["Vypočítej: ", { frac: [1, 2] }, " + ", { frac: [1, 3] }],
  answer: { value: { n: 5, d: 6 }, form: "lowest" },
  solution: [["Společný jmenovatel je 6."]],
});
const choice = () => ({
  ref: "b:ma-zlomky/c1",
  topicId: "ma-zlomky",
  kind: "choice",
  prompt: ["Která hodnota je největší?"],
  choices: [["1/2"], ["1/3"], ["1/4"]],
  correct: 0,
  solution: [["Největší je 1/2."]],
});
const statements = () => ({
  ref: "b:ma-zlomky/s1",
  topicId: "ma-zlomky",
  kind: "statements",
  prompt: ["Označ pravdivá tvrzení."],
  statements: [["A"], ["B"], ["C"]],
  truth: [true, false, true],
  solution: [["Vysvětlení."]],
});
const letter = () => ({
  ref: "b:cj-pravopis-iy/b1",
  topicId: "cj-pravopis-iy",
  kind: "letter",
  prompt: ["b", { gap: 0 }, "k a v", { gap: 1 }, "ra"],
  gaps: [
    { options: ["í", "ý"], correct: "ý" },
    { options: ["i", "y"], correct: "y" },
  ],
  solution: [["Býk, výra."]],
});

test("valid questions of every kind", () => {
  for (const q of [num(), choice(), statements(), letter()]) {
    assert.deepEqual(validateQuestion(q), [], q.kind);
  }
});

test("unknown extra keys are ignored", () => {
  const q = { ...num(), id: "x", status: "ok", rule: "r", note: "n", meta: { a: 1 } };
  assert.deepEqual(validateQuestion(q), []);
});

test("broken questions are rejected", () => {
  const cases = {
    "ref topic differs": { ...num(), ref: "g:ma-procenta/7" },
    "ref bad prefix": { ...num(), ref: "x:ma-zlomky/7" },
    "ref empty seed": { ...num(), ref: "g:ma-zlomky/" },
    "kind essay": { ...num(), kind: "essay" },
    "d 0": { ...num(), answer: { value: { n: 5, d: 0 }, form: "lowest" } },
    "form pretty": { ...num(), answer: { value: { n: 5, d: 6 }, form: "pretty" } },
    "answer missing": { ...num(), answer: undefined },
    "duplicate choices": { ...choice(), choices: [["1/2"], ["1/2"], ["1/4"]] },
    "correct out of range": { ...choice(), correct: 5 },
    "truth count mismatch": { ...statements(), truth: [true, false] },
    "letter missing gap 1": { ...letter(), prompt: ["b", { gap: 0 }, "k"] },
    "letter correct not in options": {
      ...letter(),
      gaps: [
        { options: ["í", "i"], correct: "ý" },
        { options: ["i", "y"], correct: "y" },
      ],
    },
    "empty solution": { ...num(), solution: [] },
    "undefined in text": { ...num(), prompt: ["Cena je undefined"] },
    "NaN in text": { ...num(), solution: [["Výsledek NaN"]] },
    "Infinity in text": { ...choice(), choices: [["Infinity"], ["1/3"]] },
    "object in text": { ...num(), note: "[object Object]" },
  };
  for (const [name, q] of Object.entries(cases)) {
    assert.ok(validateQuestion(q).length >= 1, name);
  }
  assert.ok(validateQuestion(null).length >= 1);
});

test("validateQuestion does not throw on a malformed letter prompt", () => {
  const q = {
    ref: "b:cj-pravopis-iy/b1",
    topicId: "cj-pravopis-iy",
    kind: "letter",
    prompt: ["a", { frac: 5 }, { gap: 0 }],
    gaps: [{ options: ["i", "y"], correct: "y" }],
    solution: [["x"]],
  };
  let errors;
  assert.doesNotThrow(() => { errors = validateQuestion(q); });
  assert.ok(errors.length >= 1);
});
