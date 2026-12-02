import { test } from "node:test";
import assert from "node:assert/strict";
import { GENERATORS } from "../js/generators/index.js";
import * as delitelnost from "../js/generators/delitelnost.js";
import { assertValidQuestion, forSeeds } from "./helpers/questions.js";
import { assertNotUgly, lastNumber } from "./helpers/ugly.js";
import { richToText } from "../js/lib/rich.js";

const TOPIC = "ma-delitelnost";
const TEMPLATES = ["statements", "lcm", "gcd", "lcm-word", "gcd-word", "factorization"];
const NBSP = " ";
const NOTE = "U zkoušky se počítá i postup.";
const BUS = [6, 8, 9, 10, 12, 15, 18, 20];
const SUP = "⁰¹²³⁴⁵⁶⁷⁸⁹";
const inRange = (v, lo, hi) => v >= lo && v <= hi;

// Plain loops, on purpose: nothing from fraction.js or the generators.
function gcdLoop(a, b) {
  let g = 1;
  for (let d = 1; d <= Math.min(a, b); d++) if (a % d === 0 && b % d === 0) g = d;
  return g;
}
function lcmLoop(a, b) {
  for (let m = Math.max(a, b); ; m++) if (m % a === 0 && m % b === 0) return m;
}
function isPrime(n) {
  if (n < 2) return false;
  for (let d = 2; d * d <= n; d++) if (n % d === 0) return false;
  return true;
}

function truthOf(N, item) {
  if (item.type === "prime") return isPrime(N);
  return N % item.k === 0;
}

test("delitelnost: registered and deterministic", () => {
  assert.equal(GENERATORS[TOPIC], delitelnost);
  for (let seed = 1; seed <= 400; seed++) assert.deepEqual(delitelnost.generate(seed), delitelnost.generate(seed), `seed ${seed}`);
});

test("delitelnost: 400 seeds are valid, every template appears", () => {
  const seen = new Set();
  forSeeds(GENERATORS, TOPIC, 400, (q) => {
    assertValidQuestion(q);
    seen.add(q.meta.template);
    const kind = { statements: "statements", factorization: "choice" }[q.meta.template] || "number";
    assert.equal(q.kind, kind);
  });
  assert.deepEqual([...seen].sort(), [...TEMPLATES].sort());
});

test("delitelnost: no ugly text anywhere (prompt, statements, choices, solution)", () => {
  forSeeds(GENERATORS, TOPIC, 400, (q, seed) => assertNotUgly(q, seed));
});

test("delitelnost: statements are parsed back, truth is recomputed and mixed", () => {
  let primes = 0;
  let total = 0;
  forSeeds(GENERATORS, TOPIC, 400, (q, seed) => {
    const m = q.meta;
    if (m.template !== "statements") return;
    total++;
    const why = `seed ${seed}`;
    assert.equal(richToText(q.prompt), "Rozhodni o každém tvrzení, zda platí:");
    assert.ok(inRange(m.N, 12, 400), why);
    if (isPrime(m.N)) primes++;
    assert.equal(q.statements.length, 3, why);
    assert.equal(q.truth.length, 3, why);
    const texts = q.statements.map((s) => richToText(s));
    assert.equal(new Set(texts).size, 3, why);
    texts.forEach((t, i) => {
      let item;
      let k = null;
      if (t === `${m.N} je prvočíslo.`) item = { type: "prime" };
      else {
        const d = /^(\d+) je dělitelné (\d+)\.$/.exec(t);
        const x = /^(\d+) je násobkem (\d+)\.$/.exec(t);
        const r = d || x;
        assert.ok(r, `${why}: ${t}`);
        assert.equal(Number(r[1]), m.N, why);
        k = Number(r[2]);
        if (d) assert.ok([3, 4, 6, 8, 9].includes(k), why);
        else assert.ok([12, 15].includes(k), why);
        item = { type: d ? "div" : "mult", k };
      }
      assert.deepEqual(m.items[i], item, why);
      assert.equal(q.truth[i], truthOf(m.N, item), `${why}: ${t}`);
    });
    assert.ok(q.truth.includes(true) && q.truth.includes(false), `${why}: needs a true and a false statement`);
    // solution: one step per statement, in order, starting with the text and the platí/neplatí word
    assert.equal(q.solution.length, 3, why);
    q.solution.forEach((step, i) => {
      const text = richToText(step);
      assert.ok(text.startsWith(`${texts[i]} — ${q.truth[i] ? "platí" : "neplatí"}`), `${why}: ${text}`);
      assert.ok(text.length > texts[i].length + 12, `${why}: reason missing: ${text}`);
    });
  });
  assert.ok(primes / total > 0.1 && primes / total < 0.4, `prime share ${primes}/${total}`);
});

