// Generator for the topic "ma-delitelnost": divisibility, primes, lcm, gcd and factorization.
import { createRng, randInt, pick, shuffle } from "../lib/rng.js";
import { gcd, lcm, frac } from "../lib/fraction.js";
import { formatNumber } from "../lib/format.js";
import { weighted, retry } from "./util.js";

const NBSP = " ";
const NOTE = "U zkoušky se počítá i postup.";
const BUS_STEPS = [6, 8, 9, 10, 12, 15, 18, 20];
const SMALL_PRIMES = [2, 3, 5, 7, 11, 13];

const TEMPLATES = [
  ["statements", 2],
  ["lcm", 1],
  ["gcd", 1],
  ["lcm-word", 1],
  ["gcd-word", 1],
  ["factorization", 1],
];

const num = (x) => formatNumber(x);

function isPrime(n) {
  if (n < 2) return false;
  for (let d = 2; d * d <= n; d++) if (n % d === 0) return false;
  return true;
}
function nextPrime(p) {
  let n = p + 1;
  while (!isPrime(n)) n++;
  return n;
}
const PRIMES_12_400 = Array.from({ length: 389 }, (_, i) => i + 12).filter(isPrime);

// [[2, 2], [3, 1], [7, 1]] for 84, ascending by prime.
function factorize(n) {
  const out = [];
  for (let p = 2; n > 1; p++) {
    let e = 0;
    while (n % p === 0) {
      n /= p;
      e++;
    }
    if (e) out.push([p, e]);
  }
  return out;
}

// "2² · 3 · 7" as Rich: an exponent of 2 or more is a pow segment.
function factorsRich(entries) {
  const out = [];
  entries.forEach(([p, e], i) => {
    if (i > 0) out.push(" · ");
    out.push(e >= 2 ? { pow: [p, e] } : String(p));
  });
  return out;
}

function body(prompt, value, unit, solution, meta, note) {
  const answer = { value: frac(value, 1), form: "any" };
  if (unit) answer.unit = unit;
  const q = { kind: "number", prompt, answer, solution, meta };
  if (note) q.note = note;
  return q;
}

// ---- statements ----

const DIV_K = [3, 4, 6, 8, 9];
const MULT_K = [12, 15];
const digitSum = (n) => [...String(n)].reduce((s, c) => s + Number(c), 0);
const digitSumText = (n) => `${[...String(n)].join(" + ")} = ${digitSum(n)}`;

function statementText(N, item) {
  if (item.type === "prime") return `${num(N)} je prvočíslo.`;
  return item.type === "div" ? `${num(N)} je dělitelné ${item.k}.` : `${num(N)} je násobkem ${item.k}.`;
}

function truthOf(N, item) {
  return item.type === "prime" ? isPrime(N) : N % item.k === 0;
}

// A short true reason why the statement holds or fails.
function reason(N, item, truth) {
  if (item.type === "prime") {
    if (!truth) {
      const d = factorize(N)[0][0];
      return `${num(N)} = ${d} · ${num(N / d)}`;
    }
    const tested = [];
    let p = 2;
    for (; p * p <= N; p = nextPrime(p)) tested.push(p);
    return `není dělitelné žádným z prvočísel ${tested.join(", ")} a už ${p} · ${p} = ${p * p} je víc než ${num(N)}`;
  }
  const k = item.k;
  if (item.type === "div" && (k === 3 || k === 9)) {
    return `ciferný součet ${digitSumText(N)} ${truth ? "je" : "není"} dělitelný ${k}`;
  }
  if (item.type === "div" && k === 4) {
    const last = N < 100 ? String(N) : String(N % 100).padStart(2, "0");
    return `poslední dvojčíslí ${last} ${truth ? "je" : "není"} dělitelné 4`;
  }
  if (item.type === "div" && k === 6) {
    if (truth) return `číslo je sudé a ciferný součet ${digitSumText(N)} je dělitelný 3`;
    return N % 2 === 1 ? "číslo je liché, takže není dělitelné 2" : `ciferný součet ${digitSumText(N)} není dělitelný 3`;
  }
  const q = Math.floor(N / k);
  return truth ? `${num(N)} : ${k} = ${num(q)}` : `${num(N)} : ${k} = ${num(q)}, zbytek ${N % k}`;
}

