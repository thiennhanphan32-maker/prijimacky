import { test } from "node:test";
import assert from "node:assert/strict";
import { createStore, loadState, saveState } from "../js/store.js";
import { addMock, emptyState, ensureTodayPlan, markBlockDone, recordAnswer, setSettings } from "../js/lib/state.js";
import { STORAGE_KEY } from "../js/config.js";

const fakeStorage = (data = {}) => ({
  data,
  getItem(k) { return k in this.data ? this.data[k] : null; },
  setItem(k, v) { this.data[k] = String(v); },
  removeItem(k) { delete this.data[k]; },
});

test("nothing saved gives empty state, not recovered", () => {
  assert.deepEqual(loadState(fakeStorage()), { state: emptyState(), recovered: false });
});

test("valid state round-trips", () => {
  const st = fakeStorage();
  const s = recordAnswer(emptyState(), { ref: "g:ma-a/1", topicId: "ma-a", correct: false }, "2026-12-01");
  assert.equal(saveState(s, st), true);
  assert.equal(st.data[STORAGE_KEY], JSON.stringify(s));
  assert.deepEqual(loadState(st), { state: s, recovered: false });
});

test("broken JSON is kept under a corrupt key and state is reset", () => {
  const st = fakeStorage({ [STORAGE_KEY]: "{bad json" });
  const r = loadState(st);
  assert.equal(r.recovered, true);
  assert.deepEqual(r.state, emptyState());
  const keys = Object.keys(st.data).filter((k) => k.startsWith("prijimacky:corrupt:"));
  assert.equal(keys.length, 1);
  assert.equal(st.data[keys[0]], "{bad json");
});

test("version 99 is recovered", () => {
  const raw = JSON.stringify({ ...emptyState(), version: 99 });
  const st = fakeStorage({ [STORAGE_KEY]: raw });
  const r = loadState(st);
  assert.equal(r.recovered, true);
  assert.deepEqual(r.state, emptyState());
  assert.ok(Object.keys(st.data).some((k) => k.startsWith("prijimacky:corrupt:") && st.data[k] === raw));
});

test("loading a broken value twice leaves exactly one corrupt copy (R6d)", () => {
  const st = fakeStorage({ [STORAGE_KEY]: "{bad json" });
  loadState(st);
  assert.deepEqual(JSON.parse(st.data[STORAGE_KEY]), emptyState());
  const r = loadState(st);
  assert.equal(r.recovered, false);
  assert.equal(Object.keys(st.data).filter((k) => k.startsWith("prijimacky:corrupt:")).length, 1);
});

test("saveState returns false when setItem throws", () => {
  const st = fakeStorage();
  st.setItem = () => { throw new DOMException("full", "QuotaExceededError"); };
  assert.equal(saveState(emptyState(), st), false);
});

test("loadState survives the corrupt-copy write failing", () => {
  const st = fakeStorage({ [STORAGE_KEY]: "nope" });
  st.setItem = () => { throw new Error("full"); };
  const r = loadState(st);
  assert.equal(r.recovered, true);
  assert.deepEqual(r.state, emptyState());
});

// A browser that blocks storage throws as soon as `localStorage` is read.
function withBlockedStorage(run) {
  const real = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    get() { throw new DOMException("blocked", "SecurityError"); },
  });
  try {
    run();
  } finally {
    if (real) Object.defineProperty(globalThis, "localStorage", real);
    else delete globalThis.localStorage;
  }
}

test("loadState starts clean when the browser blocks storage", () => {
  withBlockedStorage(() => assert.deepEqual(loadState(), { state: emptyState(), recovered: false }));
});

test("saveState returns false when the browser blocks storage", () => {
  withBlockedStorage(() => assert.equal(saveState(emptyState()), false));
});

const A = { ...emptyState(), mocks: [1] };
const B = { ...emptyState(), mocks: [2] };

const to = (next) => () => next;

// A storage that can be full. Broken text is never worth failing for.
function failing() {
  const st = fakeStorage();
  const write = st.setItem;
  st.full = false;
  st.setItem = function (k, v) {
    if (this.full) throw new DOMException("full", "QuotaExceededError");
    write.call(this, k, v);
  };
  return st;
}

test("createStore.set: keeps the new state even when saving fails, and says so", () => {
  const st = failing();
  const store = createStore(emptyState(), st);
  assert.equal(store.set(to(A)), true);
  st.full = true;
  assert.equal(store.set(to(B)), false);
  assert.equal(store.get(), B);
});

test("createStore.set: a change that changes nothing writes nothing", () => {
  const st = failing();
  const store = createStore(A, st);
  st.full = true;
  assert.equal(store.set((s) => s), true);
});

test("createStore.replace: saved first, then swapped, at once", () => {
  const st = fakeStorage();
  const store = createStore(A, st);
  const seen = [];
  st.setItem = (k, v) => seen.push([v, store.get()]);
  assert.equal(store.replace(B), true);
  assert.deepEqual(seen, [[JSON.stringify(B), A]]);
  assert.equal(store.get(), B);
});

test("createStore.replace: a failed save changes nothing", () => {
  const st = failing();
  st.full = true;
  const store = createStore(A, st);
  assert.equal(store.replace(B), false);
  assert.equal(store.get(), A);
  assert.equal(store.replacements(), 0);
});

test("createStore.replace: newer progress saved after it is never overwritten", async () => {
  const storage = fakeStorage();
  const store = createStore(A, storage);
  store.replace(B);
  const C = { ...B, mocks: [3] };
  store.set(to(C));
  await Promise.resolve();
  assert.equal(store.get(), C);
  assert.equal(storage.data[STORAGE_KEY], JSON.stringify(C));
});

