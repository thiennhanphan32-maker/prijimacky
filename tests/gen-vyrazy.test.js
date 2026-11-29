import { test } from "node:test";
import assert from "node:assert/strict";
import { GENERATORS } from "../js/generators/index.js";
import * as vyrazy from "../js/generators/vyrazy.js";
import { assertValidQuestion, forSeeds } from "./helpers/questions.js";
import { assertNotUgly, lastNumber } from "./helpers/ugly.js";
import { richToText } from "../js/lib/rich.js";
import { formatPoly } from "../js/lib/format.js";

const TOPIC = "ma-vyrazy";
const TEMPLATES = ["value", "expand", "binomial", "multiply", "factor"];
const CHOICE = ["expand", "binomial", "multiply", "factor"];
const inRange = (v, lo, hi) => v >= lo && v <= hi;
const gcdOf = (a, b) => (b === 0 ? Math.abs(a) : gcdOf(b, a % b));
const polyOf = (p) => ({ 2: p[2] ?? 0, 1: p[1] ?? 0, 0: p[0] ?? 0 });
const shownPoly = (p) => formatPoly([[p[2], 2], [p[1], 1], [p[0], 0]]);

// The correct expansion, recomputed from meta only.
function correctPoly(m) {
  switch (m.template) {
    case "expand": return polyOf({ 1: m.a * m.b - m.d * m.e, 0: m.a * m.c - m.d * m.f });
    case "binomial": return polyOf({ 2: m.p * m.p, 1: 2 * m.p * m.q, 0: m.q * m.q });
    case "multiply": return polyOf({ 2: 1, 1: m.a + m.b, 0: m.a * m.b });
    case "factor": return polyOf({ 2: m.k * m.m, 1: m.k * m.n });
    default: throw new Error("unknown template " + m.template);
  }
}

// Parses "kx(mx ± n)" / "x(kmx ± n)" and expands it.
const FACTOR_TEXT = /^(\d*)x\((\d*)x ([+−]) (\d+)\)$/;
function expandFactorText(text) {
  const t = FACTOR_TEXT.exec(text);
  assert.ok(t, `unparsable factor choice: ${text}`);
  const k = t[1] === "" ? 1 : Number(t[1]);
  const m = t[2] === "" ? 1 : Number(t[2]);
  const n = (t[3] === "−" ? -1 : 1) * Number(t[4]);
  return polyOf({ 2: k * m, 1: k * n });
}

test("vyrazy: registered and deterministic", () => {
  assert.equal(GENERATORS[TOPIC], vyrazy);
  for (let seed = 1; seed <= 400; seed++) assert.deepEqual(vyrazy.generate(seed), vyrazy.generate(seed), `seed ${seed}`);
});

test("vyrazy: 400 seeds are valid, every template appears", () => {
  const seen = new Set();
  forSeeds(GENERATORS, TOPIC, 400, (q) => {
    assertValidQuestion(q);
    seen.add(q.meta.template);
    assert.equal(q.kind, q.meta.template === "value" ? "number" : "choice");
  });
  assert.deepEqual([...seen].sort(), [...TEMPLATES].sort());
});

test("vyrazy: no ugly text anywhere (prompt, choices, solution)", () => {
  forSeeds(GENERATORS, TOPIC, 400, (q, seed) => assertNotUgly(q, seed));
});

test("vyrazy: value answer equals a·v² + b·v + c computed here", () => {
  forSeeds(GENERATORS, TOPIC, 400, (q, seed) => {
    const m = q.meta;
    if (m.template !== "value") return;
    const want = m.a * m.v * m.v + m.b * m.v + m.c;
    assert.deepEqual(q.answer.value, { n: want, d: 1 }, `seed ${seed}`);
    assert.equal(q.answer.form, "any");
    assert.ok(inRange(m.a, -3, 3) && m.a !== 0 && inRange(m.b, -9, 9) && inRange(m.c, -9, 9), `seed ${seed}`);
    assert.ok(inRange(m.v, -5, 5) && m.v !== 0, `seed ${seed}`);
    const text = richToText(q.prompt);
    const vText = m.v < 0 ? `−${-m.v}` : String(m.v);
    assert.equal(text, `Vypočítej hodnotu výrazu ${formatPoly([[m.a, 2], [m.b, 1], [m.c, 0]])} pro x = ${vText}.`);
    assert.deepEqual(lastNumber(q.solution[q.solution.length - 1]), q.answer.value, `seed ${seed}`);
    if (m.v < 0) assert.match(richToText(q.solution[0]), new RegExp(`\\(−${-m.v}\\)`), `seed ${seed}: negative v in parentheses`);
  });
});

