import { test } from "node:test";
import assert from "node:assert/strict";
import { onSphere } from "../js/lib/cities.js";
import {
  ARC_HALF, TILT, arcAngles, hitCity, labelPlace, lonOf, nearTurn, planetLayout, project, rotate, stepCity,
} from "../js/lib/planet.js";

const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} ~ ${b}`);
const globe = { cx: 200, cy: 300, r: 100 };

test("the place the planet is turned to is in the middle, its back side is hidden", () => {
  const p = project(onSphere(0.7, TILT), 0.7, globe);
  near(p.x, 200);
  near(p.y, 300);
  near(p.z, 1);
  assert.ok(project(onSphere(0.7 + Math.PI, -TILT), 0.7, globe).z < -0.99);
});

test("east is on the right, north is up", () => {
  assert.ok(project(onSphere(0.5, 0), 0, globe).x > 200);
  assert.ok(project(onSphere(0, 0.5), 0, globe).y < 300);
  const v = rotate(onSphere(1.2, 0.3), 0.4);
  near(Math.hypot(...v), 1);
});

test("turning to a city", () => {
  near(lonOf(onSphere(0.9, 0.4)), 0.9);
  near(nearTurn(0.1, 0.5), 0.5);
  near(nearTurn(3, -3), -3 + 2 * Math.PI);
  near(nearTurn(20, 0), 6 * Math.PI);
});

test("the tapped city is the nearest one on the near side", () => {
  const points = [{ x: 10, y: 10, z: 0.5 }, { x: 30, y: 10, z: 0.5 }, { x: 24, y: 10, z: -0.5 }, { x: 90, y: 90, z: 0.01 }];
  assert.equal(hitCity(points, 23, 10), 1);
  assert.equal(hitCity(points, 12, 12), 0);
  assert.equal(hitCity(points, 60, 60), -1);
  assert.equal(hitCity(points, 90, 90), -1);
  assert.equal(hitCity([], 0, 0), -1);
});

test("arrows go round the cities", () => {
  assert.equal(stepCity(-1, 1, 5), 0);
  assert.equal(stepCity(-1, -1, 5), 4);
  assert.equal(stepCity(4, 1, 5), 0);
  assert.equal(stepCity(0, -1, 5), 4);
  assert.equal(stepCity(0, 1, 0), -1);
});

test("the arc shows the percentage", () => {
  const top = -Math.PI / 2;
  near(arcAngles(0).end, top - ARC_HALF);
  near(arcAngles(50).end, top);
  near(arcAngles(100).end, top + ARC_HALF);
  near(arcAngles(250).end, top + ARC_HALF);
  near(arcAngles(-5).end, arcAngles(0).start);
});

test("the planet fits: under the header, the cities above the edge of the sheet", () => {
  for (const [w, h, top] of [[360, 340, 110], [375, 450, 110], [430, 470, 110], [320, 300, 130]]) {
    const { cx, cy, r } = planetLayout({ width: w, height: h, top, wide: false });
    assert.equal(cx, w / 2);
    assert.ok(cy - r - 16 >= top, "arc under the header");
    assert.ok(cy + r * 0.55 <= h - 24, "cities above the sheet");
    assert.ok(r <= w * 0.55 + 1);
  }
  const wide = planetLayout({ width: 640, height: 800, top: 120, wide: true });
  assert.ok(wide.cy + wide.r <= 800);
  assert.ok(wide.cx - wide.r >= 0);
  // narrow column: in the middle of the room
  const column = planetLayout({ width: 300, height: 800, top: 120, wide: true });
  assert.ok(column.cy - column.r > 250 && column.cy + column.r < 700);
  assert.ok(planetLayout({ width: 0, height: 0, top: 0, wide: false }).r > 0);
});

test("the label is above its city, or under it when there is no room, and inside", () => {
  const box = { width: 360, height: 400, top: 100 };
  assert.deepEqual(labelPlace({ x: 180, y: 300 }, { width: 120, height: 60 }, box), { x: 120, y: 222 });
  assert.deepEqual(labelPlace({ x: 180, y: 130 }, { width: 120, height: 60 }, box), { x: 120, y: 148 });
  assert.equal(labelPlace({ x: 2, y: 300 }, { width: 120, height: 60 }, box).x, 12);
  assert.equal(labelPlace({ x: 358, y: 300 }, { width: 120, height: 60 }, box).x, 228);
  // never over the bottom edge
  assert.equal(labelPlace({ x: 180, y: 160 }, { width: 120, height: 240 }, box).y, 148);
});