test("delitelnost: lcm and gcd recomputed with loops", () => {
  forSeeds(GENERATORS, TOPIC, 400, (q, seed) => {
    const m = q.meta;
    const why = `seed ${seed} ${m.template}`;
    if (m.template === "lcm") {
      assert.ok(inRange(m.a, 4, 40) && inRange(m.b, 4, 40) && m.a !== m.b, why);
      const want = lcmLoop(m.a, m.b);
      assert.ok(want <= 300, why);
      assert.deepEqual(q.answer.value, { n: want, d: 1 }, why);
      assert.equal(richToText(q.prompt), `Urči nejmenší společný násobek čísel ${m.a} a ${m.b}.`, why);
      assert.equal(q.answer.unit, undefined, why);
      assert.equal(q.note, undefined, why);
    }
    if (m.template === "gcd") {
      assert.ok(inRange(m.a, 12, 120) && inRange(m.b, 12, 120) && m.a !== m.b, why);
      const want = gcdLoop(m.a, m.b);
      assert.ok(want >= 2, why);
      assert.deepEqual(q.answer.value, { n: want, d: 1 }, why);
      assert.equal(richToText(q.prompt), `Urči největšího společného dělitele čísel ${m.a} a ${m.b}.`, why);
      assert.equal(q.note, undefined, why);
    }
  });
});

test("delitelnost: word problems keep the wording, unit, note and no-break spaces", () => {
  forSeeds(GENERATORS, TOPIC, 400, (q, seed) => {
    const m = q.meta;
    const why = `seed ${seed} ${m.template}`;
    if (m.template === "lcm-word") {
      assert.ok(BUS.includes(m.a) && BUS.includes(m.b) && m.a !== m.b, why);
      assert.equal(
        richToText(q.prompt),
        `Autobus linky A odjíždí ze zastávky každých ${m.a}${NBSP}minut, autobus linky B každých ${m.b}${NBSP}minut. V 6.00 odjely oba autobusy současně. Za kolik minut nejdříve odjedou zase současně?`,
        why,
      );
      assert.deepEqual(q.answer.value, { n: lcmLoop(m.a, m.b), d: 1 }, why);
      assert.equal(q.answer.unit, "min", why);
      assert.equal(q.note, NOTE, why);
      const all = q.solution.map((s) => richToText(s)).join("\n");
      assert.doesNotMatch(all, /\d (?:min|minut)/, why);
      assert.match(richToText(q.solution[q.solution.length - 1]), new RegExp(`^Výsledek: \\d+${NBSP}min$`), why);
    }
    if (m.template === "gcd-word") {
      assert.ok(inRange(m.a, 12, 96) && inRange(m.b, 12, 96) && m.a !== m.b, why);
      assert.equal(
        richToText(q.prompt),
        `Máme ${m.a} jablek a ${m.b} hrušek. Chceme je rozdělit do co největšího počtu balíčků tak, aby v každém bylo stejně jablek a stejně hrušek a aby nic nezbylo. Kolik balíčků bude?`,
        why,
      );
      const want = gcdLoop(m.a, m.b);
      assert.ok(want >= 2, why);
      assert.deepEqual(q.answer.value, { n: want, d: 1 }, why);
      assert.equal(q.note, NOTE, why);
    }
  });
});

