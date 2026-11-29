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

export function assertNotUgly(q, seed) {
  for (const text of shownTexts(q)) {
    assert.doesNotMatch(text, UGLY, `seed ${seed}: ${text}`);
    assert.doesNotMatch(text, ONE_BRACKET, `seed ${seed}: ${text}`);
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
      last = frac(seg.frac[0], seg.frac[1]);
    }
  }
  return last;
}
