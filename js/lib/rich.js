const SUPERSCRIPT = "⁰¹²³⁴⁵⁶⁷⁸⁹";
const MINUS = "−";
const BAD_TEXT = /undefined|NaN|Infinity|\[object/;

const superscript = (n) =>
  String(n)
    .replace("-", MINUS)
    .replace(/\d/g, (c) => SUPERSCRIPT[Number(c)]);

export const numberText = (n) => String(n).replace("-", MINUS);
const isRich = (x) => Array.isArray(x);
const hasFrac = (rich) => rich.some((s) => s !== null && typeof s === "object" && "frac" in s);

function partToText(part, fills) {
  if (isRich(part)) {
    const text = richToText(part, fills);
    return hasFrac(part) || /\s/.test(text) ? `(${text})` : text;
  }
  return numberText(part);
}

export function richToText(rich, fills) {
  let out = "";
  for (const seg of rich) {
    if (typeof seg === "string") out += seg;
    else if ("frac" in seg) out += `${partToText(seg.frac[0], fills)}/${partToText(seg.frac[1], fills)}`;
    else if ("pow" in seg) out += numberText(seg.pow[0]) + superscript(seg.pow[1]);
    else if ("sqrt" in seg) {
      out += isRich(seg.sqrt) ? `√(${richToText(seg.sqrt, fills)})` : `√${numberText(seg.sqrt)}`;
    } else if ("gap" in seg) out += fills && fills[seg.gap] !== undefined ? fills[seg.gap] : "_";
  }
  return out;
}

// How a screen reader should read a fraction or a root.
export function richToSpeech(rich, fills) {
  const part = (p) => {
    if (!isRich(p)) return numberText(p);
    const text = richToSpeech(p, fills);
    return /\s/.test(text) ? `(${text})` : text;
  };
  return rich
    .map((seg) => {
      if (typeof seg === "object" && "frac" in seg) return `${part(seg.frac[0])} lomeno ${part(seg.frac[1])}`;
      if (typeof seg === "object" && "sqrt" in seg) return `odmocnina z ${part(seg.sqrt)}`;
      return richToText([seg], fills);
    })
    .join("");
}

function validatePart(part, where, errors, nonZero = false) {
  if (typeof part === "number") {
    if (!Number.isFinite(part)) errors.push(`${where}: number is not finite`);
    else if (nonZero && part === 0) errors.push(`${where}: denominator is 0`);
  } else if (isRich(part)) {
    errors.push(...validateRich(part).map((e) => `${where}: ${e}`));
  } else errors.push(`${where}: must be a number or Rich`);
}

export function validateRich(rich) {
  if (!isRich(rich)) return ["rich: must be an array"];
  const errors = [];
  rich.forEach((seg, i) => {
    const where = `rich[${i}]`;
    if (typeof seg === "string") {
      if (BAD_TEXT.test(seg)) errors.push(`${where}: text contains a broken value`);
      return;
    }
    if (seg === null || typeof seg !== "object" || Array.isArray(seg)) {
      errors.push(`${where}: must be a string or a segment object`);
      return;
    }
    const keys = Object.keys(seg);
    if (keys.length !== 1) {
      errors.push(`${where}: segment must have exactly one key`);
      return;
    }
    const [key] = keys;
    const v = seg[key];
    if (key === "frac") {
      if (!Array.isArray(v) || v.length !== 2) errors.push(`${where}: frac needs two parts`);
      else v.forEach((p, j) => validatePart(p, `${where}.frac[${j}]`, errors, j === 1));
    } else if (key === "pow") {
      const ok =
        Array.isArray(v) &&
        v.length === 2 &&
        (typeof v[0] === "string" || Number.isFinite(v[0])) &&
        Number.isInteger(v[1]) &&
        v[1] >= 0;
      if (!ok) errors.push(`${where}: pow needs [base, non-negative integer exponent]`);
      else if (typeof v[0] === "string" && BAD_TEXT.test(v[0])) errors.push(`${where}: text contains a broken value`);
    } else if (key === "sqrt") {
      validatePart(v, `${where}.sqrt`, errors);
    } else if (key === "gap") {
      if (!Number.isInteger(v) || v < 0) errors.push(`${where}: gap must be a non-negative integer`);
    } else errors.push(`${where}: unknown segment "${key}"`);
  });
  return errors;
}