test("delitelnost: number templates end on the answer", () => {
  forSeeds(GENERATORS, TOPIC, 400, (q, seed) => {
    if (q.kind !== "number") return;
    assert.equal(q.answer.form, "any");
    const last = q.solution[q.solution.length - 1];
    assert.deepEqual(lastNumber(last), q.answer.value, `seed ${seed}: ${richToText(last)}`);
    assert.ok(q.solution.length >= 2, `seed ${seed}`);
  });
});

// "2² · 3 · 7" -> [[2, 2], [3, 1], [7, 1]]
function parseFactors(text) {
  return text.split(" · ").map((tok) => {
    const t = new RegExp(`^(\\d+)([${SUP}]*)$`).exec(tok);
    assert.ok(t, `bad factor token "${tok}" in "${text}"`);
    const exp = t[2] === "" ? 1 : Number([...t[2]].map((c) => SUP.indexOf(c)).join(""));
    return [Number(t[1]), exp];
  });
}
const productOf = (factors) => factors.reduce((p, [b, e]) => p * b ** e, 1);

test("delitelnost: factorization choices are told apart by recomputed products", () => {
  let n = 0;
  forSeeds(GENERATORS, TOPIC, 400, (q, seed) => {
    const m = q.meta;
    if (m.template !== "factorization") return;
    n++;
    const why = `seed ${seed} N=${m.N}`;
    assert.ok(m.N <= 400, why);
    assert.equal(richToText(q.prompt), `Který zápis je rozklad čísla ${m.N} na součin prvočísel?`, why);
    assert.equal(q.choices.length, 4, why);
    const parsed = q.choices.map((c) => parseFactors(richToText(c)));
    parsed.forEach((factors, i) => {
      const allPrime = factors.every(([b]) => isPrime(b));
      const ok = allPrime && productOf(factors) === m.N;
      assert.equal(ok, i === q.correct, `${why}: choice ${i} ${richToText(q.choices[i])}`);
    });
    const good = parsed[q.correct];
    assert.ok(good.every(([b]) => inRange(b, 2, 13)), why);
    assert.ok(good.reduce((s, [, e]) => s + e, 0) >= 3, `${why}: needs at least 3 prime factors`);
    assert.ok(good.length >= 2, why);
    for (let i = 1; i < good.length; i++) assert.ok(good[i][0] > good[i - 1][0], `${why}: bases ascend, one entry per prime`);
    // exponents are superscript segments, not typed digits
    q.choices.forEach((c) => c.forEach((s) => assert.ok(typeof s === "string" || ("pow" in s && s.pow[1] >= 2), why)));
    const last = richToText(q.solution[q.solution.length - 1]);
    assert.ok(last.includes(richToText(q.choices[q.correct])), `${why}: ${last}`);
  });
  assert.ok(n > 20);
});

test("delitelnost: every distractor kind occurs (merged pair, changed exponent, dropped power)", () => {
  const kinds = new Set();
  forSeeds(GENERATORS, TOPIC, 400, (q) => {
    if (q.meta.template !== "factorization") return;
    q.choices.forEach((c, i) => {
      if (i === q.correct) return;
      const f = parseFactors(richToText(c));
      if (f.some(([b]) => !isPrime(b))) kinds.add("merged");
      else if (productOf(f) !== q.meta.N) {
        const own = f.length < parseFactors(richToText(q.choices[q.correct])).length;
        kinds.add(own ? "dropped" : "exponent");
      }
    });
  });
  assert.deepEqual([...kinds].sort(), ["dropped", "exponent", "merged"]);
});

test("delitelnost: factorization shuffles the correct position", () => {
  const seen = new Set();
  forSeeds(GENERATORS, TOPIC, 400, (q) => {
    if (q.meta.template === "factorization") seen.add(q.correct);
  });
  assert.deepEqual([...seen].sort(), [0, 1, 2, 3]);
});

