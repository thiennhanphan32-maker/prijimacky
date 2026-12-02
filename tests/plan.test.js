import { test } from "node:test";
import assert from "node:assert/strict";
import { buildDailyPlan, nextEntryTopics } from "../js/lib/plan.js";
import { TOPICS, longestGap, simulate } from "./helpers/simulate.js";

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
  assert.deepEqual(plan.blocks, [{ kind: "review", count: 4 }, blk("practice", "ma-b", 2)]);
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

const planOf = (extra) =>
  buildDailyPlan({ topics: T, answerCounts: new Map(), available: new Set(ALL), dueCount: 0, minutes: 20, ...extra });
const topicsOf = ({ blocks }) => blocks.filter((b) => b.topicId).map((b) => b.topicId);
const allAre = (status) => m({ "ma-a": status, "ma-b": status, "cj-a": status, "cj-b": status });

test("equally weak topics: the one answered least recently first, never answered before all", () => {
  for (const status of ["weak", "partial", "strong"]) {
    const statuses = allAre(status);
    const lastAnswered = m({ "ma-a": 9, "ma-b": 4, "cj-a": 8, "cj-b": 2 });
    assert.deepEqual(topicsOf(planOf({ statuses, lastAnswered, minutes: 40 })), ["cj-b", "ma-b", "cj-a", "ma-a"], status);
  }
  const lastAnswered = m({ "ma-a": 0, "cj-a": 1, "cj-b": 2 });
  assert.equal(topicsOf(planOf({ statuses: allAre("partial"), lastAnswered }))[0], "ma-b");
  // a weaker topic still goes first
  const statuses = m({ "ma-a": "partial", "ma-b": "weak", "cj-a": "partial", "cj-b": "strong" });
  assert.equal(topicsOf(planOf({ statuses, lastAnswered: m({ "ma-a": 0, "ma-b": 9, "cj-a": 1 }) }))[0], "ma-b");
});

test("the strong topics continue the alternation of the weaker ones", () => {
  const statuses = m({ "ma-a": "weak", "ma-b": "strong", "cj-a": "strong", "cj-b": "strong" });
  assert.deepEqual(topicsOf(planOf({ statuses, minutes: 40 })), ["ma-a", "cj-a", "ma-b", "cj-b"]);
  const two = m({ "ma-a": "weak", "ma-b": "strong", "cj-a": "weak", "cj-b": "strong" });
  assert.deepEqual(topicsOf(planOf({ statuses: two, minutes: 40 })), ["ma-a", "cj-a", "ma-b", "cj-b"]);
});

test("a topic that waited too long goes first, even a strong one", () => {
  const statuses = m({ "ma-a": "weak", "ma-b": "weak", "cj-a": "weak", "cj-b": "strong" });
  // four topics in the plan: overdue after 8 days
  const first = (days) => topicsOf(planOf({ statuses, idleDays: m({ "cj-b": days }) }))[0];
  assert.equal(first(7), "ma-a");
  assert.equal(first(8), "cj-b");
});

test("review takes half of the plan, and three quarters when more is due than the whole plan", () => {
  const review = (dueCount, minutes) => planOf({ statuses: allAre("weak"), dueCount, minutes }).blocks[0].count;
  assert.deepEqual([4, 6, 7, 12, 13, 50].map((n) => review(n, 20)), [4, 6, 6, 6, 9, 9]);
  assert.deepEqual([6, 7].map((n) => review(n, 10)), [3, 4]);
  assert.deepEqual([24, 25].map((n) => review(n, 40)), [12, 18]);
  assert.equal(planOf({ statuses: allAre("weak"), dueCount: 50 }).total, 12);
});

// 131 days from 2 December 2026 to the exam. Two weeks and a bit is the most a topic may be away.
test("every topic keeps coming back, whatever the student knows", () => {
  const days = 131;
  for (const minutes of [10, 20, 40]) {
    for (const accuracy of [0.5, 0.7, 0.95]) {
      for (const seed of [1, 2, 3]) {
        const { asked, planned } = simulate({ days, accuracy, minutes, seed });
        for (const id of TOPICS) {
          assert.ok(asked.get(id).length >= planned.get(id).length);
          const gap = longestGap(planned.get(id), days);
          assert.ok(gap <= 18, `${id}: ${gap} days without a new question (${minutes} min, ${accuracy}, seed ${seed})`);
        }
      }
    }
  }
});

test("one topic known well and one not at all keep coming back too", () => {
  for (const good of TOPICS) {
    const { planned } = simulate({ days: 131, accuracy: (id) => (id === good ? 1 : 0.1), seed: 7 });
    for (const id of TOPICS) assert.ok(longestGap(planned.get(id), 131) <= 18, `${id}, good ${good}: ${longestGap(planned.get(id), 131)}`);
  }
});
