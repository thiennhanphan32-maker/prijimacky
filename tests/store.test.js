import { test } from "node:test";
import assert from "node:assert/strict";
import { createStore, loadState, saveState } from "../js/store.js";
import { emptyState, recordAnswer } from "../js/lib/state.js";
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

test("createStore.set: keeps the new state even when saving fails, and says so", () => {
  let ok = true;
  const store = createStore(emptyState(), () => ok);
  assert.equal(store.set(A), true);
  ok = false;
  assert.equal(store.set(B), false);
  assert.equal(store.get(), B);
});

test("createStore.replace: saved first, then swapped, at once", () => {
  const seen = [];
  const store = createStore(A, (next) => {
    seen.push([next, store.get()]);
    return true;
  });
  assert.equal(store.replace(B), true);
  assert.deepEqual(seen, [[B, A]]);
  assert.equal(store.get(), B);
});

test("createStore.replace: a failed save changes nothing", () => {
  const store = createStore(A, () => false);
  assert.equal(store.replace(B), false);
  assert.equal(store.get(), A);
  assert.equal(store.replacements(), 0);
});

test("createStore.replace: newer progress saved after it is never overwritten", async () => {
  const storage = fakeStorage();
  const store = createStore(A, (next) => saveState(next, storage));
  store.replace(B);
  const C = { ...B, mocks: [3] };
  store.set(C);
  await Promise.resolve();
  assert.equal(store.get(), C);
  assert.equal(storage.data[STORAGE_KEY], JSON.stringify(C));
});

test("createStore.replacements counts only whole replacements", () => {
  const store = createStore(A, () => true);
  store.set(B);
  assert.equal(store.replacements(), 0);
  store.replace(A);
  assert.equal(store.replacements(), 1);
});