function genStatements(rng) {
  const wantPrime = rng() < 0.2;
  const pool = [
    ...DIV_K.map((k) => ({ type: "div", k })),
    { type: "prime" },
    ...MULT_K.map((k) => ({ type: "mult", k })),
  ];
  const { N, items, truth } = retry("delitelnost statements", () => {
    const N = wantPrime ? pick(rng, PRIMES_12_400) : randInt(rng, 12, 400);
    if (!wantPrime && isPrime(N)) return null;
    const items = shuffle(rng, pool).slice(0, 3);
    const truth = items.map((it) => truthOf(N, it));
    return truth.includes(true) && truth.includes(false) ? { N, items, truth } : null;
  });
  const texts = items.map((it) => statementText(N, it));
  const solution = items.map((it, i) => [`${texts[i]} — ${truth[i] ? "platí" : "neplatí"}: ${reason(N, it, truth[i])}.`]);
  return {
    kind: "statements",
    prompt: ["Rozhodni o každém tvrzení, zda platí:"],
    statements: texts.map((t) => [t]),
    truth,
    solution,
    meta: { template: "statements", N, items },
  };
}

// ---- lcm and gcd ----

// "12 = 2² · 3" or "13 je prvočíslo"
function factorLine(n) {
  const f = factorize(n);
  return f.length === 1 && f[0][1] === 1 ? [`${n} je prvočíslo`] : [`${n} = `, ...factorsRich(f)];
}

function combine(fa, fb, mode) {
  const eb = new Map(fb);
  const out = [];
  for (const [p, e] of fa) {
    const other = eb.get(p) || 0;
    if (mode === "lcm") out.push([p, Math.max(e, other)]);
    else if (other) out.push([p, Math.min(e, other)]);
  }
  if (mode === "lcm") for (const [p, e] of fb) if (!fa.some(([q]) => q === p)) out.push([p, e]);
  return out.sort((x, y) => x[0] - y[0]);
}

// Steps that find the lcm or gcd of a and b by prime factorization (no "Výsledek").
function primeSteps(mode, a, b, value) {
  const fa = factorize(a);
  const fb = factorize(b);
  const entries = combine(fa, fb, mode);
  const intro = ["Rozlož obě čísla na prvočinitele: ", ...factorLine(a), ", ", ...factorLine(b), "."];
  const label =
    mode === "lcm"
      ? "NSN je součin všech prvočísel v nejvyšší mocnině: "
      : "NSD je součin společných prvočísel v nejnižší mocnině: ";
  const single = entries.length === 1 && entries[0][1] === 1;
  const calc = single ? [label, `${num(value)}.`] : [label, ...factorsRich(entries), ` = ${num(value)}.`];
  return [intro, calc];
}

// Two different numbers from draw() where neither divides the other and accept(a, b) holds.
function pairOf(draw, accept) {
  return retry("delitelnost pair", () => {
    const a = draw();
    const b = draw();
    return a !== b && a % b !== 0 && b % a !== 0 && accept(a, b) ? [a, b] : null;
  });
}

function genLcm(rng) {
  const [a, b] = pairOf(() => randInt(rng, 4, 40), (x, y) => lcm(x, y) <= 300);
  const l = lcm(a, b);
  const solution = [...primeSteps("lcm", a, b, l), [`Výsledek: ${num(l)}`]];
  return body([`Urči nejmenší společný násobek čísel ${a} a ${b}.`], l, undefined, solution, { template: "lcm", a, b });
}

function genGcd(rng) {
  const [a, b] = pairOf(() => randInt(rng, 12, 120), (x, y) => gcd(x, y) >= 2);
  const g = gcd(a, b);
  const solution = [...primeSteps("gcd", a, b, g), [`Výsledek: ${num(g)}`]];
  return body([`Urči největšího společného dělitele čísel ${a} a ${b}.`], g, undefined, solution, { template: "gcd", a, b });
}

function genLcmWord(rng) {
  const [a, b] = pairOf(() => pick(rng, BUS_STEPS), () => true);
  const l = lcm(a, b);
  const prompt = [
    `Autobus linky A odjíždí ze zastávky každých ${a}${NBSP}minut, autobus linky B každých ${b}${NBSP}minut. ` +
      "V 6.00 odjely oba autobusy současně. Za kolik minut nejdříve odjedou zase současně?",
  ];
  const solution = [
    [`Oba autobusy odjedou zároveň po násobku obou intervalů, hledáme tedy nejmenší společný násobek čísel ${a} a ${b}.`],
    ...primeSteps("lcm", a, b, l),
    [`Výsledek: ${num(l)}${NBSP}min`],
  ];
  return body(prompt, l, "min", solution, { template: "lcm-word", a, b }, NOTE);
}

