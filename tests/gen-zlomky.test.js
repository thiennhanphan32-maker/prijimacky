import { test } from "node:test";
import assert from "node:assert/strict";
import { GENERATORS } from "../js/generators/index.js";
import * as zlomky from "../js/generators/zlomky.js";
import { assertValidQuestion, forSeeds } from "./helpers/questions.js";
import { richToText } from "../js/lib/rich.js";
import { frac, add, sub, mul, div, gcd, compare } from "../js/lib/fraction.js";
import { formatFraction } from "../js/lib/format.js";

const TOPIC = "ma-zlomky";
const TEMPLATES = ["add", "sub", "mul", "div", "mixed", "complex", "priority"];
const ADD_SET = [2, 3, 4, 5, 6, 8, 9, 10, 12, 15];

function expected(m) {
  const f = (n, d) => frac(n, d);
  switch (m.template) {
    case "add": return add(f(m.a, m.b), f(m.c, m.d));
    case "sub": return sub(f(m.a, m.b), f(m.c, m.d));
    case "mul": return mul(f(m.a, m.b), f(m.c, m.d));
    case "div":
    case "complex": return div(f(m.a, m.b), f(m.c, m.d));
    case "mixed": return f(m.w * m.b + m.a, m.b);
    case "priority": return add(f(m.a, m.b), mul(f(m.c, m.d), f(m.e, m.f)));
    default: throw new Error("unknown template " + m.template);
  }
}

function shown(m) {
  if (m.template === "mixed") return [[m.a, m.b]];
  if (m.template === "priority") return [[m.a, m.b], [m.c, m.d], [m.e, m.f]];
  return [[m.a, m.b], [m.c, m.d]];
}

test("zlomky: registered and deterministic", () => {
  assert.equal(GENERATORS[TOPIC], zlomky);
  for (let seed = 1; seed <= 400; seed++) assert.deepEqual(zlomky.generate(seed), zlomky.generate(seed), `seed ${seed}`);
});

test("zlomky: 400 seeds are valid, every template appears", () => {
  const seen = new Set();
  forSeeds(GENERATORS, TOPIC, 400, (q) => {
    assertValidQuestion(q);
    assert.equal(q.kind, "number");
    assert.equal(q.answer.form, "lowest");
    assert.equal(q.answer.unit, undefined);
    seen.add(q.meta.template);
  });
  assert.deepEqual([...seen].sort(), [...TEMPLATES].sort());
});

test("zlomky: answer is reduced and matches a recomputation from meta", () => {
  forSeeds(GENERATORS, TOPIC, 400, (q, seed) => {
    const v = q.answer.value;
    assert.equal(gcd(Math.abs(v.n), v.d), 1, `seed ${seed}`);
    assert.deepEqual(v, expected(q.meta), `seed ${seed} ${q.meta.template}`);
    assert.ok(v.d >= 2, `seed ${seed}: whole-number result`);
    if (q.meta.template !== "mixed") {
      assert.ok(v.d <= 60 && Math.abs(v.n) <= 60, `seed ${seed}: ${formatFraction(v)} too big`);
    }
  });
});

test("zlomky: parameters respect the template tables", () => {
  forSeeds(GENERATORS, TOPIC, 400, (q, seed) => {
    const m = q.meta;
    const why = `seed ${seed} ${m.template}`;
    for (const [n, d] of shown(m)) assert.equal(gcd(n, d), 1, `${why}: ${n}/${d} not reduced`);
    if (m.template === "add" || m.template === "sub") {
      assert.ok(ADD_SET.includes(m.b) && ADD_SET.includes(m.d) && m.b !== m.d, why);
      assert.ok(m.a >= 1 && m.a < m.b && m.c >= 1 && m.c < m.d, why);
    }
    if (m.template === "sub") assert.ok(compare(frac(m.a, m.b), frac(m.c, m.d)) > 0, why);
    if (m.template === "mul") {
      assert.ok(gcd(m.a, m.d) > 1 || gcd(m.c, m.b) > 1, `${why}: no cross-cancellation`);
    }
    if (["mul", "div", "complex"].includes(m.template)) {
      for (const x of [m.a, m.c]) assert.ok(x >= 1 && x <= 12, why);
      for (const x of [m.b, m.d]) assert.ok(x >= 2 && x <= 12, why);
    }
    if (m.template === "mixed") {
      assert.ok(m.w >= 1 && m.w <= 5 && m.b >= 2 && m.b <= 9 && m.a >= 1 && m.a < m.b, why);
    }
    if (m.template === "priority") {
      for (const x of [m.b, m.d, m.f]) assert.ok(ADD_SET.includes(x), why);
      assert.ok(m.a < m.b && m.c < m.d && m.e < m.f, why);
    }
  });
});

