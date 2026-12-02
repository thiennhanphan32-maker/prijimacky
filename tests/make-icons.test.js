import { test } from "node:test";
import assert from "node:assert/strict";
import zlib from "node:zlib";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { crc32, encodePng, drawPlanetIcon } from "../tools/make-icons.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

function chunks(png) {
  const out = [];
  let at = 8;
  while (at < png.length) {
    const length = png.readUInt32BE(at);
    out.push({
      type: png.subarray(at + 4, at + 8).toString("latin1"),
      data: png.subarray(at + 8, at + 8 + length),
      crc: png.readUInt32BE(at + 8 + length),
    });
    at += 12 + length;
  }
  return out;
}

test("crc32 of IEND is the known value", () => {
  assert.equal(crc32(Buffer.from("IEND", "ascii")), 0xae426082);
});

test("encodePng writes a valid 8-bit RGBA PNG", () => {
  const png = encodePng(2, 1, Uint8Array.of(255, 0, 0, 255, 0, 255, 0, 255));
  assert.deepEqual([...png.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const parts = chunks(png);
  assert.deepEqual(parts.map((p) => p.type), ["IHDR", "IDAT", "IEND"]);
  const ihdr = parts[0].data;
  assert.equal(ihdr.readUInt32BE(0), 2);
  assert.equal(ihdr.readUInt32BE(4), 1);
  assert.equal(ihdr[8], 8);
  assert.equal(ihdr[9], 6);
  const idat = parts.filter((p) => p.type === "IDAT").map((p) => p.data);
  assert.deepEqual([...zlib.inflateSync(Buffer.concat(idat))], [0, 255, 0, 0, 255, 0, 255, 0, 255]);
  for (const p of parts) assert.equal(p.crc, crc32(Buffer.concat([Buffer.from(p.type, "latin1"), p.data])), p.type);
});

const pixel = (rgba, size, x, y) => [...rgba.subarray((y * size + x) * 4, (y * size + x) * 4 + 4)];

test("drawPlanetIcon draws a planet on the dark background", () => {
  const rgba = drawPlanetIcon(64);
  assert.equal(rgba.length, 64 * 64 * 4);
  assert.deepEqual(pixel(rgba, 64, 0, 0), [0x05, 0x05, 0x07, 0xff]);
  const sum = (p) => p[0] + p[1] + p[2];
  assert.ok(sum(pixel(rgba, 64, 32, 48)) > sum(pixel(rgba, 64, 0, 0)));
});

test("every pixel of the icon is opaque", () => {
  const rgba = drawPlanetIcon(48);
  for (let i = 3; i < rgba.length; i += 4) assert.equal(rgba[i], 255);
});

test("the planet is lit from the upper left", () => {
  const rgba = drawPlanetIcon(128);
  const sum = (x, y) => pixel(rgba, 128, x, y).slice(0, 3).reduce((a, b) => a + b, 0);
  assert.ok(sum(52, 70) > sum(76, 96));
});

test("the planet stays inside the maskable safe zone", () => {
  const size = 100;
  const rgba = drawPlanetIcon(size);
  const bg = [0x05, 0x05, 0x07];
  const lit = (p) => p[0] + p[1] + p[2] > 120;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (!lit(pixel(rgba, size, x, y))) continue;
      const d = Math.hypot(x + 0.5 - size / 2, y + 0.5 - size / 2);
      if (y > size / 2) assert.ok(d <= size * 0.4, `${x},${y}`);
    }
  }
  assert.deepEqual(pixel(rgba, size, 0, size - 1).slice(0, 3), bg);
});

test("the shipped icons, manifest and svg match the plan", () => {
  for (const [file, size] of [["icon-192.png", 192], ["icon-512.png", 512], ["apple-touch-icon.png", 180]]) {
    const png = readFileSync(join(root, "icons", file));
    const ihdr = chunks(png)[0].data;
    assert.equal(ihdr.readUInt32BE(0), size, file);
    assert.equal(ihdr.readUInt32BE(4), size, file);
  }
  const manifest = JSON.parse(readFileSync(join(root, "manifest.webmanifest"), "utf8"));
  assert.equal(manifest.name, "Přijímačky");
  assert.equal(manifest.short_name, "Přijímačky");
  assert.equal(manifest.description, "Příprava na jednotné přijímací zkoušky 2027: mapa témat, procvičování a plán.");
  assert.equal(manifest.start_url, "./");
  assert.equal(manifest.scope, "./");
  assert.equal(manifest.display, "standalone");
  assert.equal(manifest.background_color, "#050507");
  assert.equal(manifest.theme_color, "#050507");
  assert.deepEqual(
    manifest.icons.map((i) => [i.src, i.sizes, i.type, i.purpose]),
    [
      ["icon.svg", "any", "image/svg+xml", "any"],
      ["icons/icon-192.png", "192x192", "image/png", "any"],
      ["icons/icon-512.png", "512x512", "image/png", "any"],
      ["icons/icon-512.png", "512x512", "image/png", "maskable"],
    ],
  );
  const svg = readFileSync(join(root, "icon.svg"), "utf8");
  assert.match(svg, /<svg[^>]+viewBox="0 0 512 512"/);
  for (const colour of ["#050507", "#c9d3ff", "#6f86ff", "#2c3aa8", "#121633"]) assert.ok(svg.includes(colour), colour);
});

test("index.html links the manifest, icons and mobile app tags", () => {
  const html = readFileSync(join(root, "index.html"), "utf8");
  assert.match(html, /<link rel="manifest" href="manifest\.webmanifest">/);
  assert.match(html, /<link rel="icon" href="icon\.svg" type="image\/svg\+xml">/);
  assert.match(html, /<link rel="apple-touch-icon" href="icons\/apple-touch-icon\.png">/);
  assert.match(html, /<meta name="mobile-web-app-capable" content="yes">/);
  assert.match(html, /<meta name="apple-mobile-web-app-capable" content="yes">/);
  assert.match(html, /<meta name="theme-color" content="#050507">/);
});
