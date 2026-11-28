import { test } from "node:test";
import assert from "node:assert/strict";
import {
  STATE_VERSION, emptyState, migrate, recordAnswer, answersByTopic, statusesFrom, recentRefs,
  ensureTodayPlan, markBlockDone, setSettings, addMock, removeMock, startTimer, stopTimer,
  addReport, clearReports,
} from "../js/lib/state.js";

const deepFreeze = (o) => {
  if (o && typeof o === "object" && !Object.isFrozen(o)) {
    Object.freeze(o);
    Object.values(o).forEach(deepFreeze);
  }
  return o;
};
const withAnswers = (list) => {
  let s = emptyState();
  for (const [topicId, correct, n] of list) s = recordAnswer(s, { ref: `g:${topicId}/${n}`, topicId, correct }, "2026-12-01");
  return s;
};

test("emptyState defaults", () => {
  const s = emptyState();
  assert.equal(STATE_VERSION, 1);
  assert.equal(s.version, 1);
  assert.equal(s.settings.minutes, 20);
  assert.equal(s.today, null);
  assert.equal(s.timer, null);
  assert.deepEqual(s.answers, []);
  assert.deepEqual(s.review, []);
  assert.deepEqual(s.mocks, []);
  assert.deepEqual(s.reports, []);
});

test("recordAnswer: wrong answer adds answer and review due tomorrow, input untouched", () => {
  const s0 = deepFreeze(emptyState());
  const s = recordAnswer(s0, { ref: "g:ma-a/1", topicId: "ma-a", correct: false }, "2026-12-01");
  assert.deepEqual(s.answers, [{ ref: "g:ma-a/1", topicId: "ma-a", correct: false, day: "2026-12-01" }]);
  assert.deepEqual(s.review, [{ ref: "g:ma-a/1", topicId: "ma-a", due: "2026-12-02", streak: 0 }]);
  assert.equal(s0.answers.length, 0);
});

test("answersByTopic is chronological", () => {
  const s = deepFreeze(withAnswers([["ma-a", true, 1], ["cj-a", false, 2], ["ma-a", false, 3]]));
  assert.deepEqual([...answersByTopic(s)], [["ma-a", [true, false]], ["cj-a", [false]]]);
});

test("statusesFrom: untested without answers, real status otherwise", () => {
  const s = withAnswers([["ma-a", true, 1], ["ma-a", true, 2], ["ma-a", true, 3]]);
  const m = statusesFrom(s, [{ id: "ma-a" }, { id: "cj-a" }]);
  assert.equal(m.get("cj-a"), "untested");
  assert.equal(m.get("ma-a"), "strong");
});

test("recentRefs newest first, limited to n, per topic", () => {
  const s = deepFreeze(withAnswers([["ma-a", true, 1], ["cj-a", true, 9], ["ma-a", false, 2], ["ma-a", true, 3]]));
  assert.deepEqual(recentRefs(s, "ma-a", 2), ["g:ma-a/3", "g:ma-a/2"]);
  assert.deepEqual(recentRefs(s, "none", 5), []);
});

test("ensureTodayPlan keeps same date without calling makePlan; replaces other dates", () => {
  let calls = 0;
  const make = () => { calls++; return { blocks: [{ kind: "review", count: 3 }] }; };
  const s1 = ensureTodayPlan(deepFreeze(emptyState()), "2026-12-01", make);
  assert.deepEqual(s1.today, { date: "2026-12-01", blocks: [{ kind: "review", count: 3 }], done: [] });
  assert.equal(calls, 1);
  const s2 = ensureTodayPlan(deepFreeze(s1), "2026-12-01", make);
  assert.equal(calls, 1);
  assert.equal(s2.today, s1.today);
  const s3 = ensureTodayPlan(s2, "2026-12-02", make);
  assert.equal(calls, 2);
  assert.equal(s3.today.date, "2026-12-02");
});

test("markBlockDone is idempotent and ignores another date", () => {
  const base = ensureTodayPlan(emptyState(), "2026-12-01", () => ({ blocks: [{ kind: "review", count: 1 }, { kind: "review", count: 2 }] }));
  deepFreeze(base);
  const s = markBlockDone(markBlockDone(base, "2026-12-01", 1), "2026-12-01", 1);
  assert.deepEqual(s.today.done, [1]);
  assert.deepEqual(markBlockDone(base, "2026-12-05", 0).today.done, []);
  assert.equal(markBlockDone(emptyState(), "2026-12-01", 0).today, null);
});

