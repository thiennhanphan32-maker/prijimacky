import assert from "node:assert/strict";
import { richToText } from "../../js/lib/rich.js";
import { frac } from "../../js/lib/fraction.js";

export const UGLY = /\b1x|\b0x|\+ −|− −|−0\b|= −0|undefined|NaN/;
export const ONE_BRACKET = /(^|[^\d,])1\(|−1\(/;

// Every piece of text the learner can see in a question.
export function shownTexts(q) {
  const out = [richToText(q.prompt)];
  for (const c of q.choices || []) out.push(richToText(c));
  for (const s of q.statements || []) out.push(richToText(s));
  for (const s of q.solution) out.push(richToText(s));
  return out;
}

// Substitution steps: no "2 · −3", no doubled or needless parentheses, no factor 1 in a product.
export const BAD_STEP = /[·+−] −| : −/;
export const BAD_SUBSTITUTION = /\(\(|\(−\d+\) ·|(^|[^\d,])1 ·/;

function negativeFrac(rich) {
  return rich.some((seg) => {
    if (seg === null || typeof seg !== "object" || !("frac" in seg)) return false;
    return seg.frac.some((part) => (typeof part === "number" ? part < 0 : negativeFrac(part)));
  });
}

export function assertNotUgly(q, seed) {
  for (const text of shownTexts(q)) {
    assert.doesNotMatch(text, UGLY, `seed ${seed}: ${text}`);
    assert.doesNotMatch(text, ONE_BRACKET, `seed ${seed}: ${text}`);
  }
  for (const step of q.solution) {
    const text = richToText(step);
    assert.ok(!negativeFrac(step), `seed ${seed}: negative frac segment in ${text}`);
    assert.doesNotMatch(text, BAD_STEP, `seed ${seed}: ${text}`);
    assert.doesNotMatch(text, BAD_SUBSTITUTION, `seed ${seed}: ${text}`);
  }
}

// The last number written in a Rich step, as a reduced Frac ({n, d}); a frac segment counts as one number.
export function lastNumber(step) {
  let last = null;
  for (const seg of step) {
    if (typeof seg === "string") {
      for (const m of seg.matchAll(/(−?)(\d+(?: \d{3})*)(?:,(\d+))?/g)) {
        const digits = m[2].replace(/ /g, "") + (m[3] ? "." + m[3] : "");
        last = frac(Math.round(Number(digits) * 1000) * (m[1] ? -1 : 1), 1000);
      }
    } else if ("frac" in seg && typeof seg.frac[0] === "number") {
      // a negative fraction is written as "−" in front of a positive frac segment
      const minus = step[step.indexOf(seg) - 1];
      const negative = typeof minus === "string" && minus.endsWith("−");
      last = frac((negative ? -1 : 1) * seg.frac[0], seg.frac[1]);
    }
  }
  return last;
}
