import { test } from "node:test";
import assert from "node:assert/strict";
import { settledWithin } from "../js/lib/wait.js";

test("settledWithin: true when everything finished, also by failing", async () => {
  assert.equal(await settledWithin(Promise.resolve(1), 1000), true);
  assert.equal(await settledWithin(Promise.reject(new Error("x")), 1000), true);
});

test("settledWithin: false when it takes too long", async () => {
  assert.equal(await settledWithin(new Promise(() => {}), 10), false);
});
