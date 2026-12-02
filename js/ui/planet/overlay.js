// Everything over the globe: stars, the arc, roads, cities and rings around today's cities.
import { noise } from "../../lib/cities.js";
import { ARC_GAP, EDGE, arcAngles, project } from "../../lib/planet.js";

const SPRITE = 36;
const SPRITE_SCALE = 2;
const VARIANTS = 6;
const sprites = new Map();

// The lights of a city: a glow with many small points. Drawn once for each variant and then only copied.
function lights(big, variant) {
  const key = `${big}${variant}`;
  if (sprites.has(key)) return sprites.get(key);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SPRITE * SPRITE_SCALE;
  const k = canvas.getContext("2d");
  k.scale(SPRITE_SCALE, SPRITE_SCALE);
  k.translate(SPRITE / 2, SPRITE / 2);
  const glow = k.createRadialGradient(0, 0, 0, 0, 0, big ? 15 : 8);
  glow.addColorStop(0, `rgb(140 178 255 / ${big ? 0.95 : 0.4})`);
  glow.addColorStop(0.3, `rgb(90 135 255 / ${big ? 0.42 : 0.16})`);
  glow.addColorStop(1, "rgb(70 120 255 / 0)");
  k.fillStyle = glow;
  k.fillRect(-16, -16, 32, 32);
  const count = big ? 46 : 12;
  for (let j = 0; j < count; j++) {
    const turn = noise(variant, j, 11) * 6.283;
    const far = noise(variant, j, 12) ** 2.2 * (big ? 11 : 5);
    const size = j < count / 4 ? 1.5 : 0.9;
    k.fillStyle = `rgb(${185 + Math.floor(noise(variant, j, 13) * 60)} ${210 + Math.floor(noise(variant, j, 14) * 35)} 255 / ${0.95 - far / 16})`;
    k.fillRect(Math.cos(turn) * far - size / 2, Math.sin(turn) * far - size / 2, size, size);
  }
  sprites.set(key, canvas);
  return canvas;
}

function drawLights(k, big, variant, { x, y, z }, alpha) {
  const flat = Math.max(0.45, z);
  k.globalAlpha = alpha;
  k.drawImage(lights(big, variant), x - SPRITE / 2, y - (SPRITE / 2) * flat, SPRITE, SPRITE * flat);
  k.globalAlpha = 1;
}

// Each kind has its own shape, the same as its mark in lists (see cityMark).
const SHAPES = {
  strong: (k, i, p, alpha) => drawLights(k, true, i % VARIANTS, p, alpha),
  partial(k, i, p, alpha) {
    drawLights(k, false, i % VARIANTS, p, alpha);
    k.strokeStyle = k.fillStyle = `rgb(150 185 255 / ${alpha})`;
    k.lineWidth = 1.25;
    k.beginPath();
    k.arc(p.x, p.y, 3.75, 0, 7);
    k.stroke();
    k.beginPath();
    k.arc(p.x, p.y, 3.75, Math.PI / 2, Math.PI * 1.5);
    k.fill();
  },
  weak(k, i, { x, y }, alpha) {
    k.strokeStyle = `rgb(255 143 143 / ${0.95 * alpha})`;
    k.lineWidth = 1.75;
    k.beginPath();
    for (const [dx, dy] of [[1, 1], [1, -1]]) {
      k.moveTo(x - 3 * dx, y - 3 * dy);
      k.lineTo(x + 3 * dx, y + 3 * dy);
    }
    k.stroke();
  },
  untested(k, i, { x, y }, alpha) {
    k.strokeStyle = `rgb(195 210 235 / ${0.75 * alpha})`;
    k.lineWidth = 1.25;
    k.beginPath();
    k.arc(x, y, 2.5, 0, 7);
    k.stroke();
  },
  soon(k, i, { x, y }, alpha) {
    k.fillStyle = `rgb(195 210 235 / ${0.6 * alpha})`;
    for (const dx of [-3, 0, 3]) k.fillRect(x + dx - 0.75, y - 0.75, 1.5, 1.5);
  },
  paper(k, i, { x, y }, alpha) {
    k.strokeStyle = `rgb(195 210 235 / ${0.75 * alpha})`;
    k.lineWidth = 1.25;
    k.strokeRect(x - 2.25, y - 3, 4.5, 6);
  },
};

