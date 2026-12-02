import { test } from "node:test";
import assert from "node:assert/strict";
import { loadState, saveState } from "../js/store.js";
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
