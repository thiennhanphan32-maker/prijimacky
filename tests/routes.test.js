import { test } from "node:test";
import assert from "node:assert/strict";
import { parseRoute } from "../js/lib/routes.js";

const TABLE = [
  ["", { name: "home" }],
  ["#dnes", { name: "home" }],
  ["#mapa", { name: "map" }],
  ["#tema/ma-zlomky", { name: "topic", id: "ma-zlomky" }],
  ["#cviceni/tema/ma-zlomky", { name: "session", mode: "practice", topicId: "ma-zlomky" }],
  ["#cviceni/test", { name: "session", mode: "entry" }],
  ["#cviceni/test/ma-zlomky", { name: "session", mode: "entry", topicId: "ma-zlomky" }],
  ["#cviceni/chyby", { name: "session", mode: "review" }],
  ["#cviceni/plan", { name: "session", mode: "plan" }],
  ["#chyby", { name: "mistakes" }],
  ["#nanecisto", { name: "mock" }],
  ["#pokrok", { name: "progress" }],
];

for (const [hash, route] of TABLE) {
  test(`route ${JSON.stringify(hash)}`, () => assert.deepEqual(parseRoute(hash), route));
}

test("an unknown hash goes home", () => {
  for (const hash of ["#", "#nic", "#mapa/x", "#tema", "#tema/", "#tema/a/b", "#cviceni", "#cviceni/", "#cviceni/tema",
    "#cviceni/tema/", "#cviceni/tema/a/b", "#cviceni/test/", "#cviceni/plan/x", "#cviceni/nic", "#constructor", "#__proto__"]) {
    assert.deepEqual(parseRoute(hash), { name: "home" }, hash);
  }
});

test("an unknown topic id is kept, so the topic screen can say it does not know it", () => {
  assert.deepEqual(parseRoute("#tema/nic"), { name: "topic", id: "nic" });
});
