import { gcd } from "./fraction.js";
import { richToText, validateRich } from "./rich.js";

const REF = /^(g|b):([a-z0-9-]+)\/[A-Za-z0-9-]+$/;
const KINDS = ["number", "choice", "statements", "letter"];
const FORMS = ["any", "lowest", "integer"];
const BAD_TEXT = /undefined|NaN|Infinity|\[object/;

function gapIndexes(rich, found = new Set()) {
  for (const seg of rich) {
    if (seg === null || typeof seg !== "object") continue;
    if (Array.isArray(seg)) gapIndexes(seg, found);
    else if ("gap" in seg) found.add(seg.gap);
    else if ("frac" in seg && Array.isArray(seg.frac)) seg.frac.forEach((p) => Array.isArray(p) && gapIndexes(p, found));
    else if ("sqrt" in seg && Array.isArray(seg.sqrt)) gapIndexes(seg.sqrt, found);
  }
  return found;
}

function richList(list, name, min, max, errors) {
  if (!Array.isArray(list) || list.length < min || list.length > max) {
    errors.push(`${name}: needs ${min}-${max} entries`);
    return false;
  }
  let ok = true;
  list.forEach((r, i) => {
    const e = validateRich(r);
    if (e.length) ok = false;
    errors.push(...e.map((m) => `${name}[${i}]: ${m}`));
  });
  return ok;
}

function validateNumber(q, errors) {
  const a = q.answer;
  if (a === null || typeof a !== "object") return errors.push("answer: missing");
  const v = a.value;
  if (!v || !Number.isSafeInteger(v.n) || !Number.isSafeInteger(v.d) || v.d <= 0) {
    errors.push("answer.value: must be {n, d} with safe integers and d > 0");
  } else if (gcd(v.n, v.d) !== 1) errors.push("answer.value: must be reduced");
  if (!FORMS.includes(a.form)) errors.push(`answer.form: must be one of ${FORMS.join(", ")}`);
  if (a.form === "integer" && v && v.d !== 1) errors.push("answer: form integer needs an integer value");
  if (a.unit !== undefined && (typeof a.unit !== "string" || a.unit === "" || BAD_TEXT.test(a.unit))) {
    errors.push("answer.unit: must be a non-empty string");
  }
  if (a.unknown !== undefined && !/^[a-z]$/.test(a.unknown)) errors.push("answer.unknown: must be a small letter");
}

function validateChoice(q, errors) {
  if (!richList(q.choices, "choices", 2, 5, errors)) return;
  const texts = q.choices.map((c) => richToText(c));
  if (new Set(texts).size !== texts.length) errors.push("choices: two choices have the same text");
  if (!Number.isInteger(q.correct) || q.correct < 0 || q.correct >= q.choices.length) {
    errors.push("correct: must be an index into choices");
  }
}

function validateStatements(q, errors) {
  if (!richList(q.statements, "statements", 2, 4, errors)) return;
  if (!Array.isArray(q.truth) || q.truth.length !== q.statements.length || !q.truth.every((t) => typeof t === "boolean")) {
    errors.push("truth: must be one boolean per statement");
  }
}

function validateLetter(q, errors) {
  if (!Array.isArray(q.gaps) || q.gaps.length === 0) return errors.push("gaps: needs at least one gap");
  q.gaps.forEach((g, i) => {
    const opts = g && g.options;
    if (!Array.isArray(opts) || opts.length < 2 || !opts.every((o) => typeof o === "string" && o !== "" && !BAD_TEXT.test(o))) {
      return errors.push(`gaps[${i}].options: needs at least 2 non-empty strings`);
    }
    if (new Set(opts).size !== opts.length) errors.push(`gaps[${i}].options: duplicates`);
    if (!opts.includes(g.correct)) errors.push(`gaps[${i}].correct: not among the options`);
  });
  if (Array.isArray(q.prompt)) {
    const found = gapIndexes(q.prompt);
    for (let i = 0; i < q.gaps.length; i++) if (!found.has(i)) errors.push(`prompt: missing gap ${i}`);
    for (const i of found) if (i >= q.gaps.length) errors.push(`prompt: gap ${i} has no entry in gaps`);
  }
}

export function validateQuestion(q) {
  if (q === null || typeof q !== "object") return ["question: must be an object"];
  const errors = [];
  const m = typeof q.ref === "string" ? REF.exec(q.ref) : null;
  if (!m) errors.push("ref: must look like g:<topicId>/<seed> or b:<topicId>/<id>");
  if (typeof q.topicId !== "string" || q.topicId === "") errors.push("topicId: missing");
  else if (m && m[2] !== q.topicId) errors.push("ref: topic differs from topicId");
  if (!KINDS.includes(q.kind)) errors.push(`kind: must be one of ${KINDS.join(", ")}`);

  const promptErrors = validateRich(q.prompt);
  errors.push(...promptErrors.map((e) => `prompt: ${e}`));
  if (Array.isArray(q.prompt) && q.prompt.length === 0) errors.push("prompt: empty");

  if (q.kind === "number") validateNumber(q, errors);
  else if (q.kind === "choice") validateChoice(q, errors);
  else if (q.kind === "statements") validateStatements(q, errors);
  else if (q.kind === "letter") validateLetter(q, errors);

  if (Array.isArray(q.solution) && q.solution.length === 0) errors.push("solution: needs at least one step");
  else richList(q.solution, "solution", 1, Infinity, errors);

  if (q.note !== undefined && (typeof q.note !== "string" || BAD_TEXT.test(q.note))) {
    errors.push("note: must be a clean string");
  }
  return errors;
}
