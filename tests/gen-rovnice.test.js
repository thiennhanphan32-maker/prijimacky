import { test } from "node:test";
import assert from "node:assert/strict";
import { GENERATORS } from "../js/generators/index.js";
import * as rovnice from "../js/generators/rovnice.js";
import { assertValidQuestion, forSeeds } from "./helpers/questions.js";
import { assertNotUgly, lastNumber } from "./helpers/ugly.js";
import { richToText } from "../js/lib/rich.js";
import { formatPoly, formatNumber } from "../js/lib/format.js";
import { frac, add, mul, equals } from "../js/lib/fraction.js";

const TOPIC = "ma-rovnice";
const TEMPLATES = ["basic", "brackets", "fraction", "half", "count"];
const COUNT_CHOICES = ["Rovnice má právě jedno řešení.", "Rovnice nemá řešení.", "Rovnice má nekonečně mnoho řešení."];
const f = (n, d = 1) => frac(n, d);
const inRange = (v, lo, hi) => v >= lo && v <= hi;

// Both sides of the equation at x, recomputed from meta with fraction arithmetic.
function sides(m, x) {
  switch (m.template) {
    case "basic": return [add(mul(f(m.a), x), f(m.b)), add(mul(f(m.c), x), f(m.d))];
    case "brackets": return [mul(f(m.a), add(x, f(m.b))), add(mul(f(m.c), add(x, f(m.d))), f(m.e))];
    case "fraction": return [mul(add(x, f(m.b)), f(1, m.a)), f(m.c)];
    case "half": return [add(mul(f(2), x), f(m.b)), f(m.c)];
    default: throw new Error("unknown template " + m.template);
  }
}

test("rovnice: registered and deterministic", () => {
  assert.equal(GENERATORS[TOPIC], rovnice);
  for (let seed = 1; seed <= 400; seed++) assert.deepEqual(rovnice.generate(seed), rovnice.generate(seed), `seed ${seed}`);
});

test("rovnice: 400 seeds are valid, every template and count variant appears", () => {
  const seen = new Set();
  const variants = new Set();
  forSeeds(GENERATORS, TOPIC, 400, (q) => {
    assertValidQuestion(q);
    seen.add(q.meta.template);
    if (q.meta.template === "count") variants.add(q.meta.variant);
    assert.equal(q.kind, q.meta.template === "count" ? "choice" : "number");
  });
  assert.deepEqual([...seen].sort(), [...TEMPLATES].sort());
  assert.deepEqual([...variants].sort(), ["inf", "none", "one"]);
});

test("rovnice: no ugly text anywhere (prompt, choices, solution)", () => {
  forSeeds(GENERATORS, TOPIC, 400, (q, seed) => assertNotUgly(q, seed));
});

test("rovnice: numeric answers satisfy the equation recomputed from meta", () => {
  forSeeds(GENERATORS, TOPIC, 400, (q, seed) => {
    const m = q.meta;
    if (m.template === "count") return;
    assert.equal(q.answer.form, "any");
    const [l, r] = sides(m, q.answer.value);
    assert.ok(equals(l, r), `seed ${seed} ${m.template}: ${richToText(q.prompt)}`);
    assert.match(richToText(q.prompt), /^Vyřeš rovnici:\n/);
    if (m.template === "half") {
      assert.equal(q.answer.value.d, 2, `seed ${seed}`);
      assert.deepEqual(q.answer.value, f(m.c - m.b, 2));
    } else {
      assert.ok(Number.isInteger(q.answer.value.n) && q.answer.value.d === 1, `seed ${seed}`);
    }
  });
});

test("rovnice: parameters follow the table", () => {
  forSeeds(GENERATORS, TOPIC, 400, (q, seed) => {
    const m = q.meta;
    const why = `seed ${seed} ${m.template}`;
    if (m.template === "basic") {
      assert.ok(inRange(m.x0, -9, 12) && m.x0 !== 0, why);
      for (const k of [m.a, m.c]) assert.ok(inRange(k, -9, 9) && k !== 0, why);
      assert.notEqual(m.a, m.c, why);
      assert.ok(inRange(m.b, -20, 20), why);
      assert.equal(m.d, (m.a - m.c) * m.x0 + m.b, why);
      assert.ok(Math.abs(m.d) <= 60, why);
      assert.deepEqual(q.answer.value, f(m.x0), why);
    }
    if (m.template === "brackets") {
      assert.ok(inRange(m.x0, -9, 12) && m.x0 !== 0, why);
      for (const k of [m.a, m.c]) assert.ok(inRange(k, -6, 6) && k !== 0 && k !== 1, why);
      assert.notEqual(m.a, m.c, why);
      for (const k of [m.b, m.d]) assert.ok(inRange(k, -9, 9) && k !== 0, why);
      assert.equal(m.e, m.a * (m.x0 + m.b) - m.c * (m.x0 + m.d), why);
      assert.ok(Math.abs(m.e) <= 60, why);
      assert.deepEqual(q.answer.value, f(m.x0), why);
      const text = richToText(q.prompt);
      if (m.e === 0) assert.match(text, /\)$/, text);
      else assert.match(text, /\) [+−] \d+$/, text);
    }
    if (m.template === "fraction") {
      assert.ok(inRange(m.a, 2, 9) && inRange(m.c, -6, 9) && inRange(m.b, -9, 9) && m.b !== 0, why);
      assert.deepEqual(q.answer.value, f(m.a * m.c - m.b), why);
      assert.match(richToText(q.prompt), /^Vyřeš rovnici:\n\(x [+−] \d\)\/\d = −?\d$/, why);
    }
    if (m.template === "half") {
      assert.ok(inRange(m.b, -20, 20) && m.b !== 0 && inRange(m.c, -20, 20), why);
      assert.equal(Math.abs(m.c - m.b) % 2, 1, why);
    }
  });
});