test("createStore.replacements counts whole replacements, here or in another copy", () => {
  const st = fakeStorage();
  const store = createStore(emptyState(), st);
  store.set(answer("ma-a"));
  assert.equal(store.replacements(), 0);
  store.replace(emptyState());
  assert.equal(store.replacements(), 1);
  createStore(loadState(st).state, st).set(answer("cj-a"));
  assert.equal(store.replacements(), 1);
  store.sync();
  assert.equal(store.replacements(), 2);
});

// Two open copies of the app: a tab and the installed app.
const DAY = "2026-12-01";
const answer = (topicId, correct = true) => (s) => recordAnswer(s, { ref: `g:${topicId}/1`, topicId, correct }, DAY);
const topicsOf = (state) => state.answers.map((a) => a.topicId);
function twoCopies(st = fakeStorage()) {
  const open = () => createStore(loadState(st).state, st);
  return { st, one: open(), two: open() };
}
const saved = (st) => JSON.parse(st.data[STORAGE_KEY]);

test("two copies: answers given in turns are all kept", () => {
  const { st, one, two } = twoCopies();
  one.set(answer("a"));
  two.set(answer("b"));
  two.set(answer("c", false));
  one.set(answer("d"));
  two.set(answer("e"));
  assert.deepEqual(topicsOf(saved(st)), ["a", "b", "c", "d", "e"]);
  assert.equal(saved(st).review.length, 1);
  assert.equal(one.sync(), true);
  assert.deepEqual(one.get(), two.get());
  assert.equal(one.sync(), false);
});

test("two copies: settings, mock results and the plan do not undo each other", () => {
  const { st, one, two } = twoCopies();
  const plan = () => ({ blocks: [{ kind: "review", count: 2 }, { kind: "review", count: 1 }] });
  one.set((s) => ensureTodayPlan(s, DAY, plan));
  two.set((s) => ensureTodayPlan(s, DAY, () => ({ blocks: [] })));
  one.set((s) => setSettings(s, { minutes: 40 }));
  two.set((s) => setSettings(s, { targetSchool: "Gymnázium" }));
  one.set((s) => markBlockDone(s, DAY, 0));
  two.set((s) => markBlockDone(s, DAY, 1));
  one.set((s) => addMock(s, { testId: "t", subject: "ma", points: 30, day: DAY }));
  two.set((s) => addMock(s, { testId: "t", subject: "cj", points: 40, day: DAY }));
  assert.deepEqual(saved(st).settings, { minutes: 40, targetSchool: "Gymnázium", targetPoints: null });
  assert.equal(saved(st).today.blocks.length, 2);
  assert.deepEqual(saved(st).today.done, [0, 1]);
  assert.deepEqual(saved(st).mocks.map((m) => m.points), [30, 40]);
});

test("two copies: a restored backup is the progress of both, and later answers go on top", () => {
  const { st, one, two } = twoCopies();
  one.set(answer("a"));
  two.set(answer("b"));
  const backup = answer("backup")(emptyState());
  assert.equal(one.replace(backup), true);
  two.set(answer("c"));
  one.set(answer("d"));
  assert.deepEqual(topicsOf(saved(st)), ["backup", "c", "d"]);
  two.sync();
  assert.deepEqual(topicsOf(two.get()), ["backup", "c", "d"]);
});

test("removed or broken stored text does not wipe the progress in memory", () => {
  const { st, one } = twoCopies();
  one.set(answer("a"));
  for (const text of [null, "", "{bad json", "null", "[]", JSON.stringify({ ...emptyState(), version: 99 })]) {
    if (text === null) delete st.data[STORAGE_KEY];
    else st.data[STORAGE_KEY] = text;
    const before = one.get();
    assert.equal(one.sync(), false);
    assert.equal(one.get(), before);
    one.set(answer("b"));
    assert.deepEqual(saved(st), one.get());
    assert.equal(topicsOf(one.get()).length, topicsOf(before).length + 1);
  }
});

test("broken text is kept aside once before it is overwritten", () => {
  const { st, one } = twoCopies();
  st.data[STORAGE_KEY] = "{bad json";
  one.sync();
  one.sync();
  one.set(answer("a"));
  const copies = Object.keys(st.data).filter((k) => k.startsWith("prijimacky:corrupt:"));
  assert.deepEqual(copies.map((k) => st.data[k]), ["{bad json"]);
});

test("answers that could not be saved are not lost when another copy saves", () => {
  const { st, one, two } = twoCopies(failing());
  st.full = true;
  assert.equal(one.set(answer("a")), false);
  assert.equal(one.set(answer("b")), false);
  st.full = false;
  two.set(answer("c"));
  one.sync();
  assert.deepEqual(topicsOf(one.get()), ["c", "a", "b"]);
  assert.equal(one.set(answer("d")), true);
  one.sync();
  two.set(answer("e"));
  assert.deepEqual(topicsOf(saved(st)), ["c", "a", "b", "d", "e"]);
});

test("a change that changes nothing still saves what could not be saved before", () => {
  const { st, one } = twoCopies(failing());
  st.full = true;
  one.set(answer("a"));
  st.full = false;
  assert.equal(one.set((s) => s), true);
  assert.deepEqual(topicsOf(saved(st)), ["a"]);
});

test("blocked storage: the copy works on its own", () => {
  withBlockedStorage(() => {
    const store = createStore(loadState().state);
    assert.equal(store.sync(), false);
    assert.equal(store.set(answer("a")), false);
    assert.deepEqual(topicsOf(store.get()), ["a"]);
  });
});
