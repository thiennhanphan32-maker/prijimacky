import { test } from "node:test";
import assert from "node:assert/strict";
import { validateBank, approvedIds, bankQuestion } from "../js/lib/banks.js";
import { pickRefs } from "../js/lib/resolve.js";
import { createRng } from "../js/lib/rng.js";
import { fakeGenerators, fakeBank, letterQuestion } from "./helpers/fakes.js";

test("a good bank validates", () => assert.deepEqual(validateBank(fakeBank()), []));

test("bank errors", () => {
  const dup = fakeBank();
  dup.questions.push(letterQuestion("ab-001"));
  assert.ok(validateBank(dup).length > 0);
  const noRule = fakeBank();
  noRule.questions[0].rule = "";
  assert.ok(validateBank(noRule).length > 0);
  const badId = fakeBank();
  badId.questions.push(letterQuestion("AB-1"));
  assert.ok(validateBank(badId).length > 0);
  const badStatus = fakeBank();
  badStatus.questions[0].status = "x";
  assert.ok(validateBank(badStatus).length > 0);
  const badQuestion = fakeBank();
  badQuestion.questions[0].gaps = [];
  assert.ok(validateBank(badQuestion).length > 0);
});

test("approvedIds and bankQuestion", () => {
  const bank = fakeBank();
  assert.equal(approvedIds(bank).length, 5);
  assert.equal(bankQuestion(bank, "ab-006"), null);
  assert.equal(bankQuestion(bank, "nope"), null);
  const q = bankQuestion(bank, "ab-003");
  assert.equal(q.ref, "b:cj-fake/ab-003");
  assert.equal(q.topicId, "cj-fake");
  for (const k of ["id", "status", "rule"]) assert.ok(!(k in q), k);
  assert.deepEqual(Object.keys(q).sort(), ["gaps", "kind", "prompt", "ref", "solution", "topicId"]);
});

test("pickRefs with a generator", () => {
  const run = () => pickRefs({ topicId: "ma-fake", count: 3, rng: createRng(9), generators: fakeGenerators });
  const refs = run();
  assert.equal(new Set(refs).size, 3);
  assert.ok(refs.every((r) => r.startsWith("g:ma-fake/")));
  assert.deepEqual(run(), refs);
});

test("pickRefs with a bank honours avoid, then fills up", () => {
  const bank = fakeBank();
  const pick = (avoid, count = 3) =>
    pickRefs({ topicId: "cj-fake", count, rng: createRng(4), generators: {}, bank, avoid: new Set(avoid) });
  const a = pick(["ab-001", "ab-002"]);
  assert.equal(a.length, 3);
  assert.ok(a.every((r) => !r.endsWith("ab-001") && !r.endsWith("ab-002")));
  const b = pick(["ab-001", "ab-002", "ab-003", "ab-004"]);
  assert.equal(b.length, 3);
  assert.equal(new Set(b).size, 3);
  assert.ok(b.includes("b:cj-fake/ab-005"));
  assert.equal(b.filter((r) => /ab-00[1-4]$/.test(r)).length, 2);
  const small = { topicId: "cj-fake", questions: bank.questions.slice(0, 2) };
  assert.equal(pickRefs({ topicId: "cj-fake", count: 3, rng: createRng(1), generators: {}, bank: small }).length, 2);
});

test("pickRefs with neither returns []", () => {
  assert.deepEqual(pickRefs({ topicId: "x", count: 3, rng: createRng(1), generators: {} }), []);
});

test("bank questions cannot override computed ref and topicId", () => {
  const bank = fakeBank();
  Object.assign(bank.questions[0], { topicId: "xx", ref: "b:xx/1" });
  const q = bankQuestion(bank, "ab-001");
  assert.equal(q.topicId, "cj-fake");
  assert.equal(q.ref, "b:cj-fake/ab-001");
});
