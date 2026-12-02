import { test } from "node:test";
import assert from "node:assert/strict";
import { attempt, recordAttempt } from "../js/lib/attempt.js";
import { createSession, currentItem } from "../js/lib/session.js";
import { emptyState } from "../js/lib/state.js";

const DAY = "2027-01-10";
const question = { ref: "g:ma-fake/1", topicId: "ma-fake", kind: "number", answer: { value: { n: 2, d: 1 }, form: "any" } };
const session = (blocks = [0, 0]) => createSession(blocks.map((block, i) => ({ ref: `g:ma-fake/${i + 1}`, block })), "plan");
const plan = { date: DAY, blocks: [{ kind: "practice", topicId: "ma-fake", subject: "ma", count: 1 }], done: [] };

test("unreadable input moves nothing on: not the session, not the progress, not the notebook", () => {
  const s = session();
  for (const response of ["abc", "5,", "1 1/2", "3/0"]) {
    const tried = attempt(s, question, response);
    assert.equal(tried.result.unreadable, true);
    assert.equal(tried.session, s);
    const state = emptyState();
    assert.equal(recordAttempt(state, { ...tried, question, plan: null, today: DAY }), state);
  }
  assert.equal(currentItem(s).ref, "g:ma-fake/1");
});

test("a wrong answer goes to the notebook, a right one only to the answers", () => {
  const record = (response) => {
    const tried = attempt(session(), question, response);
    assert.equal(tried.session.index, 1);
    return recordAttempt(emptyState(), { ...tried, question, plan: null, today: DAY });
  };
  const wrong = record("3");
  assert.equal(wrong.answers[0].correct, false);
  assert.equal(wrong.review.length, 1);
  const right = record("2");
  assert.equal(right.answers[0].correct, true);
  assert.equal(right.review.length, 0);
});

test("the last answer of a plan block finishes it, in that plan only", () => {
  const tried = attempt(session([0]), question, "2");
  const done = (today) => recordAttempt({ ...emptyState(), today }, { ...tried, question, plan, today: DAY }).today?.done;
  assert.deepEqual(done(plan), [0]);
  assert.deepEqual(done({ ...plan, date: "2027-01-11" }), []);
  // another copy of the app restored a backup with another plan for today
  assert.deepEqual(done({ ...plan, blocks: [{ kind: "review", count: 2 }] }), []);
  assert.equal(done(null), undefined);
});

test("answers of the notebook and of the plan's review block are marked, others are not", () => {
  const blocks = [{ kind: "review", count: 1 }, plan.blocks[0]];
  const record = (mode, block) => {
    const tried = attempt(createSession([{ ref: question.ref, block }], mode), question, "2");
    return recordAttempt(emptyState(), { ...tried, question, plan: mode === "plan" ? { ...plan, blocks } : null, today: DAY }).answers[0];
  };
  const answer = { ref: question.ref, topicId: "ma-fake", correct: true, day: DAY };
  assert.deepEqual(record("review"), { ...answer, review: true });
  assert.deepEqual(record("plan", 0), { ...answer, review: true });
  for (const other of [record("plan", 1), record("practice"), record("entry")]) assert.deepEqual(other, answer);
});
