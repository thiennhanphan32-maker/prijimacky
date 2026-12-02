import { test } from "node:test";
import assert from "node:assert/strict";
import { createGlobePlan } from "../js/lib/globes.js";

const look = (plan) => [plan.shown(), plan.next()];

test("WebGL first", () => {
  const plan = createGlobePlan();
  assert.deepEqual(look(plan), [null, "webgl"]);
  plan.ready("webgl");
  assert.deepEqual(look(plan), ["webgl", null]);
});

test("without WebGL the simple globe, without both none", () => {
  const plan = createGlobePlan();
  plan.failed("webgl");
  assert.deepEqual(look(plan), [null, "simple"]);
  plan.ready("simple");
  assert.deepEqual(look(plan), ["simple", null]);
  const none = createGlobePlan();
  none.failed("webgl");
  none.failed("simple");
  assert.deepEqual(look(none), [null, null]);
  assert.equal(none.over(), true);
});

test("a lost context is restored once; the simple globe stays until WebGL is ready", () => {
  const plan = createGlobePlan();
  plan.ready("webgl");
  assert.equal(plan.lost(), true);
  assert.deepEqual(look(plan), [null, "simple"]);
  plan.ready("simple");
  plan.restored();
  assert.deepEqual(look(plan), ["simple", "webgl"]);
  plan.ready("webgl");
  assert.deepEqual(look(plan), ["webgl", null]);
  // the second time no more
  assert.equal(plan.lost(), false);
  plan.ready("simple");
  plan.restored();
  assert.deepEqual(look(plan), ["simple", null]);
});

test("restored before the simple globe is ready: the simple one is finished first", () => {
  const plan = createGlobePlan();
  plan.ready("webgl");
  plan.lost();
  plan.restored();
  assert.deepEqual(look(plan), [null, "simple"]);
  plan.ready("simple");
  assert.deepEqual(look(plan), ["simple", "webgl"]);
});

test("lost before it was ready: no restore", () => {
  const plan = createGlobePlan();
  assert.equal(plan.lost(), false);
  plan.restored();
  assert.deepEqual(look(plan), [null, "simple"]);
});

test("a restored WebGL that is lost again or fails leaves the simple globe", () => {
  for (const end of ["lost", "failed"]) {
    const plan = createGlobePlan();
    plan.ready("webgl");
    plan.lost();
    plan.ready("simple");
    plan.restored();
    if (end === "lost") assert.equal(plan.lost(), false);
    else plan.failed("webgl");
    plan.restored();
    assert.deepEqual(look(plan), ["simple", null]);
    assert.equal(plan.over(), false);
  }
});
