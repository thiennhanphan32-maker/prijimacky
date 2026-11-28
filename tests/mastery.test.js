import { test } from "node:test";
import assert from "node:assert/strict";
import { topicStatus, STATUS_LABELS, masteryPercent } from "../js/lib/mastery.js";

const r = (...xs) => xs.map((x) => x === 1);

test("topicStatus table", () => {
  const rows = [
    [r(1, 1, 1), "strong"],
    [r(1, 1, 0), "partial"],
    [r(1, 0, 0), "partial"],
    [r(0, 0, 0), "weak"],
    [r(1, 1, 1, 1, 1, 0), "strong"],
    [r(1, 1, 1, 1, 0, 0), "partial"],
    [r(0, 0, 0, 0, 0, 1), "weak"],
    [r(1, 0), "untested"],
    [[], "untested"],
    [r(0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1), "strong"],
  ];
  for (const [results, status] of rows) assert.equal(topicStatus(results), status, JSON.stringify(results));
});

test("topicStatus does not mutate input", () => {
  const input = r(0, 0, 0, 0, 0, 0, 1, 1);
  const copy = [...input];
  topicStatus(input);
  assert.deepEqual(input, copy);
});

test("STATUS_LABELS", () => {
  assert.deepEqual(STATUS_LABELS, { untested: "Nezkoušeno", weak: "Neumím", partial: "Trochu", strong: "Umím" });
});

test("masteryPercent ignores paper-only topics", () => {
  const topics = [
    { id: "a", subject: "ma" },
    { id: "b", subject: "ma" },
    { id: "c", subject: "cj" },
    { id: "d", subject: "cj" },
    { id: "e", subject: "ma", paperOnly: true },
  ];
  const statuses = new Map([["a", "strong"], ["b", "partial"], ["c", "weak"], ["d", "untested"], ["e", "strong"]]);
  assert.equal(masteryPercent(topics, statuses), 38);
});

test("masteryPercent edge cases", () => {
  assert.equal(masteryPercent([], new Map()), 0);
  assert.equal(masteryPercent([{ id: "a", subject: "ma" }], new Map()), 0);
});
