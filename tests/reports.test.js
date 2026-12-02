import { test } from "node:test";
import assert from "node:assert/strict";
import { reportsToText } from "../js/lib/reports.js";

const topicsById = new Map([["ma-zlomky", { id: "ma-zlomky", name: "Zlomky" }]]);
const report = {
  ref: "g:ma-zlomky/7", topicId: "ma-zlomky", prompt: "Kolik je 1/2 + 1/4?", given: "2/6", expected: "3/4", note: "Divné", day: "2026-11-28",
};

test("no reports", () => {
  assert.equal(reportsToText([], topicsById), "Žádné nahlášené úlohy.");
});

test("one report, exact text", () => {
  assert.equal(reportsToText([report], topicsById), [
    "Nahlášené úlohy (1)",
    "",
    "1. Zlomky — g:ma-zlomky/7",
    "Zadání: Kolik je 1/2 + 1/4?",
    "Moje odpověď: 2/6",
    "Správně podle webu: 3/4",
    "Poznámka: Divné",
    "Den: 2026-11-28",
  ].join("\n"));
});

test("two reports: an empty line between, no note is a dash, unknown topic is its id", () => {
  const text = reportsToText([report, { ...report, topicId: "ma-pryc", note: "" }], topicsById);
  assert.ok(text.startsWith("Nahlášené úlohy (2)\n\n1. Zlomky"));
  assert.ok(text.includes("Den: 2026-11-28\n\n2. ma-pryc — g:ma-zlomky/7\n"));
  assert.ok(text.endsWith("Poznámka: —\nDen: 2026-11-28"));
});
