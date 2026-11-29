// Generator for the topic "ma-procenta": percentages and simple word problems.
import { createRng, randInt, pick } from "../lib/rng.js";
import { gcd, frac } from "../lib/fraction.js";
import { formatNumber } from "../lib/format.js";

const NBSP = " ";
const NOTE = "U zkoušky se počítá i postup.";
const P = [5, 10, 15, 20, 25, 30, 40, 50, 60, 75, 80, 120, 150];
const MAX_TRIES = 1000;

const TEMPLATES = [
  ["part", 2],
  ["base", 2],
  ["percent", 1],
  ["discount", 1],
  ["increase", 1],
  ["interest", 1],
];

// name, verb, pronoun for "zlevnili ho/ji", price range (all prices are multiples of 10)
const DISCOUNT_ITEMS = [
  { item: "Bunda", verb: "stála", it: "ji", min: 500, max: 3000 },
  { item: "Kolo", verb: "stálo", it: "ho", min: 2000, max: 5000 },
  { item: "Mobil", verb: "stál", it: "ho", min: 1000, max: 5000 },
  { item: "Batoh", verb: "stál", it: "ho", min: 300, max: 1500 },
];
const INCREASE_ITEMS = [
  { item: "Lístek do kina", verb: "stál", min: 120, max: 300 },
  { item: "Permanentka", verb: "stála", min: 400, max: 2000 },
  { item: "Oběd", verb: "stál", min: 100, max: 250 },
];
const SAVERS = [
  { name: "Paní Nováková", verb: "uložila" },
  { name: "Pan Dvořák", verb: "uložil" },
  { name: "Teta Jana", verb: "uložila" },
];

const num = (x) => formatNumber(x);
const percent = (p) => `${num(p)}${NBSP}%`;
const money = (x) => `${num(x)}${NBSP}Kč`;

function weighted(rng, table) {
  const total = table.reduce((sum, [, w]) => sum + w, 0);
  let r = rng() * total;
  for (const [name, w] of table) {
    r -= w;
    if (r < 0) return name;
  }
  return table[table.length - 1][0];
}

function retry(template, build) {
  for (let i = 0; i < MAX_TRIES; i++) {
    const result = build();
    if (result) return result;
  }
  throw new Error(`procenta: template "${template}" found no question in ${MAX_TRIES} tries`);
}

function body(prompt, value, unit, solution, meta, note) {
  const answer = { value: frac(value, 1), form: "any" };
  if (unit) answer.unit = unit;
  const q = { kind: "number", prompt, answer, solution, meta };
  if (note) q.note = note;
  return q;
}

// p, Z and V = p % of Z, all whole numbers.
function percentTriple(rng) {
  const p = pick(rng, P);
  const step = 100 / gcd(p, 100);
  const Z = step * randInt(rng, Math.ceil(20 / step), Math.floor(2000 / step));
  return { p, Z, V: (p * Z) / 100 };
}

function genPart(rng) {
  const { p, Z, V } = percentTriple(rng);
  const prompt = [`Kolik je ${percent(p)} z ${num(Z)}?`];
  const solution = [
    [`${percent(p)} z ${num(Z)} spočítáš jako ${num(Z)} · ${num(p)} : 100.`],
    [`Výsledek: ${num(V)}`],
  ];
  return body(prompt, V, undefined, solution, { template: "part", p, Z, V });
}

function genBase(rng) {
  const { p, Z, V } = percentTriple(rng);
  const prompt = [`${percent(p)} z neznámého čísla je ${num(V)}. Urči to číslo.`];
  const solution = [
    [`${percent(p)} je ${num(V)}, takže ${num(1)}${NBSP}% je ${num(V)} : ${num(p)} = ${num(frac(Z, 100))}.`],
    [`Celé číslo je 100${NBSP}%: ${num(frac(Z, 100))} · 100 = ${num(Z)}.`],
    [`Výsledek: ${num(Z)}`],
  ];
  return body(prompt, Z, undefined, solution, { template: "base", p, Z, V });
}

