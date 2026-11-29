// Generator for the topic "ma-zlomky": arithmetic with fractions.
import { createRng, randInt, pick } from "../lib/rng.js";
import { gcd, lcm, frac, add, sub, mul, div, compare } from "../lib/fraction.js";
import { formatFraction } from "../lib/format.js";

const MINUS = "−";
const ADD_SET = [2, 3, 4, 5, 6, 8, 9, 10, 12, 15];
const PREFIX = "Vypočítej a výsledek zapiš zlomkem v základním tvaru:\n";
const MAX_PART = 60;
const MAX_TRIES = 1000;

const TEMPLATES = [
  ["add", 2],
  ["sub", 2],
  ["mul", 1],
  ["div", 1],
  ["mixed", 1],
  ["complex", 1],
  ["priority", 1],
];

const txt = (n, d) => `${n}/${d}`;
const fmt = formatFraction;
// A usable result: not a whole number, and small enough to read at a glance.
const isNice = (f) => f.d >= 2 && f.d <= MAX_PART && Math.abs(f.n) <= MAX_PART;

function weighted(rng, table) {
  const total = table.reduce((sum, [, w]) => sum + w, 0);
  let r = rng() * total;
  for (const [name, w] of table) {
    r -= w;
    if (r < 0) return name;
  }
  return table[table.length - 1][0];
}

// Calls build() until it returns something; it returns null to reject a try.
function retry(template, build) {
  for (let i = 0; i < MAX_TRIES; i++) {
    const result = build();
    if (result) return result;
  }
  throw new Error(`zlomky: template "${template}" found no question in ${MAX_TRIES} tries`);
}

// A proper fraction a/b in lowest terms with b from ADD_SET, or null.
function properFraction(rng) {
  const b = pick(rng, ADD_SET);
  const a = randInt(rng, 1, b - 1);
  return gcd(a, b) === 1 ? [a, b] : null;
}

// A fraction a/b in lowest terms with a in 1..12 and b in 2..12, or null.
function anyFraction(rng) {
  const a = randInt(rng, 1, 12);
  const b = randInt(rng, 2, 12);
  return gcd(a, b) === 1 ? [a, b] : null;
}

const shownFrac = (a, b) => ({ frac: [a, b] });

function body(prompt, result, solution, meta) {
  return { kind: "number", prompt, answer: { value: result, form: "lowest" }, solution, meta };
}

// Steps for a/b + c/d or a/b − c/d (a/b and c/d in lowest terms).
function addSubSteps(op, a, b, c, d, result) {
  const common = lcm(b, d);
  const x = a * (common / b);
  const y = c * (common / d);
  const raw = op === "add" ? x + y : x - y;
  const steps = [[`Společný jmenovatel je ${common}.`]];
  const widened = [];
  if (common !== b) widened.push(`${txt(a, b)} = ${txt(x, common)}`);
  if (common !== d) widened.push(`${txt(c, d)} = ${txt(y, common)}`);
  if (widened.length) {
    steps.push([`Rozšiř ${widened.length > 1 ? "zlomky" : "zlomek"}: ${widened.join(", ")}.`]);
  }
  const verb = op === "add" ? "Sečti" : "Odečti";
  const sign = op === "add" ? "+" : MINUS;
  steps.push([`${verb} čitatele: ${x} ${sign} ${y} = ${raw}, tedy ${txt(raw, common)}.`]);
  if (gcd(raw, common) > 1) steps.push([`Zkrať: ${txt(raw, common)} = ${fmt(result)}.`]);
  steps.push([`Výsledek: ${fmt(result)}`]);
  return steps;
}

// Steps for the multiplication p/q · r/s that already has a result.
function mulSteps(p, q, r, s, result) {
  const steps = [[`Vynásob čitatele a jmenovatele: ${txt(p, q)} · ${txt(r, s)} = ${txt(p * r, q * s)}.`]];
  if (gcd(p * r, q * s) > 1) steps.push([`Zkrať: ${txt(p * r, q * s)} = ${fmt(result)}.`]);
  return steps;
}

function divSteps(a, b, c, d, result) {
  const flip = `${txt(a, b)} : ${txt(c, d)} = ${txt(a, b)} · ${txt(d, c)}`;
  const steps = [[`Dělit zlomkem znamená násobit převráceným zlomkem: ${flip}.`]];
  steps.push([`Vynásob čitatele a jmenovatele: ${txt(a * d, b * c)}.`]);
  if (gcd(a * d, b * c) > 1) steps.push([`Zkrať: ${txt(a * d, b * c)} = ${fmt(result)}.`]);
  steps.push([`Výsledek: ${fmt(result)}`]);
  return steps;
}

