// Geometry of the planet on the screen: rotation, projection, taps, the arc and the label.

const TAU = 2 * Math.PI;

// The planet only turns sideways; we look at it a little from above.
export const TILT = 0.1;
const [TILT_COS, TILT_SIN] = [Math.cos(TILT), Math.sin(TILT)];

// Cities nearer to the edge than this are not drawn and cannot be tapped.
export const EDGE = 0.04;
export const TAP_RADIUS = 24;

// A place on the planet turned to `lon`: x to the right, y up, z to us.
export function rotate([x, y, z], lon) {
  const [c, s] = [Math.cos(lon), Math.sin(lon)];
  const rx = x * c - z * s;
  const rz = x * s + z * c;
  return [rx, y * TILT_COS - rz * TILT_SIN, y * TILT_SIN + rz * TILT_COS];
}

export function project(v, lon, { cx, cy, r }) {
  const [x, y, z] = rotate(v, lon);
  return { x: cx + x * r, y: cy - y * r, z };
}

export const lonOf = (v) => Math.atan2(v[0], v[2]);

// The same turn as `to`, the nearest one from `from`.
export const nearTurn = (from, to) => to + Math.round((from - to) / TAU) * TAU;

export function hitCity(points, x, y) {
  let best = -1;
  let distance = TAP_RADIUS;
  points.forEach((p, i) => {
    if (p.z < EDGE) return;
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < distance) [best, distance] = [i, d];
  });
  return best;
}

export function stepCity(current, step, count) {
  if (count === 0) return -1;
  if (current < 0) return step > 0 ? 0 : count - 1;
  return (current + step + count) % count;
}

// Half of the arc over the planet, in radians.
export const ARC_HALF = 0.86;
export const ARC_GAP = 13;

export function arcAngles(percent) {
  const start = -Math.PI / 2 - ARC_HALF;
  const part = Math.max(0, Math.min(100, percent)) / 100;
  return { start, full: start + 2 * ARC_HALF, end: start + 2 * ARC_HALF * part };
}

// top: height of the numbers above the planet. On a phone the sheet covers the lower part of the planet,
// where no cities are; on a wide screen there is room for all of it.
export function planetLayout({ width, height, top, wide }) {
  const room = height - top - ARC_GAP - 12 - 24;
  const r = Math.max(48, wide ? Math.min(width * 0.45, room / 2) : Math.min(width * 0.55, room / 1.6));
  const highest = top + ARC_GAP + 12 + r;
  const cy = wide ? Math.max(highest, (highest + height - 24 - r) / 2) : highest;
  return { cx: width / 2, cy: Math.round(cy), r };
}

const MARGIN = 12;
const LABEL_GAP = 18;

export function labelPlace(point, size, box) {
  const x = Math.max(MARGIN, Math.min(box.width - MARGIN - size.width, point.x - size.width / 2));
  const above = point.y - size.height - LABEL_GAP;
  const y = above >= box.top ? above : Math.min(point.y + LABEL_GAP, box.height - MARGIN - size.height);
  return { x, y };
}