function genPercent(rng) {
  const { p, Z, V } = percentTriple(rng);
  const prompt = [`Kolik procent je ${num(V)} z ${num(Z)}?`];
  const solution = [
    [`Podíl je ${num(V)} : ${num(Z)} = ${num(frac(p, 100))}.`],
    [`${num(frac(p, 100))} je ${percent(p)}.`],
    [`Výsledek: ${percent(p)}`],
  ];
  return body(prompt, p, "%", solution, { template: "percent", p, Z, V });
}

// Price X (multiple of 10, in the item's range) such that X · (100 ± p) / 100 is whole.
function priceChange(rng, template, items, percents, sign) {
  return retry(template, () => {
    const it = pick(rng, items);
    const p = pick(rng, percents);
    const X = 10 * randInt(rng, it.min / 10, it.max / 10);
    const rate = 100 + sign * p;
    if ((X * rate) % 100 !== 0) return null;
    return { it, p, X, rate, result: (X * rate) / 100 };
  });
}

function genDiscount(rng) {
  const { it, p, X, rate, result } = priceChange(rng, "discount", DISCOUNT_ITEMS, [10, 15, 20, 25, 30, 40, 50], -1);
  const prompt = [
    `${it.item} ${it.verb} ${money(X)}. Ve výprodeji ${it.it} zlevnili o ${percent(p)}. Kolik stojí teď?`,
  ];
  const solution = [
    [`Po slevě se platí 100 − ${num(p)} = ${num(rate)}${NBSP}% původní ceny.`],
    [`${num(X)} · ${num(rate)} : 100 = ${num(result)}.`],
    [`Výsledek: ${money(result)}`],
  ];
  return body(prompt, result, "Kč", solution, { template: "discount", item: it.item, p, X }, NOTE);
}

function genIncrease(rng) {
  const { it, p, X, rate, result } = priceChange(rng, "increase", INCREASE_ITEMS, [5, 10, 15, 20, 25], 1);
  const prompt = [`${it.item} ${it.verb} ${money(X)}. Cena se zvýšila o ${percent(p)}. Kolik stojí teď?`];
  const solution = [
    [`Po zdražení je cena 100 + ${num(p)} = ${num(rate)}${NBSP}% původní ceny.`],
    [`${num(X)} · ${num(rate)} : 100 = ${num(result)}.`],
    [`Výsledek: ${money(result)}`],
  ];
  return body(prompt, result, "Kč", solution, { template: "increase", item: it.item, p, X }, NOTE);
}

function genInterest(rng) {
  const { name, verb } = pick(rng, SAVERS);
  const { J, r, interest } = retry("interest", () => {
    const J = 10000 * randInt(rng, 1, 20);
    const r = randInt(rng, 1, 5);
    const interest = (J * r) / 100;
    return interest % 20 === 0 ? { J, r, interest } : null;
  });
  const tax = (interest * 15) / 100;
  const result = interest - tax;
  const prompt = [
    `${name} ${verb} ${money(J)} na jeden rok. Úroková míra je ${percent(r)} ročně a z úroku se platí daň ${percent(15)}. ` +
      "Kolik korun úroku dostane po zdanění?",
  ];
  const solution = [
    [`Úrok za rok: ${num(J)} · ${num(r)} : 100 = ${money(interest)}.`],
    [`Daň z úroku: ${num(interest)} · 15 : 100 = ${money(tax)}.`],
    [`Po zdanění: ${num(interest)} − ${num(tax)} = ${money(result)}.`],
    [`Výsledek: ${money(result)}`],
  ];
  return body(prompt, result, "Kč", solution, { template: "interest", name, J, r }, NOTE);
}

export function generate(seed) {
  const rng = createRng(seed);
  const template = weighted(rng, TEMPLATES);
  switch (template) {
    case "part": return genPart(rng);
    case "base": return genBase(rng);
    case "percent": return genPercent(rng);
    case "discount": return genDiscount(rng);
    case "increase": return genIncrease(rng);
    default: return genInterest(rng);
  }
}
