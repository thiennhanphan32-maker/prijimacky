import { test } from "node:test";
import assert from "node:assert/strict";
import { GENERATORS } from "../js/generators/index.js";
import * as procenta from "../js/generators/procenta.js";
import { assertValidQuestion, forSeeds } from "./helpers/questions.js";
import { richToText } from "../js/lib/rich.js";
import { gcd } from "../js/lib/fraction.js";
import { formatNumber } from "../js/lib/format.js";

const TOPIC = "ma-procenta";
const TEMPLATES = ["part", "base", "percent", "discount", "increase", "interest"];
const WORD = ["discount", "increase", "interest"];
const NOTE = "U zkoušky se počítá i postup.";
const P = [5, 10, 15, 20, 25, 30, 40, 50, 60, 75, 80, 120, 150];
const PRICE_RANGE = {
  Bunda: [500, 3000],
  Kolo: [2000, 5000],
  Mobil: [1000, 5000],
  Batoh: [300, 1500],
  "Lístek do kina": [120, 300],
  Permanentka: [400, 2000],
  Oběd: [100, 250],
};
const VERB = {
  Bunda: "stála",
  Kolo: "stálo",
  Mobil: "stál",
  Batoh: "stál",
  "Lístek do kina": "stál",
  Permanentka: "stála",
  Oběd: "stál",
};

function answerOf(m) {
  switch (m.template) {
    case "part": return (m.p * m.Z) / 100;
    case "base": return m.Z;
    case "percent": return (m.V * 100) / m.Z;
    case "discount": return (m.X * (100 - m.p)) / 100;
    case "increase": return (m.X * (100 + m.p)) / 100;
    case "interest": {
      const interest = (m.J * m.r) / 100;
      return interest - (interest * 15) / 100;
    }
    default: throw new Error("unknown template " + m.template);
  }
}

test("procenta: registered and deterministic", () => {
  assert.equal(GENERATORS[TOPIC], procenta);
  for (let seed = 1; seed <= 400; seed++) assert.deepEqual(procenta.generate(seed), procenta.generate(seed), `seed ${seed}`);
});

test("procenta: 400 seeds are valid, every template appears", () => {
  const seen = new Set();
  forSeeds(GENERATORS, TOPIC, 400, (q) => {
    assertValidQuestion(q);
    assert.equal(q.kind, "number");
    assert.equal(q.answer.form, "any");
    seen.add(q.meta.template);
  });
  assert.deepEqual([...seen].sort(), [...TEMPLATES].sort());
});

test("procenta: answers are positive integers recomputed from meta", () => {
  forSeeds(GENERATORS, TOPIC, 400, (q, seed) => {
    const m = q.meta;
    const want = answerOf(m);
    assert.ok(Number.isInteger(want), `seed ${seed}: expected ${want}`);
    assert.deepEqual(q.answer.value, { n: want, d: 1 }, `seed ${seed} ${m.template}`);
    assert.ok(want > 0, `seed ${seed}`);
    if (m.template === "discount") assert.ok(want < m.X, `seed ${seed}`);
    if (m.template === "increase") assert.ok(want > m.X, `seed ${seed}`);
  });
});

test("procenta: parameters, notes and units follow the table", () => {
  forSeeds(GENERATORS, TOPIC, 400, (q, seed) => {
    const m = q.meta;
    const why = `seed ${seed} ${m.template}`;
    if (["part", "base", "percent"].includes(m.template)) {
      assert.ok(P.includes(m.p), why);
      assert.ok(m.Z >= 20 && m.Z <= 2000 && m.Z % (100 / gcd(m.p, 100)) === 0, why);
      assert.equal(m.V, (m.p * m.Z) / 100, why);
    }
    if (m.template === "discount") assert.ok([10, 15, 20, 25, 30, 40, 50].includes(m.p), why);
    if (m.template === "increase") assert.ok([5, 10, 15, 20, 25].includes(m.p), why);
    if (m.template === "discount" || m.template === "increase") {
      const [lo, hi] = PRICE_RANGE[m.item];
      assert.ok(m.X >= lo && m.X <= hi && m.X % 10 === 0, `${why}: X=${m.X}`);
    }
    if (m.template === "interest") {
      assert.ok(m.J % 10000 === 0 && m.J >= 10000 && m.J <= 200000, why);
      assert.ok(m.r >= 1 && m.r <= 5, why);
      assert.equal(((m.J * m.r) / 100) % 20, 0, why);
    }
    if (WORD.includes(m.template)) assert.equal(q.note, NOTE, why);
    else assert.equal(q.note, undefined, why);
    const unit = { part: undefined, base: undefined, percent: "%", discount: "Kč", increase: "Kč", interest: "Kč" }[m.template];
    assert.equal(q.answer.unit, unit, why);
  });
});

test("procenta: wording, no-break spaces, decimal comma", () => {
  forSeeds(GENERATORS, TOPIC, 400, (q, seed) => {
    const text = richToText(q.prompt);
    const all = [text, ...q.solution.map((s) => richToText(s))].join("\n");
    assert.doesNotMatch(all, /\d\.\d|undefined|NaN/, `seed ${seed}: ${all}`);
    // a number and its unit are joined by U+00A0, never by a normal space
    assert.doesNotMatch(all, /\d (?:%|Kč)/, `seed ${seed}: ${all}`);
    const m = q.meta;
    if (m.template === "part") assert.match(text, /^Kolik je \d+ % z [\d ]+\?$/, text);
    if (m.template === "base") assert.match(text, /^\d+ % z neznámého čísla je [\d ]+\. Urči to číslo\.$/, text);
    if (m.template === "percent") assert.match(text, /^Kolik procent je [\d ]+ z [\d ]+\?$/, text);
    if (m.template === "discount") {
      assert.match(text, /^\S+ (stál|stála|stálo) [\d ]+ Kč\. Ve výprodeji (ho|ji) zlevnili o \d+ %\. Kolik stojí teď\?$/, text);
    }
    if (m.template === "increase") {
      assert.match(text, /^\S+(?: do kina)? (stál|stála) [\d ]+ Kč\. Cena se zvýšila o \d+ %\. Kolik stojí teď\?$/, text);
    }
    if (m.template === "interest") {
      assert.match(text, /^(Paní Nováková uložila|Pan Dvořák uložil|Teta Jana uložila) [\d ]+ Kč na jeden rok\. Úroková míra je \d % ročně a z úroku se platí daň 15 %\./, text);
    }
  });
});

test("procenta: verb agrees with the item and all items occur", () => {
  const seen = new Set();
  forSeeds(GENERATORS, TOPIC, 400, (q) => {
    const m = q.meta;
    if (m.template !== "discount" && m.template !== "increase") return;
    seen.add(m.item);
    assert.ok(richToText(q.prompt).startsWith(`${m.item} ${VERB[m.item]} `), richToText(q.prompt));
  });
  assert.equal(seen.size, Object.keys(VERB).length);
});

test("procenta: solution has steps and ends with the answer", () => {
  forSeeds(GENERATORS, TOPIC, 400, (q, seed) => {
    const last = richToText(q.solution[q.solution.length - 1]);
    assert.ok(last.startsWith("Výsledek: "), `seed ${seed}: ${last}`);
    assert.ok(q.solution.length >= 2, `seed ${seed}`);
    const unit = q.answer.unit ? ` ${q.answer.unit}` : "";
    assert.ok(last.endsWith(formatNumber(q.answer.value) + unit), `seed ${seed}: ${last}`);
  });
});