test("rovnice: the fraction prompt uses a Rich part and a plain number denominator", () => {
  let n = 0;
  forSeeds(GENERATORS, TOPIC, 400, (q) => {
    if (q.meta.template !== "fraction") return;
    n++;
    const seg = q.prompt.find((s) => typeof s === "object" && "frac" in s);
    assert.ok(Array.isArray(seg.frac[0]) && typeof seg.frac[1] === "number");
    assert.equal(seg.frac[1], q.meta.a);
  });
  assert.ok(n > 10);
});

test("rovnice: solution ends with the Zkouška step that shows the answer", () => {
  forSeeds(GENERATORS, TOPIC, 400, (q, seed) => {
    if (q.meta.template === "count") return;
    const last = q.solution[q.solution.length - 1];
    const text = richToText(last);
    assert.match(text, /^Zkouška: L = .*, P = /, `seed ${seed}: ${text}`);
    assert.deepEqual(lastNumber(last), q.answer.value, `seed ${seed}: ${text}`);
    assert.ok(q.solution.length >= 3, `seed ${seed}`);
  });
});

test("rovnice: solution fractions are frac segments, never n/d text", () => {
  let n = 0;
  forSeeds(GENERATORS, TOPIC, 400, (q, seed) => {
    if (q.meta.template !== "half") return;
    n++;
    const last = q.solution[q.solution.length - 1];
    assert.ok(last.some((s) => typeof s === "object" && "frac" in s), `seed ${seed}`);
    for (const step of q.solution) {
      for (const s of step) if (typeof s === "string") assert.doesNotMatch(s, /\d\/\d/, `seed ${seed}: ${s}`);
    }
  });
  assert.ok(n > 10);
});

test("rovnice: count has fixed unshuffled choices and the right index", () => {
  const per = { one: 0, none: 0, inf: 0 };
  forSeeds(GENERATORS, TOPIC, 400, (q, seed) => {
    const m = q.meta;
    if (m.template !== "count") return;
    per[m.variant]++;
    assert.equal(q.kind, "choice");
    assert.deepEqual(q.choices.map((c) => richToText(c)), COUNT_CHOICES);
    assert.match(richToText(q.prompt), /^Kolik řešení má rovnice\?\n/);
    // classify by comparing the coefficients of the expanded sides
    const expected = m.lx === m.rx ? (m.lc === m.rc ? 2 : 1) : 0;
    assert.equal(q.correct, expected, `seed ${seed} ${JSON.stringify(m)}`);
    assert.ok(richToText(q.solution[q.solution.length - 1]).includes(COUNT_CHOICES[q.correct]), `seed ${seed}`);
    if (m.variant === "one") assert.notEqual(m.lx, m.rx);
    else {
      assert.ok(inRange(m.a, 2, 6) && inRange(m.b, -9, 9) && m.b !== 0, `seed ${seed}`);
      assert.equal(m.lx, m.a);
      assert.equal(m.lc, m.a * m.b);
      assert.equal(m.rx, m.a);
      assert.equal(m.rc, m.variant === "inf" ? m.a * m.b : m.c);
      assert.ok(m.variant === "inf" || (m.c !== m.a * m.b && inRange(m.c, -20, 20)), `seed ${seed}`);
    }
  });
  // roughly one third each
  const counts = Object.values(per);
  assert.ok(Math.min(...counts) >= 8, JSON.stringify(per));
  assert.ok(Math.max(...counts) <= 2.2 * Math.min(...counts), JSON.stringify(per));
});

test("rovnice: template weights are ordered 3 : 2 : 1", () => {
  const n = {};
  forSeeds(GENERATORS, TOPIC, 400, (q) => (n[q.meta.template] = (n[q.meta.template] || 0) + 1));
  assert.ok(n.basic > n.brackets && n.brackets > n.fraction, JSON.stringify(n));
});

