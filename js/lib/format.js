const MINUS = "\u2212";
const NBSP = "\u00A0";
const SUPERSCRIPT = { 2: "\u00B2", 3: "\u00B3" };

function hasOnly2and5(d) {
  while (d % 2 === 0) d /= 2;
  while (d % 5 === 0) d /= 5;
  return d === 1;
}

function formatDecimal(x) {
  const r = Math.round(x * 1e10) / 1e10;
  if (r === 0) return "0";
  const [int, dec] = Math.abs(r).toFixed(10).replace(/\.?0+$/, "").split(".");
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);
  return (r < 0 ? MINUS : "") + grouped + (dec ? "," + dec : "");
}

export function formatFraction(f) {
  const sign = f.n < 0 ? MINUS : "";
  return f.d === 1 ? sign + Math.abs(f.n) : `${sign}${Math.abs(f.n)}/${f.d}`;
}

export function formatNumber(x) {
  if (typeof x === "object" && x !== null) {
    return hasOnly2and5(x.d) ? formatDecimal(x.n / x.d) : formatFraction(x);
  }
  return formatDecimal(x);
}

export function formatPoly(terms, variable = "x") {
  let out = "";
  for (const [coef, power] of terms) {
    if (coef === 0) continue;
    const abs = Math.abs(coef);
    let body;
    if (power === 0) body = String(abs);
    else {
      const sup = power === 1 ? "" : SUPERSCRIPT[power];
      body = (abs === 1 ? "" : String(abs)) + variable + sup;
    }
    if (out === "") out = (coef < 0 ? MINUS : "") + body;
    else out += (coef < 0 ? ` ${MINUS} ` : " + ") + body;
  }
  return out || "0";
}

export const inParens = (n) => (n < 0 ? `(${formatNumber(n)})` : formatNumber(n));
