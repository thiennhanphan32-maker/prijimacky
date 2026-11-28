export function gcd(a, b) {
  a = Math.abs(a);
  b = Math.abs(b);
  while (b) [a, b] = [b, a % b];
  return a;
}

export function lcm(a, b) {
  return (a / gcd(a, b)) * b;
}

export function frac(n, d = 1) {
  if (!Number.isSafeInteger(n) || !Number.isSafeInteger(d)) {
    throw new RangeError("frac: n and d must be safe integers");
  }
  if (d === 0) throw new RangeError("frac: denominator is 0");
  if (n === 0) return { n: 0, d: 1 };
  const g = gcd(n, d);
  const sign = d < 0 ? -1 : 1;
  return { n: (sign * n) / g, d: (sign * d) / g };
}

export const add = (a, b) => frac(a.n * b.d + b.n * a.d, a.d * b.d);
export const sub = (a, b) => frac(a.n * b.d - b.n * a.d, a.d * b.d);
export const mul = (a, b) => frac(a.n * b.n, a.d * b.d);
export function div(a, b) {
  if (b.n === 0) throw new RangeError("div: division by zero");
  return frac(a.n * b.d, a.d * b.n);
}
export const neg = (a) => frac(-a.n, a.d);
export const equals = (a, b) => a.n === b.n && a.d === b.d;
export function compare(a, b) {
  const l = a.n * b.d;
  const r = b.n * a.d;
  return l < r ? -1 : l > r ? 1 : 0;
}
export const isInteger = (a) => a.d === 1;