test("rovnice: basic prompt is rebuilt from meta with formatPoly", () => {
  let n = 0;
  forSeeds(GENERATORS, TOPIC, 400, (q, seed) => {
    const m = q.meta;
    if (m.template !== "basic") return;
    n++;
    assert.equal(richToText(q.prompt), `Vyřeš rovnici:\n${formatPoly([[m.a, 1], [m.b, 0]])} = ${formatPoly([[m.c, 1], [m.d, 0]])}`, `seed ${seed}`);
  });
  assert.ok(n > 50);
});

test("rovnice: the move step never writes a zero, and a = 1 is substituted without a factor", () => {
  let zeros = 0;
  let ones = 0;
  forSeeds(GENERATORS, TOPIC, 400, (q, seed) => {
    const m = q.meta;
    const first = richToText(q.solution[0]);
    if (m.template === "basic" || (m.template === "count" && m.variant === "one")) {
      assert.doesNotMatch(first, /= 0 −|[+−] 0\b|\(0\)/, `seed ${seed}: ${first}`);
      if (m.b === 0 || m.d === 0) zeros++;
    }
    if (m.template === "basic" && m.a === 1) {
      ones++;
      const zk = richToText(q.solution[q.solution.length - 1]);
      assert.match(zk, new RegExp(`^Zkouška: L = ${m.x0 < 0 ? "−" : ""}${Math.abs(m.x0)}`), `seed ${seed}: ${zk}`);
    }
  });
  assert.ok(zeros > 0 && ones > 0, `zeros ${zeros}, ones ${ones}`);
});

test("rovnice: brackets Zkouška shows the bracket value before multiplying", () => {
  let minusOne = 0;
  forSeeds(GENERATORS, TOPIC, 400, (q, seed) => {
    const m = q.meta;
    if (m.template !== "brackets") return;
    const zk = richToText(q.solution[q.solution.length - 1]);
    const inner = `${formatNumber(m.x0)} ${m.b < 0 ? "−" : "+"} ${Math.abs(m.b)}`;
    const value = m.x0 + m.b;
    const par = (v) => (v < 0 ? `(${formatNumber(v)})` : formatNumber(v));
    const left =
      m.a === -1
        ? `−(${inner}) = ${formatNumber(-value)}`
        : `${formatNumber(m.a)} · (${inner}) = ${formatNumber(m.a)} · ${par(value)} = ${formatNumber(m.a * value)}`;
    assert.ok(zk.startsWith(`Zkouška: L = ${left}, P = `), `seed ${seed}: ${zk}`);
    if (m.a === -1 || m.c === -1) minusOne++;
  });
  assert.ok(minusOne > 0);
});

test("rovnice: negative half results use a minus in front of a positive frac", () => {
  let negatives = 0;
  forSeeds(GENERATORS, TOPIC, 400, (q, seed) => {
    if (q.meta.template !== "half" || q.answer.value.n >= 0) return;
    negatives++;
    const last = q.solution[q.solution.length - 1];
    const text = richToText(last);
    assert.match(text, /2 · \(−\d+\/2\) [+−] \d+ = /, `seed ${seed}: ${text}`);
    assert.match(text, /Výsledek: x = −\d+\/2$/, `seed ${seed}: ${text}`);
    assert.deepEqual(last.slice(-2), ["−", { frac: [-q.answer.value.n, 2] }], `seed ${seed}`);
  });
  assert.ok(negatives > 5);
});

test("rovnice: the fraction template multiplies without repeating the factor", () => {
  forSeeds(GENERATORS, TOPIC, 400, (q, seed) => {
    if (q.meta.template !== "fraction") return;
    const m = q.meta;
    const text = richToText(q.solution[0]);
    assert.equal(text, `Vynásob obě strany číslem ${m.a}: x ${m.b < 0 ? "−" : "+"} ${Math.abs(m.b)} = ${m.a * m.c < 0 ? "−" : ""}${Math.abs(m.a * m.c)}.`, `seed ${seed}`);
  });
});

test("rovnice: count-one explains the non-zero coefficient except when it is 1", () => {
  let one = 0;
  let other = 0;
  forSeeds(GENERATORS, TOPIC, 400, (q, seed) => {
    const m = q.meta;
    if (m.template !== "count" || m.variant !== "one") return;
    const text = richToText(q.solution[1]);
    const k = m.a - m.c;
    if (k === 1) {
      one++;
      assert.match(text, /^Sečti: x = −?\d+\.$/, `seed ${seed}: ${text}`);
    } else {
      other++;
      assert.ok(text.endsWith(" není nula, takže můžeme dělit."), `seed ${seed}: ${text}`);
    }
  });
  assert.ok(one > 0 && other > 0, `${one} ${other}`);
});
