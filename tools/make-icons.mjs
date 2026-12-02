// Draws the app icon (a planet on a dark sky) with no image library, and writes the three PNGs:
//   node tools/make-icons.mjs
// icon.svg shows the same design as a vector. If you change the design here, change it there too.

import zlib from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const BACKGROUND = [0x05, 0x05, 0x07];
// light edge to dark edge of the planet: position along the gradient and colour
const PLANET_STOPS = [
  [0, [0xc9, 0xd3, 0xff]],
  [0.35, [0x6f, 0x86, 0xff]],
  [0.7, [0x2c, 0x3a, 0xa8]],
  [1, [0x12, 0x16, 0x33]],
];
// Fractions of the icon size. The planet sits in the lower half and inside the
// central 80 % circle, so a round (maskable) crop does not cut it.
const PLANET = { x: 0.5, y: 0.62, r: 0.24 };
const LIGHT = { dx: -0.4, dy: -0.4, reach: 1.6 }; // light point, as a fraction of the radius from the centre
const STARS = [
  [0.2, 0.2, 1],
  [0.34, 0.1, 0.6],
  [0.52, 0.17, 0.9],
  [0.74, 0.12, 0.7],
  [0.84, 0.28, 1],
  [0.12, 0.38, 0.6],
  [0.66, 0.3, 0.5],
];
const STAR_COLOUR = [0xc9, 0xd3, 0xff];

const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

export function crc32(bytes) {
  let c = 0xffffffff;
  for (const byte of bytes) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type, "latin1"), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body), body.length + 4);
  return out;
}

export function encodePng(width, height, rgba) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8; // bit depth
  header[9] = 6; // colour type: RGBA
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height); // each row starts with filter type 0
  for (let y = 0; y < height; y++) {
    Buffer.from(rgba.buffer, rgba.byteOffset + y * stride, stride).copy(raw, y * (stride + 1) + 1);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", zlib.deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function planetColour(t) {
  const u = Math.min(1, Math.max(0, t));
  for (let i = 1; i < PLANET_STOPS.length; i++) {
    const [at, to] = PLANET_STOPS[i];
    if (u <= at) {
      const [from_at, from] = PLANET_STOPS[i - 1];
      const k = (u - from_at) / (at - from_at);
      return from.map((v, c) => v + (to[c] - v) * k);
    }
  }
  return PLANET_STOPS.at(-1)[1];
}

const mix = (a, b, k) => a.map((v, c) => v + (b[c] - v) * k);

export function drawPlanetIcon(size) {
  const rgba = new Uint8Array(size * size * 4);
  const cx = PLANET.x * size;
  const cy = PLANET.y * size;
  const r = PLANET.r * size;
  const lx = cx + LIGHT.dx * r;
  const ly = cy + LIGHT.dy * r;
  const starSize = Math.max(1, Math.round(size / 128));
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let colour = BACKGROUND;
      for (const [sx, sy, strength] of STARS) {
        const px = Math.floor(sx * size);
        const py = Math.floor(sy * size);
        if (x >= px && x < px + starSize && y >= py && y < py + starSize) colour = mix(BACKGROUND, STAR_COLOUR, strength);
      }
      // coverage of the disc by pixel centre distance, one pixel soft at the edge
      const coverage = Math.min(1, Math.max(0, r - Math.hypot(x + 0.5 - cx, y + 0.5 - cy) + 0.5));
      if (coverage > 0) {
        const t = Math.hypot(x + 0.5 - lx, y + 0.5 - ly) / (LIGHT.reach * r);
        colour = mix(colour, planetColour(t), coverage);
      }
      const at = (y * size + x) * 4;
      rgba[at] = Math.round(colour[0]);
      rgba[at + 1] = Math.round(colour[1]);
      rgba[at + 2] = Math.round(colour[2]);
      rgba[at + 3] = 255;
    }
  }
  return rgba;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const folder = join(dirname(fileURLToPath(import.meta.url)), "..", "icons");
  mkdirSync(folder, { recursive: true });
  for (const [file, size] of [["icon-192.png", 192], ["icon-512.png", 512], ["apple-touch-icon.png", 180]]) {
    writeFileSync(join(folder, file), encodePng(size, size, drawPlanetIcon(size)));
    console.log(`icons/${file} written (${size} x ${size})`);
  }
}