test("delitelnost: lcm, gcd and word problems never use numbers where one divides the other", () => {
  let n = 0;
  forSeeds(GENERATORS, TOPIC, 400, (q, seed) => {
    const m = q.meta;
    if (!["lcm", "gcd", "lcm-word", "gcd-word"].includes(m.template)) return;
    n++;
    assert.notEqual(m.a % m.b, 0, `seed ${seed} ${m.template} ${m.a} ${m.b}`);
    assert.notEqual(m.b % m.a, 0, `seed ${seed} ${m.template} ${m.a} ${m.b}`);
  });
  assert.ok(n > 100);
});

test("delitelnost: every factorization choice has at least 2 factors (a merged composite counts as one)", () => {
  forSeeds(GENERATORS, TOPIC, 400, (q, seed) => {
    if (q.meta.template !== "factorization") return;
    q.choices.forEach((c, i) => {
      const count = parseFactors(richToText(c)).reduce((s, [, e]) => s + e, 0);
      assert.ok(count >= 2, `seed ${seed} N=${q.meta.N} choice ${i}: ${richToText(c)}`);
    });
    assert.equal(new Set(q.choices.map((c) => richToText(c))).size, 4, `seed ${seed}`);
  });
});

test("delitelnost: prime share is 12 to 28 percent of statement questions", () => {
  let primes = 0;
  let total = 0;
  forSeeds(GENERATORS, TOPIC, 400, (q) => {
    if (q.meta.template !== "statements") return;
    total++;
    if (isPrime(q.meta.N)) primes++;
  });
  assert.ok(primes / total >= 0.12 && primes / total <= 0.28, `${primes}/${total}`);
});

test("delitelnost: statement reasons are true, recomputed from the numbers in the text", () => {
  const kinds = new Set();
  forSeeds(GENERATORS, TOPIC, 400, (q, seed) => {
    const m = q.meta;
    if (m.template !== "statements") return;
    q.solution.forEach((step, i) => {
      const text = richToText(step);
      const why = `seed ${seed}: ${text}`;
      const reason = text.slice(text.indexOf(":", text.indexOf("—")) + 2);
      const div = /(\d+) : (\d+) = (\d+)(?:, zbytek (\d+))?\.$/.exec(reason);
      if (div) {
        kinds.add("division");
        const [a, k, qt, r] = [div[1], div[2], div[3], div[4] ?? "0"].map(Number);
        assert.equal(Math.floor(a / k), qt, why);
        assert.equal(a % k, r, why);
        assert.equal(a, m.N, why);
        assert.equal(r === 0, q.truth[i], why);
      }
      const prime = /^není dělitelné žádným z prvočísel ([\d, ]+) a už (\d+) · (\d+) = (\d+) je víc než (\d+)\.$/.exec(reason);
      if (prime) {
        kinds.add("prime-true");
        const listed = prime[1].split(", ").map(Number);
        const expected = [];
        for (let p = 2; p * p <= m.N; p++) if (isPrime(p)) expected.push(p);
        assert.deepEqual(listed, expected, why);
        const next = Number(prime[2]);
        assert.ok(isPrime(next) && next * next > m.N && next > expected[expected.length - 1], why);
        assert.equal(Number(prime[4]), next * next, why);
        assert.equal(Number(prime[3]), next, why);
        assert.equal(Number(prime[5]), m.N, why);
        assert.ok(q.truth[i], why);
      }
      const falsePrime = /^(\d+) = (\d+) · (\d+)\.$/.exec(reason);
      if (falsePrime) {
        kinds.add("prime-false");
        const [n, a, b] = falsePrime.slice(1).map(Number);
        assert.equal(n, m.N, why);
        assert.equal(a * b, n, why);
        let smallest = 2;
        while (n % smallest !== 0) smallest++;
        assert.equal(a, smallest, why);
        assert.ok(!q.truth[i], why);
      }
    });
  });
  assert.deepEqual([...kinds].sort(), ["division", "prime-false", "prime-true"]);
});
