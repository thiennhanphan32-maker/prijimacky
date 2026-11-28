import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { validateTests } from "../js/lib/topics.js";

const real = JSON.parse(readFileSync(new URL("../data/tests.json", import.meta.url), "utf8"));
const clone = () => JSON.parse(JSON.stringify(real));
const FILES = "https://prijimacky.cermat.gov.cz/files/files/";

test("real tests validate", () => {
  assert.deepEqual(validateTests(real), []);
});

test("ids unique, enough per subject", () => {
  const ids = real.tests.map((t) => t.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const s of ["ma", "cj"]) assert.ok(real.tests.filter((t) => t.subject === s).length >= 6, s);
});

test("urls", () => {
  for (const t of real.tests) {
    for (const u of [t.test, t.key]) {
      assert.ok(u.startsWith(FILES), u);
      assert.ok(u.endsWith(".pdf"), u);
    }
  }
  assert.ok(real.listing.ma.startsWith("https://prijimacky.cermat.gov.cz/menu/"));
  assert.ok(real.listing.cj.startsWith("https://prijimacky.cermat.gov.cz/menu/"));
});

test("foreign host is an error", () => {
  const d = clone();
  d.tests[0].test = "https://evil.example/files/files/x.pdf";
  assert.ok(validateTests(d).length > 0);
});