test("vyrazy: choice templates, shown polynomials and correct expansion", () => {
  forSeeds(GENERATORS, TOPIC, 400, (q, seed) => {
    const m = q.meta;
    if (!CHOICE.includes(m.template)) return;
    const why = `seed ${seed} ${m.template}`;
    assert.equal(q.choices.length, 4, why);
    assert.equal(m.choicePolys.length, 4, why);
    const texts = q.choices.map((c) => richToText(c));
    assert.equal(new Set(texts).size, 4, why);
    const keys = m.choicePolys.map((p) => JSON.stringify(polyOf({ 2: p["2"], 1: p["1"], 0: p["0"] })));
    assert.equal(new Set(keys).size, 4, `${why}: distinct polynomials`);
    if (m.template !== "factor") m.choicePolys.forEach((p, i) => assert.equal(shownPoly(polyOf({ 2: p["2"], 1: p["1"], 0: p["0"] })), texts[i], why));
    const want = correctPoly(m);
    assert.deepEqual(m.choicePolys[q.correct], { 2: want[2], 1: want[1], 0: want[0] }, why);
    m.choicePolys.forEach((p, i) => {
      if (i !== q.correct) assert.notDeepEqual(p, m.choicePolys[q.correct], why);
    });
    const last = richToText(q.solution[q.solution.length - 1]);
    assert.ok(last.includes(texts[q.correct]), `${why}: ${last}`);
  });
});

test("vyrazy: expand parameters, prompt and coefficients", () => {
  forSeeds(GENERATORS, TOPIC, 400, (q, seed) => {
    const m = q.meta;
    if (m.template !== "expand") return;
    const why = `seed ${seed}`;
    assert.ok(inRange(m.a, 2, 6) && inRange(m.d, 2, 6) && inRange(m.b, 1, 5) && inRange(m.e, 1, 5), why);
    for (const k of [m.c, m.f]) assert.ok(inRange(k, -9, 9) && k !== 0, why);
    const want = correctPoly(m);
    assert.ok(want[1] !== 0 && want[0] !== 0, `${why}: both coefficients must be nonzero`);
    assert.equal(
      richToText(q.prompt),
      `Uprav výraz:\n${m.a}(${formatPoly([[m.b, 1], [m.c, 0]])}) − ${m.d}(${formatPoly([[m.e, 1], [m.f, 0]])})`,
      why,
    );
    const expectedWrong = [
      { 2: 0, 1: want[1], 0: m.a * m.c + m.d * m.f },
      { 2: 0, 1: want[1], 0: m.a * m.c - m.f },
      { 2: 0, 1: m.a * m.b + m.d * m.e, 0: want[0] },
    ];
    const wrong = m.choicePolys.filter((_, i) => i !== q.correct).map((p) => JSON.stringify(p)).sort();
    assert.deepEqual(wrong, expectedWrong.map((p) => JSON.stringify(p)).sort(), why);
  });
});

test("vyrazy: binomial and multiply parameters, prompts and distractors", () => {
  forSeeds(GENERATORS, TOPIC, 400, (q, seed) => {
    const m = q.meta;
    const why = `seed ${seed} ${m.template}`;
    let wrong;
    if (m.template === "binomial") {
      assert.ok(inRange(m.p, 1, 3) && inRange(m.q, -6, 6) && m.q !== 0, why);
      assert.equal(richToText(q.prompt), `Umocni:\n(${formatPoly([[m.p, 1], [m.q, 0]])})²`, why);
      wrong = [
        { 2: m.p * m.p, 1: 0, 0: m.q * m.q },
        { 2: m.p * m.p, 1: m.p * m.q, 0: m.q * m.q },
        { 2: m.p * m.p, 1: 2 * m.p * m.q, 0: -m.q * m.q },
      ];
    } else if (m.template === "multiply") {
      assert.ok(inRange(m.a, -7, 7) && m.a !== 0 && inRange(m.b, -7, 7) && m.b !== 0, why);
      assert.equal(richToText(q.prompt), `Roznásob a uprav:\n(${formatPoly([[1, 1], [m.a, 0]])})(${formatPoly([[1, 1], [m.b, 0]])})`, why);
      wrong = [
        { 2: 1, 1: 0, 0: m.a * m.b },
        { 2: 1, 1: m.a + m.b, 0: -m.a * m.b },
        { 2: 1, 1: m.a - m.b, 0: m.a * m.b },
      ];
    } else return;
    const got = m.choicePolys.filter((_, i) => i !== q.correct).map((p) => JSON.stringify(p)).sort();
    assert.deepEqual(got, wrong.map((p) => JSON.stringify(p)).sort(), why);
  });
});

