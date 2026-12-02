import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadJson, loadCatalog, loadBank, bankLoader } from "../js/data.js";

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });

// Serves the repo's own files; `changed` replaces some of them.
function serve(changed = {}) {
  globalThis.fetch = async (path) => {
    if (path in changed) return new Response(JSON.stringify(changed[path]));
    try {
      return new Response(readFileSync(new URL(`../${path}`, import.meta.url), "utf8"));
    } catch {
      return new Response("", { status: 404 });
    }
  };
}

test("loadJson throws on a missing file", async () => {
  serve();
  await assert.rejects(loadJson("data/nic.json"), /404/);
});

test("loadCatalog reads topics, tests and bank ids", async () => {
  serve();
  const { index, tests, bankIds } = await loadCatalog();
  assert.equal(index.topics.length, 43);
  assert.equal(index.areas.length, 12);
  assert.ok(tests.listing.ma.startsWith("https://"));
  assert.ok(bankIds.includes("cj-pravopis-iy"));
});

test("loadCatalog throws on bad data", async () => {
  serve({ "data/topics.json": { areas: [], topics: [{ id: "ma-x", area: "nic", name: "X", about: "x" }] } });
  await assert.rejects(loadCatalog(), /unknown area/);
  serve({ "data/tests.json": { listing: {} } });
  await assert.rejects(loadCatalog(), /listing/);
  for (const bad of [{}, { banks: ["nic"] }, { banks: [1] }]) {
    serve({ "data/banks/index.json": bad });
    await assert.rejects(loadCatalog(), /banks/);
  }
});

test("loadBank validates the bank", async () => {
  serve();
  assert.equal((await loadBank("cj-pravopis-iy")).topicId, "cj-pravopis-iy");
  serve({ "data/banks/cj-x.json": { topicId: "cj-x" } });
  await assert.rejects(loadBank("cj-x"), /topicId and questions/);
  serve({ "data/banks/cj-x.json": { topicId: "cj-y", questions: [] } });
  await assert.rejects(loadBank("cj-x"), /cj-y/);
});

test("bankLoader: calls at the same time share one load, later ones use the kept bank", async () => {
  let calls = 0;
  const banks = new Map();
  const load = bankLoader(banks, async (id) => { calls++; return { topicId: id }; });
  const [a, b] = await Promise.all([load("cj-x"), load("cj-x")]);
  assert.equal(a, b);
  assert.equal(banks.get("cj-x"), a);
  assert.equal(await load("cj-x"), a);
  assert.equal(calls, 1);
  await load("cj-y");
  assert.equal(calls, 2);
});

test("bankLoader: a failed load is forgotten, so it can be tried again", async () => {
  let calls = 0;
  const banks = new Map();
  const load = bankLoader(banks, async (id) => {
    if (++calls === 1) throw new Error("offline");
    return { topicId: id };
  });
  const both = await Promise.allSettled([load("cj-x"), load("cj-x")]);
  assert.deepEqual(both.map((r) => r.status), ["rejected", "rejected"]);
  assert.equal(banks.size, 0);
  assert.equal((await load("cj-x")).topicId, "cj-x");
  assert.equal(calls, 2);
});
