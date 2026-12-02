import { test } from "node:test";
import assert from "node:assert/strict";
import {
  STATE_VERSION, emptyState, migrate, recordAnswer, answersByTopic, statusesFrom, recentRefs,
  ensureTodayPlan, markBlockDone, setSettings, addMock, removeMock, startTimer, stopTimer,
  addReport, clearReports, planMinutes, lastAnswered, idleDays,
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
  assert.deepEqual(s1.today, { date: "2026-12-01", blocks: [{ kind: "review", count: 3 }], done: [], minutes: 20 });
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
  assert.deepEqual(removeMock(s1, m).mocks, []);
  // found by what it says, also in a state that was read again; one of two same results stays
  const two = deepFreeze(structuredClone(addMock(addMock(s1, { ...m, points: 12 }), m)));
  assert.deepEqual(removeMock(two, m).mocks.map((x) => x.points), [12, m.points]);
  assert.equal(removeMock(two, { ...m, points: 49 }), two);
  assert.equal(stopTimer(startTimer(s1, "t1", new Date(0)), "1970-01-01T00:00:00.000Z").timer, null);
  const other = startTimer(s1, "t1", new Date(5));
  assert.equal(stopTimer(other, "1970-01-01T00:00:00.000Z"), other);
});

test("timer start/stop", () => {
  const s0 = deepFreeze(emptyState());
  const s1 = startTimer(s0, "t1", new Date("2026-11-28T10:00:00Z"));
  assert.deepEqual(s1.timer, { testId: "t1", startedAt: "2026-11-28T10:00:00.000Z" });
  assert.equal(stopTimer(deepFreeze(s1), s1.timer.startedAt).timer, null);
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

test("migrate (I1) malformed today becomes null and later calls work", () => {
  const ok = { date: "2026-12-01", blocks: [{ kind: "review", count: 1 }], done: [0] };
  assert.deepEqual(migrate({ ...emptyState(), today: ok }).today, ok);
  const bad = [
    { date: "2026-12-01" },
    { date: "2026-12-01", blocks: "x", done: [] },
    { date: "2026-12-01", blocks: [null], done: [] },
    { date: "2026-12-01", blocks: [], done: "x" },
    { date: "2026-12-01", blocks: [], done: [0.5] },
    { date: "2026-12-01", blocks: [], done: ["a"] },
    { date: "1.12.2026", blocks: [], done: [] },
    { date: 5, blocks: [], done: [] },
    "x", [],
  ];
  for (const t of bad) {
    const s = migrate({ ...emptyState(), today: t });
    assert.equal(s.today, null);
    assert.equal(markBlockDone(s, "2026-12-01", 0).today, null);
    assert.equal(ensureTodayPlan(s, "2026-12-01", () => ({ blocks: [] })).today.date, "2026-12-01");
  }
});

test("migrate (I2) drops damaged answers; helpers do not throw", () => {
  const good = { ref: "g:ma-a/1", topicId: "ma-a", correct: true, day: "2026-12-01" };
  const raw = {
    ...emptyState(),
    answers: [null, { ref: "x" }, "s", { ...good, correct: "yes" }, { ...good, day: "x" }, { ...good, ref: "" }, good],
  };
  const s = migrate(raw);
  assert.deepEqual(s.answers, [good]);
  assert.deepEqual([...answersByTopic(s)], [["ma-a", [true]]]);
  assert.deepEqual(recentRefs(s, "ma-a", 3), ["g:ma-a/1"]);
});

test("migrate (R6a) timer", () => {
  const t = { testId: "t1", startedAt: "2026-11-28T10:00:00.000Z" };
  assert.deepEqual(migrate({ ...emptyState(), timer: t }).timer, t);
  for (const bad of [{ testId: "t1" }, { testId: "", startedAt: t.startedAt }, { testId: "t1", startedAt: "nonsense" }, { testId: 1, startedAt: t.startedAt }, "x", []]) {
    assert.equal(migrate({ ...emptyState(), timer: bad }).timer, null);
  }
});

test("migrate (R6b) mocks", () => {
  const good = { testId: "t1", subject: "ma", points: 33, day: "2026-12-01" };
  const bad = [null, { ...good, subject: "xx" }, { ...good, points: 51 }, { ...good, points: 1.5 }, { ...good, points: "3" }, { ...good, day: "x" }, { ...good, testId: 4 }];
  assert.deepEqual(migrate({ ...emptyState(), mocks: [...bad, good] }).mocks, [good]);
});

test("migrate (R6c) reports", () => {
  const full = { ref: "g:ma-a/1", topicId: "ma-a", prompt: "p", given: "1", expected: "2", note: "n", day: "2026-12-01" };
  const partial = { ref: "g:ma-a/2", topicId: "ma-a" };
  const raw = { ...emptyState(), reports: [null, { ref: "", topicId: "a" }, { ref: "a" }, full, partial] };
  assert.deepEqual(migrate(raw).reports, [
    full,
    { ref: "g:ma-a/2", topicId: "ma-a", prompt: "", given: "", expected: "", note: "", day: "" },
  ]);
});

test("planMinutes: the plan keeps the minutes it was made for", () => {
  let s = ensureTodayPlan(setSettings(emptyState(), { minutes: 10 }), "2026-12-01", () => ({ blocks: [] }));
  s = setSettings(s, { minutes: 40 });
  assert.equal(planMinutes(s), 10);
  assert.equal(planMinutes(markBlockDone(s, "2026-12-01", 0)), 10);
  s = ensureTodayPlan(s, "2026-12-02", () => ({ blocks: [] }));
  assert.equal(planMinutes(s), 40);
});

test("planMinutes: without a plan, or with a plan from before, the setting", () => {
  const s = setSettings(emptyState(), { minutes: 40 });
  assert.equal(planMinutes(s), 40);
  assert.equal(planMinutes({ ...s, today: { date: "2026-12-01", blocks: [], done: [] } }), 40);
});

test("migrate keeps valid plan minutes and drops others, not the plan", () => {
  const today = { date: "2026-12-01", blocks: [], done: [] };
  assert.deepEqual(migrate({ ...emptyState(), today: { ...today, minutes: 10 } }).today, { ...today, minutes: 10 });
  for (const minutes of [15, "20", null, undefined, {}]) {
    assert.deepEqual(migrate({ ...emptyState(), today: { ...today, minutes } }).today, today);
  }
});

test("lastAnswered and idleDays: the last answer of each topic, a new topic waits since the first answer of all", () => {
  const at = (state, topicId, day) => recordAnswer(state, { ref: `g:${topicId}/1`, topicId, correct: true }, day);
  const state = at(at(at(emptyState(), "ma-a", "2027-01-01"), "cj-a", "2027-01-03"), "ma-a", "2027-01-05");
  assert.deepEqual([...lastAnswered(state)], [["ma-a", 2], ["cj-a", 1]]);
  const topics = [{ id: "ma-a" }, { id: "cj-a" }, { id: "cj-b" }];
  assert.deepEqual([...idleDays(state, topics, "2027-01-11")], [["ma-a", 6], ["cj-a", 8], ["cj-b", 10]]);
  // a repeated mistake is nothing new from the topic
  const repeated = recordAnswer(state, { ref: "g:cj-a/1", topicId: "cj-a", correct: true, review: true }, "2027-01-09");
  assert.equal(idleDays(repeated, topics, "2027-01-11").get("cj-a"), 8);
  assert.equal(idleDays(emptyState(), topics, "2027-01-11").size, 0);
});

test("the mark of a notebook answer is optional, saved and cleaned", () => {
  const answer = { ref: "g:ma-a/1", topicId: "ma-a", correct: true, day: "2027-01-01" };
  const state = recordAnswer(emptyState(), { ...answer, review: true }, answer.day);
  assert.deepEqual(state.answers, [{ ...answer, review: true }]);
  assert.deepEqual(recordAnswer(emptyState(), { ...answer, review: false }, answer.day).answers, [answer]);
  assert.deepEqual(migrate(JSON.parse(JSON.stringify(state))), state);
  const raw = { ...emptyState(), answers: [answer, ...["yes", 1, null, false, {}].map((review) => ({ ...answer, review }))] };
  assert.deepEqual(migrate(raw).answers, Array(6).fill(answer));
});
