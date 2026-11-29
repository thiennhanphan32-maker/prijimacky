// Generator for the topic "ma-vyrazy": algebraic expressions.
import { createRng, randInt, shuffle } from "../lib/rng.js";
import { gcd } from "../lib/fraction.js";
import { inParens } from "../lib/format.js";
import { weighted, retry, MINUS, num, poly, signed, nonZero } from "./util.js";

const TEMPLATES = [
  ["value", 2],
  ["expand", 2],
  ["binomial", 1],
  ["multiply", 1],
  ["factor", 1],
];

const P = (c2, c1, c0) => ({ 2: c2, 1: c1, 0: c0 });
const polyText = (p) => poly([[p[2], 2], [p[1], 1], [p[0], 0]]);
const lin = (k, c) => poly([[k, 1], [c, 0]]);
// first value as is, then " + x" / " − x"
const sumText = (values) => values.map((v, i) => (i === 0 ? num(v) : signed(v))).join("");

// A choice question from [correct, ...distractors], each { poly, text }; all must differ.
function choiceBody(rng, prompt, options, solution, meta) {
  const texts = new Set(options.map((o) => o.text));
  const polys = new Set(options.map((o) => JSON.stringify(o.poly)));
  if (texts.size !== options.length || polys.size !== options.length) return null;
  const order = shuffle(rng, options.map((_, i) => i));
  const shown = order.map((i) => options[i]);
  return {
    kind: "choice",
    prompt,
    choices: shown.map((o) => [o.text]),
    correct: order.indexOf(0),
    solution,
    meta: { ...meta, choicePolys: shown.map((o) => o.poly) },
  };
}

const opt = (p) => ({ poly: p, text: polyText(p) });

function genValue(rng) {
  const a = nonZero(rng, -3, 3);
  const b = randInt(rng, -9, 9);
  const c = randInt(rng, -9, 9);
  const v = nonZero(rng, -5, 5);
  const pw = `${inParens(v)}²`;
  const lead = a === 1 ? pw : a === -1 ? `${MINUS}${pw}` : `${num(a)} · ${pw}`;
  const terms = [[a, lead, a * v * v]];
  if (b !== 0) terms.push([b, Math.abs(b) === 1 ? inParens(v) : `${Math.abs(b)} · ${inParens(v)}`, b * v]);
  if (c !== 0) terms.push([c, String(Math.abs(c)), c]);
  const substituted = terms.map((t, i) => (i === 0 ? t[1] : `${t[0] < 0 ? MINUS : "+"} ${t[1]}`)).join(" ");
  const values = terms.map((t) => t[2]);
  const result = values.reduce((s, x) => s + x, 0);
  const prompt = [`Vypočítej hodnotu výrazu ${poly([[a, 2], [b, 1], [c, 0]])} pro x = ${num(v)}.`];
  const solution = [
    [`Dosaď za x číslo ${num(v)}, vyjde ${substituted}.`],
    [`Spočítej mocninu a součiny a sečti. Vyjde ${sumText(values)} = ${num(result)}.`],
    [`Výsledek je ${num(result)}.`],
  ];
  return {
    kind: "number",
    prompt,
    answer: { value: { n: result, d: 1 }, form: "any" },
    solution,
    meta: { template: "value", a, b, c, v },
  };
}

function genExpand(rng) {
  return retry("vyrazy expand", () => {
    const a = randInt(rng, 2, 6);
    const d = randInt(rng, 2, 6);
    const b = randInt(rng, 1, 5);
    const e = randInt(rng, 1, 5);
    const c = nonZero(rng, -9, 9);
    const f = nonZero(rng, -9, 9);
    const x = a * b - d * e;
    const k = a * c - d * f;
    const wrong = [P(0, x, a * c + d * f), P(0, x, a * c - f), P(0, a * b + d * e, k)];
    if (x === 0 || k === 0 || wrong.some((p) => p[1] === 0 || p[0] === 0)) return null;
    const prompt = [`Uprav výraz:\n${a}(${lin(b, c)}) − ${d}(${lin(e, f)})`];
    const first = P(0, a * b, a * c);
    const second = P(0, d * e, d * f);
    const result = P(0, x, k);
    const solution = [
      [`Roznásob první závorku: ${a}(${lin(b, c)}) = ${polyText(first)}.`],
      [`Roznásob druhou závorku: ${d}(${lin(e, f)}) = ${polyText(second)}.`],
      [`Odečti: (${polyText(first)}) − (${polyText(second)}) = ${polyText(result)}. Minus před závorkou mění znaménka.`],
      [`Výsledek je ${polyText(result)}`],
    ];
    return choiceBody(rng, prompt, [opt(result), ...wrong.map(opt)], solution, { template: "expand", a, b, c, d, e, f });
  });
}

