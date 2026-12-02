// Generator for the topic "ma-rovnice": linear equations.
import { createRng, randInt, pick } from "../lib/rng.js";
import { frac } from "../lib/fraction.js";
import { inParens } from "../lib/format.js";
import { weighted, retry, MINUS, num, poly, signed, nonZero } from "./util.js";

const PREFIX = "Vyřeš rovnici:\n";
const COUNT_CHOICES = ["Rovnice má právě jedno řešení.", "Rovnice nemá řešení.", "Rovnice má nekonečně mnoho řešení."];

const TEMPLATES = [
  ["basic", 3],
  ["brackets", 2],
  ["fraction", 1],
  ["half", 1],
  ["count", 1],
];

const F = (n, d) => ({ frac: [n, d] });
// A fraction n/d as Rich; a negative one is "−" in front of a positive frac segment.
const negFrac = (n, d) => (n < 0 ? [MINUS, F(-n, d)] : [F(n, d)]);
// "3(x + 2)", "−3(x − 2)" and "−(x + 2)"; the factor is never 1
const times = (k, inside) => (k === -1 ? `${MINUS}(${inside})` : `${num(k)}(${inside})`);

// k · v for the substitution steps: a factor 1 is dropped, −1 becomes a leading minus,
// and a negative value gets parentheses because it follows an operator.
function product(k, v) {
  if (k === 1) return num(v);
  if (k === -1) return v < 0 ? `${MINUS}(${num(v)})` : `${MINUS}${num(v)}`;
  return `${num(k)} · ${inParens(v)}`;
}

// "a = b = c" without repeating equal neighbours
function chain(...texts) {
  return texts.filter((t, i) => i === 0 || t !== texts[i - 1]).join(" = ");
}

// The left or right side with x0 put in: "9 · (−8) + 1 = −71".
function substitute(k, x0, b) {
  const text = `${product(k, x0)}${b === 0 ? "" : signed(b)}`;
  return chain(text, num(k * x0 + b));
}

// k(x0 + b) + e with x0 put in, the bracket's value shown before multiplying.
function substituteBracket(k, x0, b, e) {
  const tail = e === 0 ? "" : signed(e);
  const inner = `${num(x0)}${signed(b)}`;
  const value = x0 + b;
  const shown = k === -1 ? `${MINUS}(${inner})` : `${num(k)} · (${inner})`;
  const evaluated = k === -1 ? num(-value) : `${num(k)} · ${inParens(value)}`;
  return chain(`${shown}${tail}`, `${evaluated}${tail}`, num(k * value + e));
}

function body(prompt, x0, solution, meta) {
  return { kind: "number", prompt, answer: { value: x0, form: "any", unknown: "x" }, solution, meta };
}

// "Členy s x … čísla …" step for ax + b = cx + d; zero numbers are not written.
function moveStep(a, b, c, d) {
  let right;
  if (b === 0) right = num(d);
  else if (d === 0) right = num(-b);
  else right = `${num(d)} − ${inParens(b)}`;
  return `Členy s x převeď doleva, čísla doprava: ${poly([[a, 1], [-c, 1]])} = ${right}.`;
}

// Steps that solve ax + b = cx + d, starting from that form (no "Zkouška").
function linearSteps(a, b, c, d, x0) {
  const k = a - c;
  const rhs = d - b;
  const steps = [[moveStep(a, b, c, d)], [`Sečti: ${poly([[k, 1]])} = ${num(rhs)}.`]];
  if (k !== 1) steps.push([`Vyděl obě strany číslem ${num(k)}: x = ${num(rhs)} : ${inParens(k)} = ${num(x0)}.`]);
  return steps;
}

function genBasic(rng) {
  const p = retry("rovnice basic", () => {
    const x0 = nonZero(rng, -9, 12);
    const a = nonZero(rng, -9, 9);
    const c = nonZero(rng, -9, 9, a);
    const b = randInt(rng, -20, 20);
    const d = (a - c) * x0 + b;
    return Math.abs(d) <= 60 ? { a, b, c, d, x0 } : null;
  });
  const { a, b, c, d, x0 } = p;
  const prompt = [`${PREFIX}${poly([[a, 1], [b, 0]])} = ${poly([[c, 1], [d, 0]])}`];
  const solution = [
    ...linearSteps(a, b, c, d, x0),
    [`Zkouška: L = ${substitute(a, x0, b)}, P = ${substitute(c, x0, d)}. Rovnost platí. Výsledek: x = ${num(x0)}`],
  ];
  return body(prompt, frac(x0), solution, { template: "basic", ...p });
}

function genBrackets(rng) {
  const p = retry("rovnice brackets", () => {
    const x0 = nonZero(rng, -9, 12);
    const a = nonZero(rng, -6, 6, 1);
    const c = nonZero(rng, -6, 6, 1, a);
    const b = nonZero(rng, -9, 9);
    const d = nonZero(rng, -9, 9);
    const e = a * (x0 + b) - c * (x0 + d);
    return Math.abs(e) <= 60 ? { a, b, c, d, e, x0 } : null;
  });
  const { a, b, c, d, e, x0 } = p;
  const inner = (k) => poly([[1, 1], [k, 0]]);
  const prompt = [`${PREFIX}${times(a, inner(b))} = ${times(c, inner(d))}${e === 0 ? "" : signed(e)}`];
  const rightConst = c * d + e;
  const solution = [
    [`Roznásob závorky: ${poly([[a, 1], [a * b, 0]])} = ${poly([[c, 1], [rightConst, 0]])}.`],
    ...linearSteps(a, a * b, c, rightConst, x0),
    [
      `Zkouška: L = ${substituteBracket(a, x0, b, 0)}, P = ${substituteBracket(c, x0, d, e)}.`,
      ` Rovnost platí. Výsledek: x = ${num(x0)}`,
    ],
  ];
  return body(prompt, frac(x0), solution, { template: "brackets", ...p });
}

