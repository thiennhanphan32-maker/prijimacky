import { test } from "node:test";
import assert from "node:assert/strict";
import { buildDailyPlan, nextEntryTopics } from "../js/lib/plan.js";

const T = [
  { id: "ma-a", subject: "ma" },
  { id: "ma-b", subject: "ma" },
  { id: "ma-c", subject: "ma", paperOnly: true },
  { id: "cj-a", subject: "cj" },
  { id: "cj-b", subject: "cj" },
];
const ALL = ["ma-a", "ma-b", "ma-c", "cj-a", "cj-b"];
const m = (o) => new Map(Object.entries(o));
const untestedAll = () => m({ "ma-a": "untested", "ma-b": "untested", "ma-c": "untested", "cj-a": "untested", "cj-b": "untested" });
const blk = (kind, topicId, count) => ({ kind, topicId, subject: topicId.slice(0, 2), count });

test("A: entry blocks alternate subjects, skip paper-only and unavailable", () => {
  const plan = buildDailyPlan({
    topics: T, statuses: untestedAll(), answerCounts: new Map(),
    available: new Set(["ma-a", "ma-b", "ma-c", "cj-a"]), dueCount: 0, minutes: 20,
  });
  assert.deepEqual(plan.blocks, [blk("entry", "ma-a", 3), blk("entry", "cj-a", 3), blk("entry", "ma-b", 3)]);
  assert.equal(plan.total, 9);
});

test("B: review first, last block cut", () => {
  const plan = buildDailyPlan({
    topics: T,
    statuses: m({ "ma-a": "strong", "ma-b": "weak", "cj-a": "partial", "cj-b": "weak" }),
    answerCounts: new Map(), available: new Set(ALL), dueCount: 10, minutes: 10,
  });
  assert.deepEqual(plan.blocks, [{ kind: "review", count: 3 }, blk("practice", "ma-b", 3)]);
  assert.equal(plan.total, 6);
});

test("C: weak first, then alternate, entry count reduced by answers", () => {
  const plan = buildDailyPlan({
    topics: T,
    statuses: m({ "ma-a": "weak", "ma-b": "partial", "cj-a": "weak", "cj-b": "untested" }),
    answerCounts: m({ "cj-b": 1 }), available: new Set(ALL), dueCount: 0, minutes: 40,
  });
  assert.deepEqual(plan.blocks, [
    blk("practice", "ma-a", 4), blk("practice", "cj-a", 4), blk("practice", "ma-b", 4), blk("entry", "cj-b", 2),
  ]);
  assert.equal(plan.total, 14);
});

test("D: strong topics used only as filler, last block cut", () => {
  const plan = buildDailyPlan({
    topics: T,
    statuses: m({ "ma-a": "strong", "ma-b": "strong", "cj-a": "strong", "cj-b": "strong" }),
    answerCounts: new Map(), available: new Set(["ma-a", "cj-a"]), dueCount: 0, minutes: 10,
  });
  assert.deepEqual(plan.blocks, [blk("practice", "ma-a", 4), blk("practice", "cj-a", 2)]);
  assert.equal(plan.total, 6);
});

test("E: nothing available gives empty plan", () => {
  const plan = buildDailyPlan({
    topics: T, statuses: untestedAll(), answerCounts: new Map(), available: new Set(), dueCount: 0, minutes: 20,
  });
  assert.deepEqual(plan, { blocks: [], total: 0 });
});

test("F: nothing available, reviews fill the budget", () => {
  const plan = buildDailyPlan({
    topics: T, statuses: untestedAll(), answerCounts: new Map(), available: new Set(), dueCount: 20, minutes: 20,
  });
  assert.deepEqual(plan.blocks, [{ kind: "review", count: 12 }]);
  assert.equal(plan.total, 12);
});

test("unknown minutes fall back to budget 12; inputs not mutated", () => {
  const statuses = untestedAll();
  const available = new Set(ALL);
  const plan = buildDailyPlan({ topics: T, statuses, answerCounts: new Map(), available, dueCount: 0, minutes: 99 });
  assert.equal(plan.total, 12);
  assert.equal(statuses.size, 5);
  assert.equal(available.size, 5);
});

test("nextEntryTopics", () => {
  const out = nextEntryTopics({
    topics: T,
    statuses: m({ "ma-a": "untested", "ma-b": "strong", "cj-a": "untested", "cj-b": "untested" }),
    available: new Set(["ma-a", "ma-b", "ma-c", "cj-a"]),
    answerCounts: m({ "cj-a": 2 }),
    max: 4,
  });
  assert.deepEqual(out, [{ topicId: "ma-a", count: 3 }, { topicId: "cj-a", count: 1 }]);
});

test("nextEntryTopics honours max and floors count at 1", () => {
  const out = nextEntryTopics({
    topics: T, statuses: untestedAll(), available: new Set(ALL), answerCounts: m({ "ma-a": 7 }), max: 2,
  });
  assert.deepEqual(out, [{ topicId: "ma-a", count: 1 }, { topicId: "ma-b", count: 3 }]);
});