test("setSettings validates", () => {
  const s0 = deepFreeze(emptyState());
  assert.equal(setSettings(s0, { minutes: 15 }).settings.minutes, 20);
  assert.equal(setSettings(s0, { minutes: 40 }).settings.minutes, 40);
  assert.equal(setSettings(s0, { minutes: 10 }).settings.minutes, 10);
  assert.equal(setSettings(s0, { targetSchool: "x".repeat(70) }).settings.targetSchool.length, 60);
  assert.equal(setSettings(s0, { targetSchool: "  Gymnázium  " }).settings.targetSchool, "Gymnázium");
  assert.equal(setSettings(s0, { targetPoints: 101 }).settings.targetPoints, null);
  assert.equal(setSettings(s0, { targetPoints: 80 }).settings.targetPoints, 80);
  assert.equal(setSettings(s0, { targetPoints: 0 }).settings.targetPoints, 0);
  assert.equal(setSettings(s0, { targetPoints: 7.5 }).settings.targetPoints, null);
  const s1 = setSettings(s0, { targetPoints: 70 });
  assert.equal(setSettings(s1, { targetPoints: null }).settings.targetPoints, null);
  assert.equal(setSettings(s1, { targetPoints: "abc" }).settings.targetPoints, 70);
});

test("addMock / removeMock", () => {
  const s0 = deepFreeze(emptyState());
  const m = { testId: "t1", subject: "ma", points: 33, day: "2026-12-01" };
  const s1 = addMock(s0, m);
  assert.deepEqual(s1.mocks, [m]);
  assert.throws(() => addMock(s0, { ...m, points: 51 }), RangeError);
  assert.throws(() => addMock(s0, { ...m, points: -1 }), RangeError);
  assert.throws(() => addMock(s0, { ...m, points: 2.5 }), RangeError);
  assert.equal(addMock(s0, { ...m, points: 50 }).mocks.length, 1);
  assert.equal(addMock(s0, { ...m, points: 0 }).mocks.length, 1);
  deepFreeze(s1);
  assert.deepEqual(removeMock(s1, 0).mocks, []);
});

test("timer start/stop", () => {
  const s0 = deepFreeze(emptyState());
  const s1 = startTimer(s0, "t1", new Date("2026-11-28T10:00:00Z"));
  assert.deepEqual(s1.timer, { testId: "t1", startedAt: "2026-11-28T10:00:00.000Z" });
  assert.equal(stopTimer(deepFreeze(s1)).timer, null);
});

test("reports add / clear", () => {
  const r = { ref: "g:ma-a/1", topicId: "ma-a", prompt: "p", given: "1", expected: "2", note: "", day: "2026-12-01" };
  const s1 = addReport(deepFreeze(emptyState()), r);
  assert.deepEqual(s1.reports, [r]);
  assert.deepEqual(clearReports(deepFreeze(s1)).reports, []);
});

test("migrate", () => {
  assert.deepEqual(migrate(emptyState()), emptyState());
  const noReports = emptyState();
  delete noReports.reports;
  assert.deepEqual(migrate(noReports).reports, []);
  assert.equal(migrate({ answers: "x" }), null);
  assert.equal(migrate({ ...emptyState(), version: 2 }), null);
  assert.equal(migrate({ ...emptyState(), review: {} }), null);
  assert.equal(migrate(null), null);
  assert.equal(migrate("x"), null);
  assert.equal(migrate([]), null);
  assert.deepEqual(migrate({ version: 1, answers: [], review: [] }), emptyState());
});

test("migrate (R5) drops corrupt review items, keeps valid ones", () => {
  const good = { ref: "g:ma-a/1", topicId: "ma-a", due: "2026-12-02", streak: 1 };
  const bad = [
    { ...good, streak: "x" }, { ...good, streak: 3 }, { ...good, streak: 1.5 }, { ...good, streak: null },
    { ...good, due: "tomorrow" }, { ...good, due: 5 }, { ...good, ref: "" }, { ...good, topicId: 7 }, null, "x",
  ];
  const raw = { ...emptyState(), review: [bad[0], good, ...bad.slice(1)] };
  assert.deepEqual(migrate(raw).review, [good]);
});