function stars(k, { width, height, layout: { cx, cy, r } }) {
  const count = Math.min(140, Math.round((width * height) / 3500));
  for (let i = 0; i < count; i++) {
    const [x, y] = [noise(i, 1, 9) * width, noise(i, 2, 9) * height];
    if (Math.hypot(x - cx, y - cy) < r + 4) continue;
    const size = noise(i, 8, 9) > 0.85 ? 1.5 : 1;
    k.fillStyle = `rgb(220 232 255 / ${0.12 + noise(i, 4, 9) * 0.45})`;
    k.fillRect(x, y, size, size);
  }
}

function arc(k, { layout: { cx, cy, r }, percent }) {
  const { start, full, end } = arcAngles(percent);
  k.lineCap = "round";
  k.lineWidth = 4;
  k.strokeStyle = "rgb(52 74 122 / .9)";
  k.beginPath();
  k.arc(cx, cy, r + ARC_GAP, start, full);
  k.stroke();
  if (end <= start) return;
  k.strokeStyle = "#7ea6ff";
  k.beginPath();
  k.arc(cx, cy, r + ARC_GAP, start, end);
  k.stroke();
}

function roads(k, view, points) {
  const { cities, roads: list, lon, layout, glow } = view;
  for (const [a, b] of list) {
    if (points[a].z < EDGE || points[b].z < EDGE) continue;
    const lit = cities[a].kind === "strong" && cities[b].kind === "strong" && glow(a) === null && glow(b) === null;
    k.strokeStyle = lit ? `rgb(126 166 255 / ${0.6 * points[a].z})` : `rgb(160 185 225 / ${0.14 * points[a].z})`;
    k.lineWidth = lit ? 1.5 : 1;
    k.beginPath();
    for (let n = 0; n <= 8; n++) {
      const v = [0, 1, 2].map((i) => cities[a].v[i] + ((cities[b].v[i] - cities[a].v[i]) * n) / 8);
      const length = Math.hypot(...v);
      const p = project(v.map((x) => x / length), lon, layout);
      if (n === 0) k.moveTo(p.x, p.y);
      else k.lineTo(p.x, p.y);
    }
    k.stroke();
  }
}

// Before the globe is ready.
export function drawPlaceholder(k, { layout: { cx, cy, r } }) {
  const shade = k.createRadialGradient(cx - r * 0.5, cy - r * 0.5, 0, cx, cy, r * 1.2);
  shade.addColorStop(0, "#1b3a63");
  shade.addColorStop(0.5, "#0b1c36");
  shade.addColorStop(1, "#040a16");
  k.fillStyle = shade;
  k.beginPath();
  k.arc(cx, cy, r, 0, 7);
  k.fill();
}

export function drawSky(k, view) {
  stars(k, view);
  arc(k, view);
}

// glow(i): null, or { from, done } of a newly lit city: the kind it had and how far (0 to 1) the light is. Returns the places of the cities on the screen.
export function drawCities(k, view) {
  const { cities, lon, layout, stops, selected, glow } = view;
  const points = cities.map((city) => project(city.v, lon, layout));
  roads(k, view, points);
  points.forEach((p, i) => {
    if (p.z < EDGE) return;
    const fade = Math.min(1, p.z * 3);
    const g = glow(i);
    if (g === null) return SHAPES[cities[i].kind](k, i, p, fade);
    SHAPES[g.from](k, i, p, fade * (1 - g.done));
    SHAPES.strong(k, i, p, fade * g.done);
  });
  const ring = (i, radius, color, width) => {
    if (points[i].z < EDGE) return;
    k.strokeStyle = color;
    k.lineWidth = width;
    k.beginPath();
    k.arc(points[i].x, points[i].y, radius, 0, 7);
    k.stroke();
  };
  cities.forEach((city, i) => stops.has(city.id) && ring(i, 10, "#f2f4f8", 2));
  if (selected >= 0) ring(selected, 15, "#86b6ff", 2);
  return points;
}