test("vyrazy: factor choices parse, expand and only the correct one equals the expression", () => {
  forSeeds(GENERATORS, TOPIC, 400, (q, seed) => {
    const m = q.meta;
    if (m.template !== "factor") return;
    const why = `seed ${seed}`;
    assert.ok(inRange(m.k, 2, 6) && inRange(m.m, 1, 5) && inRange(m.n, -9, 9) && m.n !== 0, why);
    assert.equal(gcdOf(m.m, Math.abs(m.n)), 1, why);
    assert.equal(richToText(q.prompt), `Rozlož na součin vytýkáním:\n${formatPoly([[m.k * m.m, 2], [m.k * m.n, 1]])}`, why);
    const target = polyOf({ 2: m.k * m.m, 1: m.k * m.n });
    const texts = q.choices.map((c) => richToText(c));
    texts.forEach((t, i) => {
      const expanded = expandFactorText(t);
      assert.deepEqual(m.choicePolys[i], { 2: expanded[2], 1: expanded[1], 0: 0 }, why);
      if (i === q.correct) assert.deepEqual(expanded, target, why);
      else assert.notDeepEqual(expanded, target, `${why}: ${t} is equivalent to the expression`);
    });
    const sign = m.n < 0 ? "−" : "+";
    assert.equal(texts[q.correct], `${m.k}x(${m.m === 1 ? "" : m.m}x ${sign} ${Math.abs(m.n)})`, why);
  });
});

test("vyrazy: correct answer position varies", () => {
  const seen = new Set();
  forSeeds(GENERATORS, TOPIC, 400, (q) => {
    if (q.kind === "choice") seen.add(q.correct);
  });
  assert.deepEqual([...seen].sort(), [0, 1, 2, 3]);
});

test("vyrazy: binomial writes x without parentheses for p = 1 and (2x) for p >= 2", () => {
  const seen = new Set();
  forSeeds(GENERATORS, TOPIC, 400, (q, seed) => {
    const m = q.meta;
    if (m.template !== "binomial") return;
    seen.add(m.p === 1 ? "one" : "more");
    const step = richToText(q.solution[1]);
    if (m.p === 1) {
      assert.doesNotMatch(step, /\(x\)/, `seed ${seed}: ${step}`);
      assert.ok(step.startsWith("x² + 2 · x · "), `seed ${seed}: ${step}`);
    } else {
      assert.ok(step.startsWith(`(${m.p}x)² + 2 · ${m.p}x · `), `seed ${seed}: ${step}`);
    }
  });
  assert.deepEqual([...seen].sort(), ["more", "one"]);
});

test("vyrazy: value steps end with a period, the Výsledek step does not", () => {
  forSeeds(GENERATORS, TOPIC, 400, (q, seed) => {
    if (q.meta.template !== "value") return;
    const texts = q.solution.map((s) => richToText(s));
    texts.slice(0, -1).forEach((t) => assert.match(t, /\.$/, `seed ${seed}: ${t}`));
    assert.match(texts[texts.length - 1], /^Výsledek: −?\d+$/, `seed ${seed}`);
  });
});

test("vyrazy: value substitution drops factor 1 and keeps parentheses for negative numbers only", () => {
  let ones = 0;
  forSeeds(GENERATORS, TOPIC, 400, (q, seed) => {
    const m = q.meta;
    if (m.template !== "value") return;
    const step = richToText(q.solution[0]);
    const pw = m.v < 0 ? `(−${-m.v})²` : `${m.v}²`;
    const lead = m.a === 1 ? pw : m.a === -1 ? `−${pw}` : `${m.a < 0 ? "−" : ""}${Math.abs(m.a)} · ${pw}`;
    assert.ok(step.includes(`číslo ${m.v < 0 ? "−" + -m.v : m.v}: ${lead}`), `seed ${seed}: ${step}`);
    if (Math.abs(m.a) === 1) ones++;
  });
  assert.ok(ones > 0);
});

test("vyrazy: multiply expansion step has no factor 1 and no parenthesised negatives", () => {
  forSeeds(GENERATORS, TOPIC, 400, (q, seed) => {
    if (q.meta.template !== "multiply") return;
    assert.doesNotMatch(richToText(q.solution[0]), /\(|1 ·|· 1\b/, `seed ${seed}`);
  });
});
