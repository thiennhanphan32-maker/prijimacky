import { test } from "node:test";
import assert from "node:assert/strict";
import { banksNeeded, buildItems, emptyMessage, emptyBlocks } from "../js/lib/start.js";
import { createRng } from "../js/lib/rng.js";
import { emptyState, recordAnswer } from "../js/lib/state.js";
import { answerCurrent, createSession, finishedBlocks } from "../js/lib/session.js";
import { fakeBank, fakeGenerators } from "./helpers/fakes.js";

const DAY = "2027-01-10";
const topics = [
  { id: "ma-fake", subject: "ma" },
  { id: "ma-paper", subject: "ma", paperOnly: true },
  { id: "ma-soon", subject: "ma" },
  { id: "cj-fake", subject: "cj" },
];
const index = { topics, byId: new Map(topics.map((t) => [t.id, t])) };
const bank = fakeBank();

const req = (extra) => ({
  state: emptyState(),
  today: DAY,
  index,
  available: new Set(["ma-fake", "ma-paper", "cj-fake"]),
  bankIds: ["cj-fake"],
  generators: fakeGenerators,
  banks: new Map([["cj-fake", bank]]),
  rng: createRng(5),
  ...extra,
});
const answered = (state, ref, topicId, n, correct = true) => {
  for (let i = 0; i < n; i++) state = recordAnswer(state, { ref, topicId, correct }, DAY);
  return state;
};
const due = (ref) => ({ ref, topicId: ref.slice(2, ref.indexOf("/")), due: DAY, streak: 0 });
const refs = (items) => items.map((i) => i.ref);

test("practice: 8 generated questions, all different", () => {
  const items = buildItems(req({ mode: "practice", topicId: "ma-fake" }));
  assert.equal(items.length, 8);
  assert.equal(new Set(refs(items)).size, 8);
});

test("practice with a bank: recently answered questions come last", () => {
  const state = answered(emptyState(), "b:cj-fake/ab-002", "cj-fake", 1);
  const items = buildItems(req({ mode: "practice", topicId: "cj-fake", state }));
  assert.equal(items.length, 5);
  assert.equal(items[4].ref, "b:cj-fake/ab-002");
});

test("a topic that is unknown, paper-only or not ready gives nothing", () => {
  for (const topicId of ["nic", "ma-paper", "ma-soon", "constructor"]) {
    for (const mode of ["practice", "entry"]) {
      assert.deepEqual(buildItems(req({ mode, topicId })), []);
      assert.deepEqual(banksNeeded(req({ mode, topicId })), []);
      assert.equal(emptyMessage({ mode, topicId }), "Tohle téma zatím procvičit nejde.");
    }
  }
});

test("entry test of one topic asks only the missing questions, and at least one", () => {
  const count = (n) => buildItems(req({ mode: "entry", topicId: "ma-fake", state: answered(emptyState(), "g:ma-fake/1", "ma-fake", n) })).length;
  assert.deepEqual([0, 1, 2, 3, 9].map(count), [3, 2, 1, 1, 1]);
});

test("entry test of everything continues with the missing questions and does not repeat them", () => {
  const state = answered(answered(emptyState(), "g:ma-fake/1", "ma-fake", 3), "b:cj-fake/ab-001", "cj-fake", 1);
  const items = buildItems(req({ mode: "entry", state }));
  assert.equal(items.length, 2);
  assert.ok(items.every((i) => i.ref.startsWith("b:cj-fake/") && i.ref !== "b:cj-fake/ab-001"));
  assert.equal(emptyMessage({ mode: "entry" }), "Vstupní test máš hotový pro všechna dostupná témata.");
});

test("review: due questions only, at most 20, skipping those that no longer exist", () => {
  const review = [due("g:gone/1"), { ...due("g:ma-fake/99"), due: "2027-01-11" }];
  for (let i = 1; i <= 25; i++) review.push(due(`g:ma-fake/${i}`));
  const items = buildItems(req({ mode: "review", state: { ...emptyState(), review } }));
  assert.equal(items.length, 20);
  assert.ok(refs(items).every((r) => r.startsWith("g:ma-fake/") && r !== "g:ma-fake/99"));
  assert.equal(emptyMessage({ mode: "review" }), "V sešitu chyb teď nic není.");
});

test("banksNeeded: only banks the session uses", () => {
  assert.deepEqual(banksNeeded(req({ mode: "practice", topicId: "cj-fake" })), ["cj-fake"]);
  assert.deepEqual(banksNeeded(req({ mode: "practice", topicId: "ma-fake" })), []);
  assert.deepEqual(banksNeeded(req({ mode: "entry" })), ["cj-fake"]);
  const state = { ...emptyState(), review: [due("b:cj-fake/ab-001"), due("b:ma-gone/ab-001"), due("g:ma-fake/1")] };
  assert.deepEqual(banksNeeded(req({ mode: "review", state })), ["cj-fake"]);
  const blocks = [{ kind: "review", count: 1 }, { kind: "practice", topicId: "ma-fake", count: 4 }];
  assert.deepEqual(banksNeeded(req({ mode: "plan", state, plan: { blocks, done: [] } })), ["cj-fake"]);
  assert.deepEqual(banksNeeded(req({ mode: "plan", state, plan: { blocks, done: [0] } })), []);
});

