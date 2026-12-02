import { test } from "node:test";
import assert from "node:assert/strict";
import { roadStops } from "../js/lib/road.js";

test("one stop for each question, from edge to edge", () => {
  const { stops, progress } = roadStops(8, 3);
  assert.equal(stops.length, 8);
  assert.deepEqual(stops.map((s) => s.state), ["done", "done", "done", "here", "next", "next", "next", "next"]);
  assert.equal(stops[0].x, 10);
  assert.equal(stops[7].x, 250);
  assert.equal(progress, stops[3].x);
});

test("stops of a long session do not touch", () => {
  for (const n of [2, 8, 20, 24]) {
    const { stops } = roadStops(n, 1);
    for (let i = 1; i < n; i++) assert.ok(stops[i].x - stops[i - 1].x >= stops[i].r + stops[i - 1].r, String(n));
  }
});

test("one question", () => {
  const { stops } = roadStops(1, 0);
  assert.deepEqual(stops.map((s) => [s.x, s.state]), [[130, "here"]]);
});
