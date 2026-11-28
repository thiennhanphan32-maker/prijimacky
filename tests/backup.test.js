import { test } from "node:test";
import assert from "node:assert/strict";
import { makeBackup, readBackup, backupFileName } from "../js/lib/backup.js";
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
