import { test } from "node:test";
import assert from "node:assert/strict";
import { KEYS, insertText, eraseText } from "../js/lib/keypad.js";

test("the keypad has all 14 keys, each with a name", () => {
  assert.deepEqual([...KEYS].map((k) => k.text).sort(), ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9", ",", "/", "−", "⌫"].sort());
  assert.ok(KEYS.every((k) => k.label.length > 0));
});

test("insertText types at the caret and replaces a selection", () => {
  assert.deepEqual(insertText("12", 2, 2, "3"), { value: "123", caret: 3 });
  assert.deepEqual(insertText("12", 1, 1, "/"), { value: "1/2", caret: 2 });
  assert.deepEqual(insertText("12", 0, 2, "−"), { value: "−", caret: 1 });
});

test("eraseText removes the character before the caret or the selection", () => {
  assert.deepEqual(eraseText("123", 3, 3), { value: "12", caret: 2 });
  assert.deepEqual(eraseText("123", 1, 1), { value: "23", caret: 0 });
  assert.deepEqual(eraseText("123", 0, 2), { value: "3", caret: 0 });
  assert.deepEqual(eraseText("123", 0, 0), { value: "123", caret: 0 });
});
