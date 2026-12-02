import { test } from "node:test";
import assert from "node:assert/strict";
import { chartPoints, clockText, mockDay, mockSeries, mockSummary, remainingSeconds, validatePoints } from "../js/lib/mocks.js";

const mock = (subject, day, points, testId = "t") => ({ testId, subject, points, day });

test("mockSeries: one subject, sorted by day, insertion order on the same day", () => {
  const mocks = Object.freeze([
    mock("ma", "2026-12-05", 30), mock("cj", "2026-12-01", 44), mock("ma", "2026-11-28", 25),
    mock("ma", "2026-12-05", 20), mock("ma", "2026-12-05", 40),
  ]);
  assert.deepEqual(mockSeries(mocks, "ma"), [
    { day: "2026-11-28", points: 25 }, { day: "2026-12-05", points: 30 },
    { day: "2026-12-05", points: 20 }, { day: "2026-12-05", points: 40 },
  ]);
  assert.deepEqual(mockSeries(mocks, "cj"), [{ day: "2026-12-01", points: 44 }]);
  assert.deepEqual(mockSeries([], "ma"), []);
});

test("remainingSeconds", () => {
  const start = "2026-11-28T10:00:00.000Z";
  const at = (iso) => remainingSeconds(start, 70, new Date(iso));
  assert.equal(at("2026-11-28T10:10:00.000Z"), 3600);
  assert.equal(at("2026-11-28T11:20:00.000Z"), 0);
  assert.equal(at("2026-11-28T10:00:00.300Z"), 4200);
  assert.equal(at("2026-11-28T11:09:59.500Z"), 1);
  // a clock moved back never gives more than the whole exam
  assert.equal(at("2026-11-28T09:00:00.000Z"), 4200);
});

test("clockText", () => {
  assert.deepEqual([4200, 3599, 61, 5, 0].map(clockText), ["70:00", "59:59", "01:01", "00:05", "00:00"]);
});

test("validatePoints: whole numbers 0 to 50 only", () => {
  assert.equal(validatePoints("37"), 37);
  assert.equal(validatePoints(" 50 "), 50);
  assert.equal(validatePoints("0"), 0);
  for (const bad of ["51", "3,5", "3.0", "", "  ", "-1", "+5", "1e1", "0x10", "ab", "3 7", "999999999999"]) {
    assert.equal(validatePoints(bad), null, bad);
  }
});

test("validatePoints: another maximum", () => {
  assert.equal(validatePoints("100", 100), 100);
  assert.equal(validatePoints("101", 100), null);
});

test("mockSummary: last and best result", () => {
  const mocks = [mock("ma", "2026-12-05", 30), mock("ma", "2026-11-28", 45), mock("cj", "2026-12-05", 1), mock("cj", "2026-12-06", 2)];
  assert.equal(mockSummary(mocks, "ma"), "Matematika: naposledy 30 bodů, nejlépe 45.");
  assert.equal(mockSummary(mocks, "cj"), "Čeština: naposledy 2 body, nejlépe 2.");
  assert.equal(mockSummary([], "ma"), null);
});

const box = { left: 0, top: 0, width: 100, height: 50 };

test("chartPoints: x by day across both subjects, y from 0 at the bottom to 50 at the top", () => {
  const mocks = [mock("ma", "2026-12-01", 0), mock("cj", "2026-12-11", 50), mock("ma", "2026-12-06", 25)];
  assert.deepEqual(chartPoints(mocks, "ma", box), [{ x: 0, y: 50 }, { x: 50, y: 25 }]);
  assert.deepEqual(chartPoints(mocks, "cj", box), [{ x: 100, y: 0 }]);
});

test("chartPoints: everything on one day is in the middle", () => {
  const mocks = [mock("ma", "2026-12-01", 10), mock("ma", "2026-12-01", 20)];
  assert.deepEqual(chartPoints(mocks, "ma", box), [{ x: 50, y: 40 }, { x: 50, y: 30 }]);
});

test("mockDay: the local day the timer started, also when it ends after midnight", () => {
  assert.equal(mockDay(new Date(2026, 11, 5, 23, 40).toISOString()), "2026-12-05");
  assert.equal(mockDay(new Date(2026, 11, 6, 0, 10).toISOString()), "2026-12-06");
});
