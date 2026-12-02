import { frac, equals } from "./fraction.js";
import { formatNumber, formatFraction } from "./format.js";
import { richToSpeech, richToText } from "./rich.js";

// All of these are tried on text with plain spaces and without a sign.
const GROUPED = /^(\d{1,3}(?: \d{3})+|\d+)(?:[.,](\d+))?$/;
const FRACTION = /^(\d+|\d{1,3}(?: \d{3})+)\/(\d+)$/;
const MIXED = /^\d+ +(\d+)\/(\d+)$/;

// Other ways to write the unit after the number.
const UNIT_WORDS = {
  min: ["minut", "minuty", "minuta"],
  "%": ["procent", "procenta"],
  "Kč": ["korun", "koruny", "koruna"],
};

const HINTS = {
  empty: "Napiš odpověď.",
  format: "Tohle neumím přečíst jako číslo. Piš třeba 12, 0,5 nebo 3/4.",
  mixed: "Smíšené číslo zapiš jako zlomek, třeba 3/2.",
  "zero-denominator": "Jmenovatel nesmí být 0.",
};

const fail = (reason) => ({ ok: false, reason });

function stripSuffix(t, suffix) {
  const lower = t.toLowerCase();
  const s = suffix.toLowerCase();
  return lower.endsWith(s) ? t.slice(0, t.length - s.length).trimEnd() : t;
}

function stripUnit(t, unit) {
  const suffix = [unit, ...(UNIT_WORDS[unit] ?? [])].find((s) => t.toLowerCase().endsWith(s.toLowerCase()));
  const bare = suffix ? stripSuffix(t, suffix) : t;
  return unit === "Kč" ? stripSuffix(bare, ",-") : bare;
}

// "x = 5" -> "5"
function stripUnknown(t, unknown) {
  const [, letter, rest] = /^(\p{L}) *= *(.*)$/u.exec(t) ?? [];
  return letter?.toLowerCase() === unknown ? rest : t;
}

// unit: the unit of the answer; unknown: the letter (lower case) of an equation's unknown.
export function parseNumber(text, { unit, unknown } = {}) {
  let t = String(text ?? "").trim();
  if (t === "") return fail("empty");
  t = t.replace(/[−–‑]/g, "-").replace(/[  ]/g, " ");
  if (unknown) t = stripUnknown(t, unknown);
  if (t.endsWith("%")) t = t.slice(0, -1).trimEnd();
  else if (unit) t = stripUnit(t, unit);
  const [, sign, rest] = /^([+-]?) *([^]*)$/.exec(t);
  const negative = sign === "-";
  t = rest.replace(/ *\/ */g, "/");

  const mixed = MIXED.exec(t);
  const proper = mixed !== null && Number(mixed[1]) < Number(mixed[2]);
  const f = proper ? null : FRACTION.exec(t);
  if (f) {
    const n = Number(f[1].replaceAll(" ", "")) * (negative ? -1 : 1);
    const d = Number(f[2]);
    if (!Number.isSafeInteger(n) || !Number.isSafeInteger(d)) return fail("format");
    if (d === 0) return fail("zero-denominator");
    return { ok: true, value: frac(n, d), raw: { n, d }, isFraction: true };
  }
  if (mixed) return fail("mixed");

  const m = GROUPED.exec(t);
  if (!m) return fail("format");
  const intPart = m[1].replaceAll(" ", "");
  const decPart = m[2] ?? "";
  const n = Number(intPart + decPart) * (negative ? -1 : 1);
  const d = 10 ** decPart.length;
  if (!Number.isSafeInteger(n) || !Number.isSafeInteger(d)) return fail("format");
  const value = frac(n, d);
  return { ok: true, value, raw: value, isFraction: false };
}

function expectedNumber(answer) {
  const text = answer.form === "any" ? formatNumber(answer.value) : formatFraction(answer.value);
  return answer.unit ? `${text}\u00A0${answer.unit}` : text;
}

function checkNumber(q, response) {
  const { answer } = q;
  const expected = expectedNumber(answer);
  const parsed = parseNumber(response, { unit: answer.unit, unknown: answer.unknown });
  // nothing to judge: the student corrects it
  if (!parsed.ok) return { correct: false, unreadable: true, expected, hint: HINTS[parsed.reason] };
  if (!equals(parsed.value, answer.value)) return { correct: false, expected };
  if (answer.form === "lowest") {
    if (parsed.isFraction && parsed.raw.d !== parsed.value.d) {
      return { correct: false, expected, hint: "Hodnota sedí, ale zlomek ještě zkrať." };
    }
    if (!parsed.isFraction && parsed.value.d !== 1) {
      return { correct: false, expected, hint: "Hodnota sedí, ale výsledek zapiš jako zlomek." };
    }
  }
  return { correct: true, expected };
}

function checkChoice(q, response) {
  return { correct: response === q.correct, expected: richToText(q.choices[q.correct]) };
}

function checkStatements(q, response) {
  const given = Array.isArray(response) ? response : [];
  const details = q.truth.map((t, i) => given[i] === t);
  return {
    correct: details.every(Boolean),
    expected: q.truth.map((t) => (t ? "A" : "N")).join(", "),
    details,
  };
}

function checkLetter(q, response) {
  const given = Array.isArray(response) ? response : [];
  const details = q.gaps.map((g, i) => given[i] === g.correct);
  return {
    correct: details.every(Boolean),
    expected: richToText(q.prompt, q.gaps.map((g) => g.correct)),
    details,
  };
}

export function checkAnswer(question, response) {
  switch (question.kind) {
    case "number": return checkNumber(question, response);
    case "choice": return checkChoice(question, response);
    case "statements": return checkStatements(question, response);
    case "letter": return checkLetter(question, response);
    default: throw new RangeError(`checkAnswer: unknown kind ${question.kind}`);
  }
}

// The words on the buttons of a statements question.
export const TRUTH_WORDS = { true: "Platí", false: "Neplatí" };

const truthText = (truth) => truth.map((t) => TRUTH_WORDS[t]).join(", ");

// The right answer as the student sees it.
export const expectedText = (question, result) =>
  question.kind === "statements" ? truthText(question.truth) : result.expected;

export const verdictText = (result) => (result.correct ? "Správně!" : "Tohle není správně.");

// The whole feedback for a screen reader.
export function feedbackSpeech(question, result) {
  const expected = question.kind === "choice" ? richToSpeech(question.choices[question.correct]) : expectedText(question, result);
  const stop = /[.!?]$/.test(expected) ? "" : ".";
  return [verdictText(result), `Správná odpověď: ${expected}${stop}`, result.hint].filter(Boolean).join(" ");
}

// What the student answered, as plain text (for a reported question).
export function givenText(question, response) {
  switch (question.kind) {
    case "number": return String(response ?? "").trim();
    case "choice": return richToText(question.choices[response] ?? []);
    case "statements": return truthText(response);
    case "letter": return richToText(question.prompt, response);
    default: throw new RangeError(`givenText: unknown kind ${question.kind}`);
  }
}