function genFraction(rng) {
  const a = randInt(rng, 2, 9);
  const c = randInt(rng, -6, 9);
  const b = nonZero(rng, -9, 9);
  const x0 = a * c - b;
  const top = poly([[1, 1], [b, 0]]);
  const prompt = [PREFIX, { frac: [[top], a] }, ` = ${num(c)}`];
  const solution = [
    [`Vynásob obě strany číslem ${a}: ${top} = ${num(a * c)}.`],
    [`Číslo ${num(b)} převeď na pravou stranu: x = ${num(a * c)} − ${inParens(b)} = ${num(x0)}.`],
    [
      "Zkouška: L = ", F([`${num(x0)}${signed(b)}`], a), " = ", ...negFrac(a * c, a),
      ` = ${num(c)}, P = ${num(c)}. Rovnost platí. Výsledek: x = ${num(x0)}`,
    ],
  ];
  return body(prompt, frac(x0), solution, { template: "fraction", a, b, c });
}

function genHalf(rng) {
  const { b, c } = retry("rovnice half", () => {
    const b = nonZero(rng, -20, 20);
    const c = randInt(rng, -20, 20);
    return Math.abs(c - b) % 2 === 1 ? { b, c } : null;
  });
  const diff = c - b;
  const x0 = frac(diff, 2);
  const prompt = [`${PREFIX}${poly([[2, 1], [b, 0]])} = ${num(c)}`];
  const shown = diff < 0 ? ["(", MINUS, F(-diff, 2), ")"] : [F(diff, 2)];
  const solution = [
    [`Číslo ${num(b)} převeď na pravou stranu: 2x = ${num(c)} − ${inParens(b)} = ${num(diff)}.`],
    ["Vyděl obě strany dvěma: x = ", ...negFrac(diff, 2), "."],
    [
      "Zkouška: L = 2 · ", ...shown, `${signed(b)} = ${num(diff)}${signed(b)} = ${num(c)}, P = ${num(c)}.`,
      " Rovnost platí. Výsledek: x = ", ...negFrac(diff, 2),
    ],
  ];
  return body(prompt, x0, solution, { template: "half", b, c });
}

// The equation a(x + b) = a x + c with the same slope on both sides.
function sameSlope(rng, variant) {
  const a = randInt(rng, 2, 6);
  const b = nonZero(rng, -9, 9);
  const ab = a * b;
  const c = variant === "inf" ? ab : retry("rovnice count", () => {
    const v = randInt(rng, -20, 20);
    return v === ab ? null : v;
  });
  const prompt = [`Kolik řešení má rovnice?\n${a}(${poly([[1, 1], [b, 0]])}) = ${poly([[a, 1], [c, 0]])}`];
  const first = `Roznásob závorku: ${poly([[a, 1], [ab, 0]])} = ${poly([[a, 1], [c, 0]])}.`;
  const second =
    variant === "inf"
      ? `Obě strany jsou stejné: po odečtení ${poly([[a, 1]])} vyjde ${num(ab)} = ${num(c)}, což platí pro každé x.`
      : `Po odečtení ${poly([[a, 1]])} vyjde ${num(ab)} = ${num(c)}, což nikdy neplatí.`;
  return { prompt, solution: [[first], [second]], lx: a, lc: ab, rx: a, rc: c, meta: { a, b, c } };
}

function genCount(rng) {
  const variant = pick(rng, ["one", "none", "inf"]);
  let part;
  if (variant === "one") {
    const { a, b, c, d } = retry("rovnice count one", () => {
      const a = nonZero(rng, -9, 9);
      const c = nonZero(rng, -9, 9, a);
      return { a, b: randInt(rng, -20, 20), c, d: randInt(rng, -20, 20) };
    });
    const k = a - c;
    part = {
      prompt: [`Kolik řešení má rovnice?\n${poly([[a, 1], [b, 0]])} = ${poly([[c, 1], [d, 0]])}`],
      solution: [
        [moveStep(a, b, c, d)],
        [`Sečti: ${poly([[k, 1]])} = ${num(d - b)}.${k === 1 ? "" : ` Číslo ${num(k)} není nula, takže můžeme dělit.`}`],
      ],
      lx: a, lc: b, rx: c, rc: d, meta: { a, b, c, d },
    };
  } else part = sameSlope(rng, variant);
  const correct = { one: 0, none: 1, inf: 2 }[variant];
  const solution = [...part.solution, [`Výsledek: ${COUNT_CHOICES[correct]}`]];
  const { lx, lc, rx, rc } = part;
  return {
    kind: "choice",
    prompt: part.prompt,
    choices: COUNT_CHOICES.map((t) => [t]),
    correct,
    solution,
    meta: { template: "count", variant, lx, lc, rx, rc, ...part.meta },
  };
}

export function generate(seed) {
  const rng = createRng(seed);
  const template = weighted(rng, TEMPLATES);
  if (template === "basic") return genBasic(rng);
  if (template === "brackets") return genBrackets(rng);
  if (template === "fraction") return genFraction(rng);
  if (template === "half") return genHalf(rng);
  return genCount(rng);
}