test("plan: skips done blocks, entry block asks what is missing, reviewed questions are not repeated", () => {
  const blocks = [
    { kind: "review", count: 1 },
    { kind: "practice", topicId: "ma-fake", count: 4 },
    { kind: "entry", topicId: "cj-fake", count: 3 },
  ];
  const state = { ...answered(emptyState(), "b:cj-fake/ab-001", "cj-fake", 1), review: [due("b:cj-fake/ab-002")] };
  const items = buildItems(req({ mode: "plan", state, plan: { blocks, done: [1] } }));
  assert.deepEqual(items.map((i) => i.block), [0, 2, 2]);
  assert.equal(items[0].ref, "b:cj-fake/ab-002");
  assert.equal(refs(items).includes("b:cj-fake/ab-001"), false);
  assert.equal(new Set(refs(items)).size, 3);
});

test("emptyBlocks: unfinished blocks that have nothing to ask", () => {
  const plan = { blocks: [{ kind: "review", count: 2 }, { kind: "practice", topicId: "ma-fake", count: 1 }, { kind: "practice", topicId: "ma-soon", count: 1 }], done: [] };
  const items = buildItems(req({ mode: "plan", plan }));
  assert.deepEqual(emptyBlocks(plan, items), [0, 2]);
  assert.deepEqual(emptyBlocks({ ...plan, done: [0, 2] }, items), []);
});

const resume = (block, state) =>
  buildItems(req({ mode: "plan", state, plan: { date: DAY, blocks: [block], done: [] } })).length;

test("plan: an interrupted practice block asks only what is left, and at least one", () => {
  const block = { kind: "practice", topicId: "ma-fake", count: 4 };
  const after = (n) => resume(block, answered(emptyState(), "g:ma-fake/1", "ma-fake", n));
  assert.deepEqual([0, 1, 3, 4, 9].map(after), [4, 3, 1, 1, 1]);
});

test("plan: answers from other days or topics do not shorten a practice block", () => {
  const block = { kind: "practice", topicId: "ma-fake", count: 4 };
  let state = answered(emptyState(), "b:cj-fake/ab-001", "cj-fake", 3);
  state = recordAnswer(state, { ref: "g:ma-fake/1", topicId: "ma-fake", correct: true }, "2027-01-09");
  assert.equal(resume(block, state), 4);
});

test("plan: a cut entry block asks only the rest of the block", () => {
  const block = { kind: "entry", topicId: "ma-fake", count: 2 };
  const after = (n) => resume(block, answered(emptyState(), "g:ma-fake/1", "ma-fake", n));
  assert.deepEqual([0, 1, 2].map(after), [2, 1, 1]);
  // one answer from yesterday: two are missing, and the whole block is still to do
  const yesterday = recordAnswer(emptyState(), { ref: "g:ma-fake/1", topicId: "ma-fake", correct: true }, "2027-01-09");
  assert.equal(resume(block, yesterday), 2);
});

test("plan: a resumed block is finished only when all its remaining questions are answered", () => {
  const block = { kind: "practice", topicId: "ma-fake", count: 4 };
  const plan = { date: DAY, blocks: [block], done: [] };
  const items = buildItems(req({ mode: "plan", plan, state: answered(emptyState(), "g:ma-fake/1", "ma-fake", 2) }));
  assert.deepEqual(emptyBlocks(plan, items), []);
  let s = answerCurrent(createSession(items, "plan"), true);
  assert.deepEqual(finishedBlocks(s), []);
  s = answerCurrent(s, true);
  assert.deepEqual(finishedBlocks(s), [0]);
});

test("plan: answers from the notebook do not shorten a block", () => {
  const reviewed = (state, n) => {
    for (let i = 0; i < n; i++) state = recordAnswer(state, { ref: "g:ma-fake/1", topicId: "ma-fake", correct: true, review: true }, DAY);
    return state;
  };
  const practice = { kind: "practice", topicId: "ma-fake", count: 4 };
  assert.equal(resume(practice, reviewed(emptyState(), 3)), 4);
  assert.equal(resume(practice, reviewed(answered(emptyState(), "g:ma-fake/1", "ma-fake", 1), 3)), 3);
  const entry = { kind: "entry", topicId: "ma-fake", count: 3 };
  assert.equal(resume(entry, reviewed(emptyState(), 2)), 3);
  assert.equal(resume(entry, reviewed(answered(emptyState(), "g:ma-fake/1", "ma-fake", 1), 2)), 2);
  // answered yesterday, whichever way: the topic needs one less
  const yesterday = recordAnswer(emptyState(), { ref: "g:ma-fake/1", topicId: "ma-fake", correct: true, review: true }, "2027-01-09");
  assert.equal(resume({ ...entry, count: 2 }, yesterday), 2);
});
