import { test } from "node:test";
import assert from "node:assert/strict";
import { makeBackup, readBackup, backupFileName, restoreErrorText, UNREADABLE, BackupError } from "../js/lib/backup.js";
import { emptyState, recordAnswer } from "../js/lib/state.js";

const MSG = "Tohle není záloha z tohoto webu.";
const s = recordAnswer(emptyState(), { ref: "g:ma-a/1", topicId: "ma-a", correct: true }, "2026-11-28");

test("makeBackup shape and round trip", () => {
  const text = makeBackup(s, new Date("2026-11-28T10:00:00Z"));
  const o = JSON.parse(text);
  assert.equal(o.app, "prijimacky");
  assert.equal(o.version, 1);
  assert.equal(o.savedAt, "2026-11-28T10:00:00.000Z");
  assert.deepEqual(readBackup(text), s);
});

test("readBackup rejects anything else with the exact message", () => {
  const bad = [
    "hello", "{}", "null", "[]",
    JSON.stringify({ app: "jiny", version: 1, savedAt: "x", state: s }),
    JSON.stringify({ app: "prijimacky", version: 2, savedAt: "x", state: s }),
    JSON.stringify({ app: "prijimacky", version: 1, savedAt: "x", state: { answers: "x" } }),
    JSON.stringify({ app: "prijimacky", version: 1, savedAt: "x" }),
  ];
  for (const t of bad) assert.throws(() => readBackup(t), { name: "Error", message: MSG });
});

test("backupFileName", () => {
  assert.equal(backupFileName("2026-11-28"), "prijimacky-zaloha-2026-11-28.json");
});

test("a backup keeps the minutes of today's plan, and old backups without them work", () => {
  const today = { date: "2026-11-28", blocks: [], done: [], minutes: 10 };
  assert.deepEqual(readBackup(makeBackup({ ...s, today })).today, today);
  const { minutes, ...old } = today;
  assert.deepEqual(readBackup(makeBackup({ ...s, today: old })).today, old);
});

test("restoreErrorText: our messages as they are, anything else in Czech", () => {
  let err;
  try { readBackup("x"); } catch (e) { err = e; }
  assert.equal(restoreErrorText(err), MSG);
  assert.equal(restoreErrorText(new BackupError(UNREADABLE)), "Soubor se nepodařilo přečíst.");
  for (const other of [new TypeError("x is not a function"), undefined, "x"]) {
    assert.equal(restoreErrorText(other), "Zálohu se nepodařilo obnovit.");
  }
});