function genBinomial(rng) {
  return retry("vyrazy binomial", () => {
    const p = randInt(rng, 1, 3);
    const q = nonZero(rng, -6, 6);
    const result = P(p * p, 2 * p * q, q * q);
    const wrong = [P(p * p, 0, q * q), P(p * p, p * q, q * q), P(p * p, 2 * p * q, -q * q)];
    const px = poly([[p, 1]]);
    const prompt = [`Umocni:\n(${lin(p, q)})²`];
    const solution = [
      [`Použij vzorec (u + v)² = u² + 2uv + v², kde u = ${px} a v = ${num(q)}.`],
      [`${p === 1 ? px : `(${px})`}² + 2 · ${px} · ${inParens(q)} + ${inParens(q)}² = ${polyText(result)}.`],
      [`Výsledek je ${polyText(result)}`],
    ];
    return choiceBody(rng, prompt, [opt(result), ...wrong.map(opt)], solution, { template: "binomial", p, q });
  });
}

// x · x + x · b + a · x + a · b for (x + a)(x + b): signs in front, a factor 1 left out.
function mulTerms(a, b) {
  const part = (...factors) => factors.filter((f) => f !== 1).join(" · ") || "1";
  const withSign = (n, ...factors) => ` ${n < 0 ? MINUS : "+"} ${part(...factors)}`;
  return (
    "x · x" +
    withSign(b, "x", Math.abs(b)) +
    withSign(a, Math.abs(a), "x") +
    withSign(a * b, Math.abs(a), Math.abs(b))
  );
}

function genMultiply(rng) {
  return retry("vyrazy multiply", () => {
    const a = nonZero(rng, -7, 7);
    const b = nonZero(rng, -7, 7);
    const result = P(1, a + b, a * b);
    const wrong = [P(1, 0, a * b), P(1, a + b, -a * b), P(1, a - b, a * b)];
    const prompt = [`Roznásob a uprav:\n(${lin(1, a)})(${lin(1, b)})`];
    const solution = [
      [`Každý člen první závorky vynásob každým členem druhé: ${mulTerms(a, b)}.`],
      [`Zapiš součiny: ${poly([[1, 2], [b, 1], [a, 1], [a * b, 0]])}.`],
      [`Sečti členy s x: ${polyText(result)}.`],
      [`Výsledek je ${polyText(result)}`],
    ];
    return choiceBody(rng, prompt, [opt(result), ...wrong.map(opt)], solution, { template: "multiply", a, b });
  });
}

function genFactor(rng) {
  return retry("vyrazy factor", () => {
    const k = randInt(rng, 2, 6);
    const m = randInt(rng, 1, 5);
    const n = nonZero(rng, -9, 9);
    if (gcd(m, Math.abs(n)) !== 1) return null;
    const sg = (v) => (v < 0 ? MINUS : "+");
    const text = (outer, inner, v) => `${outer === 1 ? "" : outer}x(${inner === 1 ? "" : inner}x ${sg(v)} ${Math.abs(v)})`;
    const opts = [
      { poly: P(k * m, k * n, 0), text: text(k, m, n) },
      { poly: P(k * m, -k * n, 0), text: text(k, m, -n) },
      { poly: P(k * m, k * k * n, 0), text: text(k, m, k * n) },
      { poly: P(k * m, n, 0), text: text(1, k * m, n) },
    ];
    const prompt = [`Rozlož na součin vytýkáním:\n${poly([[k * m, 2], [k * n, 1]])}`];
    const kx = `${k}x`;
    const solution = [
      [`Čísla ${k * m} a ${Math.abs(k * n)} mají největšího společného dělitele ${k} a oba členy obsahují x, vytkneme tedy ${kx}.`],
      [`${poly([[k * m, 2]])} = ${kx} · ${poly([[m, 1]])} a ${poly([[k * n, 1]])} = ${kx} · ${inParens(n)}.`],
      [`Výsledek je ${opts[0].text}`],
    ];
    return choiceBody(rng, prompt, opts, solution, { template: "factor", k, m, n });
  });
}

export function generate(seed) {
  const rng = createRng(seed);
  const template = weighted(rng, TEMPLATES);
  if (template === "value") return genValue(rng);
  if (template === "expand") return genExpand(rng);
  if (template === "binomial") return genBinomial(rng);
  if (template === "multiply") return genMultiply(rng);
  return genFactor(rng);
}
