// The simple planet for devices without WebGL2. The same interface as the WebGL one, but it draws into a 2D context.
// The tilt is fixed, so the sphere is computed once and turning only shifts the texture.
import { CONTINENTS, angleBetween, noise, onSphere } from "../../lib/cities.js";
import { TILT } from "../../lib/planet.js";

const [WIDTH, HEIGHT] = [512, 256];
const SIZE = 384;
const SLICE_MS = 6;

const smooth = (t) => t * t * (3 - 2 * t);
const mix = (a, b, t) => a + (b - a) * t;
const limit = (n, low, high) => Math.max(low, Math.min(high, n));

function softNoise(x, y, z) {
  const [X, Y, Z] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  const [u, v, w] = [smooth(x - X), smooth(y - Y), smooth(z - Z)];
  const plane = (k) => mix(
    mix(noise(X, Y, Z + k), noise(X + 1, Y, Z + k), u),
    mix(noise(X, Y + 1, Z + k), noise(X + 1, Y + 1, Z + k), u), v);
  return mix(plane(0), plane(1), w);
}

const terrain = (x, y, z) =>
  softNoise(x, y, z) * 0.54 + softNoise(x * 2.1, y * 2.1, z * 2.1) * 0.3 + softNoise(x * 4.3, y * 4.3, z * 4.3) * 0.16;

export function createFallbackGlobe() {
  const texture = new Uint8ClampedArray(WIDTH * HEIGHT * 3);
  const sphere = { at: [], row: [], col: [], light: [], r: [], g: [], b: [], a: [] };
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  let context = null;
  let image = null;
  let row = 0;

  function textureRow(y) {
    const lat = (0.5 - y / HEIGHT) * Math.PI;
    for (let x = 0; x < WIDTH; x++) {
      const v = onSphere(((x / WIDTH) * 2 - 1) * Math.PI, lat);
      const n = terrain(v[0] * 2.6 + 7, v[1] * 2.6 + 3, v[2] * 2.6 + 5);
      let land = -0.3;
      for (const c of Object.values(CONTINENTS)) land = Math.max(land, 1 - angleBetween(v, c.v) / (c.r * 1.22));
      land += (n - 0.5) * 1.7;
      const t = limit(land * 9, 0, 1);
      const h = n * 0.9;
      const shore = Math.max(0, 1 - Math.abs(land) * 14) * 10;
      const i = (y * WIDTH + x) * 3;
      texture[i] = mix(4 + h * 5, 27 + h * 30, t) + shore * 0.5;
      texture[i + 1] = mix(10 + h * 10, 36 + h * 36, t) + shore * 0.9;
      texture[i + 2] = mix(23 + h * 17, 50 + h * 38, t) + shore * 1.4;
    }
  }

  function sphereRow(y) {
    const r = SIZE / 2;
    const v = -(y + 0.5 - r) / r;
    const [c, s] = [Math.cos(TILT), Math.sin(TILT)];
    for (let x = 0; x < SIZE; x++) {
      const u = (x + 0.5 - r) / r;
      const q = u * u + v * v;
      if (q >= 1) continue;
      const z = Math.sqrt(1 - q);
      const edge = (1 - z) ** 3.2;
      const dawn = Math.max(0, -u * 0.75 + v * 0.8) ** 1.6;
      const sun = Math.max(0, -u * 0.6 + v * 0.7 - 0.28) * 1.15;
      sphere.at.push((y * SIZE + x) * 4);
      sphere.col.push(Math.floor((Math.atan2(u, -v * s + z * c) / Math.PI + 1) * 0.5 * WIDTH + WIDTH) % WIDTH);
      sphere.row.push(limit(Math.floor((0.5 - Math.asin(limit(v * c + z * s, -1, 1)) / Math.PI) * HEIGHT), 0, HEIGHT - 1) * WIDTH);
      sphere.light.push(0.42 + 0.58 * z + sun * 1.7);
      sphere.r.push(edge * (18 + 110 * dawn));
      sphere.g.push(edge * (34 + 150 * dawn));
      sphere.b.push(edge * (66 + 190 * dawn));
      sphere.a.push(255 * Math.min(1, (1 - Math.sqrt(q)) * r));
    }
  }

  return {
    kind: "simple",
    step() {
      const end = performance.now() + SLICE_MS;
      while (row < HEIGHT + SIZE && performance.now() < end) {
        if (row < HEIGHT) textureRow(row);
        else sphereRow(row - HEIGHT);
        row++;
      }
      if (row < HEIGHT + SIZE) return "more";
      context ??= canvas.getContext("2d");
      if (!context) return "failed";
      image ??= context.createImageData(SIZE, SIZE);
      return "ready";
    },
    dispose() {},
    draw(target, { lon, layout: { cx, cy, r } }) {
      const { data } = image;
      const { at, row: rows, col, light, r: red, g: green, b: blue, a: alpha } = sphere;
      const turn = (((Math.round((lon / (2 * Math.PI)) * WIDTH) % WIDTH) + WIDTH) % WIDTH);
      for (let k = 0; k < at.length; k++) {
        const i = at[k];
        const t = (rows[k] + ((col[k] + turn) % WIDTH)) * 3;
        data[i] = texture[t] * light[k] + red[k];
        data[i + 1] = texture[t + 1] * light[k] + green[k];
        data[i + 2] = texture[t + 2] * light[k] + blue[k];
        data[i + 3] = alpha[k];
      }
      context.putImageData(image, 0, 0);
      target.save();
      const glow = target.createRadialGradient(cx - r * 0.12, cy - r * 0.12, r * 0.9, cx - r * 0.12, cy - r * 0.12, r * 1.12);
      glow.addColorStop(0, "rgb(134 182 255 / .45)");
      glow.addColorStop(1, "rgb(90 140 230 / 0)");
      target.fillStyle = glow;
      target.beginPath();
      target.arc(cx - r * 0.12, cy - r * 0.12, r * 1.12, 0, 7);
      target.fill();
      target.imageSmoothingQuality = "high";
      target.drawImage(canvas, cx - r, cy - r, r * 2, r * 2);
      target.restore();
    },
  };
}