function genGcdWord(rng) {
  const [a, b] = pairOf(() => randInt(rng, 12, 96), (x, y) => gcd(x, y) >= 2);
  const g = gcd(a, b);
  const prompt = [
    `Máme ${a} jablek a ${b} hrušek. Chceme je rozdělit do co největšího počtu balíčků tak, aby v každém bylo stejně jablek a stejně hrušek a aby nic nezbylo. Kolik balíčků bude?`,
  ];
  const solution = [
    [`Počet balíčků musí dělit ${a} i ${b}. Nejvíc jich bude největší společný dělitel čísel ${a} a ${b}.`],
    ...primeSteps("gcd", a, b, g),
    [`Výsledek: počet balíčků je ${num(g)}`],
  ];
  return body(prompt, g, undefined, solution, { template: "gcd-word", a, b }, NOTE);
}

// ---- factorization ----

// Random prime factors with product <= 400, at least 3 of them and at least 2 different primes.
function randomFactors(rng) {
  return retry("delitelnost factorization", () => {
    const count = randInt(rng, 3, 5);
    let N = 1;
    for (let i = 0; i < count; i++) N *= pick(rng, SMALL_PRIMES);
    const entries = factorize(N);
    return N <= 400 && entries.length >= 2 ? { N, entries } : null;
  });
}

const entriesKey = (entries) => entries.map(([p, e]) => `${p}^${e}`).join("·");

function mergedPair(rng, entries) {
  const list = entries.flatMap(([p, e]) => Array(e).fill(p));
  const i = randInt(rng, 0, list.length - 1);
  let j;
  do j = randInt(rng, 0, list.length - 1);
  while (j === i);
  const rest = list.filter((_, k) => k !== i && k !== j);
  const merged = factorize(rest.reduce((n, p) => n * p, 1)).concat([[list[i] * list[j], 1]]);
  return merged.filter(([, e]) => e > 0).sort((x, y) => x[0] - y[0]);
}

function changedExponent(rng, entries) {
  const k = randInt(rng, 0, entries.length - 1);
  const e = entries[k][1];
  const next = e === 1 || rng() < 0.5 ? e + 1 : e - 1;
  return entries.map(([p, old], i) => (i === k ? [p, next] : [p, old]));
}

function droppedPower(rng, entries) {
  const k = randInt(rng, 0, entries.length - 1);
  return entries.filter((_, i) => i !== k);
}

const factorCount = (entries) => entries.reduce((n, [, e]) => n + e, 0);

// Another prime in place of one factor, used when dropping a power would leave a lone number.
function replacedPrime(rng, entries) {
  const k = randInt(rng, 0, entries.length - 1);
  const other = pick(rng, SMALL_PRIMES.filter((p) => !entries.some(([q]) => q === p)));
  return [...entries.filter((_, i) => i !== k), [other, entries[k][1]]].sort((x, y) => x[0] - y[0]);
}

function droppedOrReplaced(rng, entries) {
  const dropped = droppedPower(rng, entries);
  return factorCount(dropped) >= 2 ? dropped : replacedPrime(rng, entries);
}

function genFactorization(rng) {
  return retry("delitelnost factorization choices", () => {
    const { N, entries } = randomFactors(rng);
    const options = [entries, mergedPair(rng, entries), changedExponent(rng, entries), droppedOrReplaced(rng, entries)];
    if (new Set(options.map(entriesKey)).size !== 4) return null;
    const steps = [];
    let rest = N;
    for (const [p, e] of entries) {
      for (let i = 0; i < e; i++) {
        steps.push(`${num(rest)} : ${p} = ${num(rest / p)}`);
        rest /= p;
      }
    }
    const flat = entries.flatMap(([p, e]) => Array(e).fill(String(p)));
    const solution = [
      [`Číslo dělíme prvočísly od nejmenšího: ${steps.join(", ")}.`],
      entries.some(([, e]) => e >= 2)
        ? ["Stejné činitele zapíšeme mocninou: ", `${flat.join(" · ")} = `, ...factorsRich(entries), "."]
        : ["Žádný činitel se neopakuje, mocniny nejsou potřeba."],
      ["Výsledek: ", ...factorsRich(entries)],
    ];
    const order = shuffle(rng, [0, 1, 2, 3]);
    return {
      kind: "choice",
      prompt: [`Který zápis je rozklad čísla ${num(N)} na součin prvočísel?`],
      choices: order.map((i) => factorsRich(options[i])),
      correct: order.indexOf(0),
      solution,
      meta: { template: "factorization", N, factors: entries },
    };
  });
}

export function generate(seed) {
  const rng = createRng(seed);
  const template = weighted(rng, TEMPLATES);
  if (template === "statements") return genStatements(rng);
  if (template === "lcm") return genLcm(rng);
  if (template === "gcd") return genGcd(rng);
  if (template === "lcm-word") return genLcmWord(rng);
  if (template === "gcd-word") return genGcdWord(rng);
  return genFactorization(rng);
}
