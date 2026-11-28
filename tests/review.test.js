import { test } from "node:test";
import assert from "node:assert/strict";
import { afterAnswer, dueItems } from "../js/lib/review.js";

const A = { ref: "g:t/1", topicId: "t" };
const item = (due, streak, ref = A.ref) => ({ ref, topicId: "t", due, streak });

test("wrong answer on empty queue adds item due tomorrow", () => {
  assert.deepEqual(afterAnswer([], { ...A, correct: false }, "2026-12-01"), [item("2026-12-02", 0)]);
});

test("correct answer not in queue changes nothing", () => {
  assert.deepEqual(afterAnswer([], { ...A, correct: true }, "2026-12-01"), []);
});

test("correct answers advance 1 -> 3 -> 7 days, then leave", () => {
  assert.deepEqual(afterAnswer([item("2026-12-02", 0)], { ...A, correct: true }, "2026-12-02"), [item("2026-12-05", 1)]);
  assert.deepEqual(afterAnswer([item("2026-12-05", 1)], { ...A, correct: true }, "2026-12-05"), [item("2026-12-12", 2)]);
  assert.deepEqual(afterAnswer([item("2026-12-12", 2)], { ...A, correct: true }, "2026-12-12"), []);
});

test("wrong answer resets streak and due to tomorrow", () => {
  assert.deepEqual(afterAnswer([item("2026-12-12", 2)], { ...A, correct: false }, "2026-12-12"), [item("2026-12-13", 0)]);
});

test("other items untouched, input not mutated", () => {
  const other = item("2026-12-09", 1, "g:t/2");
  const queue = Object.freeze([Object.freeze(item("2026-12-02", 0)), Object.freeze(other)]);
  const out = afterAnswer(queue, { ...A, correct: true }, "2026-12-02");
  assert.deepEqual(out, [item("2026-12-05", 1), other]);
  assert.equal(queue.length, 2);
  assert.equal(queue[0].due, "2026-12-02");
  const out2 = afterAnswer(queue, { ref: "g:t/3", topicId: "t", correct: false }, "2026-12-02");
  assert.equal(out2.length, 3);
  assert.equal(queue.length, 2);
});

test("dueItems filters and sorts by due then ref", () => {
  const q = [item("2026-12-03", 0, "a"), item("2026-12-02", 0, "z"), item("2026-12-01", 0, "m"), item("2026-12-02", 0, "b")];
  const frozen = Object.freeze(q.slice());
  assert.deepEqual(dueItems(frozen, "2026-12-02").map((i) => i.ref), ["m", "b", "z"]);
  assert.equal(frozen.length, 4);
});
