import { test } from "node:test";
import assert from "node:assert/strict";
import { createSession, currentItem, answerCurrent, isFinished, summarize, finishedBlocks, planItems } from "../js/lib/session.js";

const items = [
  { ref: "g:ma-a/1", block: 0 },
  { ref: "g:ma-a/2", block: 0 },
  { ref: "b:cj-b/x-001", block: 1 },
];

test("session flow", () => {
  const s0 = createSession(items, "plan");
  assert.equal(currentItem(s0).ref, "g:ma-a/1");
  const s1 = answerCurrent(s0, true);
  assert.equal(s0.index, 0);
  assert.deepEqual(s0.results, []);
  const s2 = answerCurrent(s1, false);
  assert.deepEqual(finishedBlocks(s2), [0]);
  assert.equal(isFinished(s2), false);
  const s3 = answerCurrent(s2, true);
  assert.equal(isFinished(s3), true);
  assert.equal(currentItem(s3), null);
  assert.deepEqual(finishedBlocks(s3), [0, 1]);
  assert.deepEqual(summarize(s3), {
    total: 3,
    correct: 2,
    topics: [
      { topicId: "ma-a", total: 2, correct: 1 },
      { topicId: "cj-b", total: 1, correct: 1 },
    ],
  });
  assert.equal(answerCurrent(s3, true), s3);
});

test("planItems", () => {
  const blocks = [
    { kind: "review", count: 2 },
    { kind: "practice", topicId: "ma-a", subject: "ma", count: 2 },
  ];
  const calls = [];
  const pick = (topicId, count, kind) => {
    calls.push([topicId, count, kind]);
    return ["p1", "p2"];
  };
  const ctx = { dueRefs: ["r1", "r2", "r3"], pick };
  assert.deepEqual(planItems(blocks, [], ctx), [
    { ref: "r1", block: 0 },
    { ref: "r2", block: 0 },
    { ref: "p1", block: 1 },
    { ref: "p2", block: 1 },
  ]);
  assert.deepEqual(calls, [["ma-a", 2, "practice"]]);
  assert.deepEqual(planItems(blocks, [0], ctx), [
    { ref: "p1", block: 1 },
    { ref: "p2", block: 1 },
  ]);
  const two = [
    { kind: "review", count: 1 },
    { kind: "review", count: 1 },
  ];
  assert.deepEqual(planItems(two, [0], ctx), [{ ref: "r1", block: 1 }]);
});