test("zlomky: prompts are clean and use the right structure", () => {
  forSeeds(GENERATORS, TOPIC, 400, (q, seed) => {
    const text = richToText(q.prompt);
    assert.doesNotMatch(text, /undefined|NaN|\b1x|\+ −|− −|−0\b/, `seed ${seed}: ${text}`);
    if (q.meta.template === "mixed") {
      assert.match(richToText(q.solution[0]), /^Celou část vynásob jmenovatelem: /);
      assert.ok(text.startsWith("Převeď smíšené číslo na zlomek v základním tvaru:\n"), text);
      assert.equal(q.prompt[1], `${q.meta.w} `);
      assert.match(text, /\d \d+\/\d+$/, text);
      assert.deepEqual(q.prompt[2], { frac: [q.meta.a, q.meta.b] });
    } else {
      assert.ok(text.startsWith("Vypočítej a výsledek zapiš zlomkem v základním tvaru:\n"), text);
    }
    if (q.meta.template === "complex") {
      assert.deepEqual(q.prompt[1], {
        frac: [[{ frac: [q.meta.a, q.meta.b] }], [{ frac: [q.meta.c, q.meta.d] }]],
      });
    }
  });
});

test("zlomky: solution names the moves and ends with the answer", () => {
  forSeeds(GENERATORS, TOPIC, 400, (q, seed) => {
    const steps = q.solution.map((s) => richToText(s));
    const last = steps[steps.length - 1];
    const t = q.meta.template;
    assert.ok(last.startsWith("Výsledek: "), `seed ${seed}: ${last}`);
    assert.ok(last.includes(formatFraction(q.answer.value)), `seed ${seed}: ${last}`);
    if (t === "add" || t === "sub") {
      assert.ok(steps[0].startsWith("Společný jmenovatel je "), steps[0]);
      assert.ok(steps.some((s) => s.startsWith(t === "add" ? "Sečti čitatele: " : "Odečti čitatele: ")));
      // "Zkrať" appears exactly when the unreduced result can be reduced
      const m = q.meta;
      const L = (m.b / gcd(m.b, m.d)) * m.d;
      const x = m.a * (L / m.b);
      const y = m.c * (L / m.d);
      const raw = t === "add" ? x + y : x - y;
      const reduces = steps.some((s) => s.startsWith("Zkrať: "));
      assert.equal(reduces, gcd(raw, L) > 1, `seed ${seed}`);
    }
    if (t === "priority") assert.ok(steps[0].startsWith("Nejdřív násob: "), steps[0]);
  });
});

test("zlomky: every fraction in a solution is a stacked frac segment", () => {
  forSeeds(GENERATORS, TOPIC, 400, (q, seed) => {
    for (const step of q.solution) {
      for (const seg of step) {
        if (typeof seg === "string") assert.doesNotMatch(seg, /\d\s*\/\s*\d/, `seed ${seed}: ${seg}`);
      }
    }
  });
});

test("zlomky: the last step ends with the reduced answer as a frac", () => {
  forSeeds(GENERATORS, TOPIC, 400, (q, seed) => {
    const last = q.solution[q.solution.length - 1];
    const fracs = last.filter((seg) => typeof seg === "object" && "frac" in seg);
    const { frac: [n, d] } = fracs[fracs.length - 1];
    assert.deepEqual(frac(n, d), q.answer.value, `seed ${seed}`);
  });
});

test("zlomky: multiplication steps show the products", () => {
  forSeeds(GENERATORS, TOPIC, 400, (q, seed) => {
    if (!["mul", "div", "complex", "priority"].includes(q.meta.template)) return;
    const steps = q.solution.map((s) => richToText(s));
    assert.ok(steps.some((s) => / · .*=.*\d · \d.*\/.*\d · \d/.test(s)), `seed ${seed}: ${steps.join(" | ")}`);
  });
});