function genAdd(rng, op) {
  return retry(op, () => {
    const x = properFraction(rng);
    const y = properFraction(rng);
    if (!x || !y || x[1] === y[1]) return null;
    const [a, b] = x;
    const [c, d] = y;
    if (op === "sub" && compare(frac(a, b), frac(c, d)) <= 0) return null;
    const result = (op === "add" ? add : sub)(frac(a, b), frac(c, d));
    if (!isNice(result)) return null;
    const sign = op === "add" ? " + " : ` ${MINUS} `;
    const prompt = [PREFIX, shownFrac(a, b), sign, shownFrac(c, d)];
    return body(prompt, result, addSubSteps(op, a, b, c, d, result), { template: op, a, b, c, d });
  });
}

function genMul(rng) {
  return retry("mul", () => {
    const x = anyFraction(rng);
    const y = anyFraction(rng);
    if (!x || !y) return null;
    const [a, b] = x;
    const [c, d] = y;
    if (gcd(a, d) === 1 && gcd(c, b) === 1) return null;
    const result = mul(frac(a, b), frac(c, d));
    if (!isNice(result)) return null;
    const prompt = [PREFIX, shownFrac(a, b), " · ", shownFrac(c, d)];
    const solution = [...mulSteps(a, b, c, d, result), [`Výsledek: ${fmt(result)}`]];
    return body(prompt, result, solution, { template: "mul", a, b, c, d });
  });
}

function genDiv(rng, template) {
  return retry(template, () => {
    const x = anyFraction(rng);
    const y = anyFraction(rng);
    if (!x || !y) return null;
    const [a, b] = x;
    const [c, d] = y;
    const result = div(frac(a, b), frac(c, d));
    if (!isNice(result)) return null;
    let prompt;
    let solution = divSteps(a, b, c, d, result);
    if (template === "div") {
      prompt = [PREFIX, shownFrac(a, b), " : ", shownFrac(c, d)];
    } else {
      prompt = [PREFIX, { frac: [[shownFrac(a, b)], [shownFrac(c, d)]] }];
      solution = [[`Zlomková čára znamená dělení: ${txt(a, b)} : ${txt(c, d)}.`], ...solution];
    }
    return body(prompt, result, solution, { template, a, b, c, d });
  });
}

function genMixed(rng) {
  return retry("mixed", () => {
    const w = randInt(rng, 1, 5);
    const b = randInt(rng, 2, 9);
    const a = randInt(rng, 1, b - 1);
    if (gcd(a, b) !== 1) return null;
    const top = w * b + a;
    const result = frac(top, b);
    const prompt = ["Převeď smíšené číslo na zlomek v základním tvaru:\n", String(w), shownFrac(a, b)];
    const solution = [
      [`Celé číslo vynásob jmenovatelem: ${w} · ${b} = ${w * b}.`],
      [`Přičti čitatele: ${w * b} + ${a} = ${top}, tedy ${txt(top, b)}.`],
      [`Výsledek: ${fmt(result)}`],
    ];
    return body(prompt, result, solution, { template: "mixed", w, a, b });
  });
}

function genPriority(rng) {
  return retry("priority", () => {
    const x = properFraction(rng);
    const y = properFraction(rng);
    const z = properFraction(rng);
    if (!x || !y || !z) return null;
    const [a, b] = x;
    const [c, d] = y;
    const [e, f] = z;
    const product = mul(frac(c, d), frac(e, f));
    const result = add(frac(a, b), product);
    if (!isNice(result)) return null;
    const prompt = [PREFIX, shownFrac(a, b), " + ", shownFrac(c, d), " · ", shownFrac(e, f)];
    const reduced = gcd(c * e, d * f) > 1 ? ` = ${fmt(product)}` : "";
    const solution = [
      [`Nejdřív násob: ${txt(c, d)} · ${txt(e, f)} = ${txt(c * e, d * f)}${reduced}.`],
      ...addSubSteps("add", a, b, product.n, product.d, result),
    ];
    return body(prompt, result, solution, { template: "priority", a, b, c, d, e, f });
  });
}

export function generate(seed) {
  const rng = createRng(seed);
  const template = weighted(rng, TEMPLATES);
  if (template === "add" || template === "sub") return genAdd(rng, template);
  if (template === "mul") return genMul(rng);
  if (template === "div" || template === "complex") return genDiv(rng, template);
  if (template === "mixed") return genMixed(rng);
  return genPriority(rng);
}
