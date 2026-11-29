// Helpers shared by the question generators.
import { randInt } from "../lib/rng.js";
import { formatNumber, formatPoly } from "../lib/format.js";

export const MINUS = "−";
export const num = (x) => formatNumber(x);
export const poly = (terms) => formatPoly(terms);
// " + 3" or " − 3" (the number is never zero where this is used)
export const signed = (n) => ` ${n < 0 ? MINUS : "+"} ${num(Math.abs(n))}`;

// A random integer in lo..hi that is neither 0 nor one of the excluded values.
export function nonZero(rng, lo, hi, ...excluded) {
  let v;
  do v = randInt(rng, lo, hi);
  while (v === 0 || excluded.includes(v));
  return v;
}
const MAX_TRIES = 1000;

// Picks a name from [[name, weight], ...] using the seeded rng.
export function weighted(rng, table) {
  const total = table.reduce((sum, [, w]) => sum + w, 0);
  let r = rng() * total;
  for (const [name, w] of table) {
    r -= w;
    if (r < 0) return name;
  }
  return table[table.length - 1][0];
}

// Calls build() until it returns something other than null; null rejects a try.
export function retry(label, build) {
  for (let i = 0; i < MAX_TRIES; i++) {
    const result = build();
    if (result !== null && result !== undefined) return result;
  }
  throw new Error(`${label}: no valid question found in ${MAX_TRIES} tries`);
}
