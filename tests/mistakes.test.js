// R14d: questions in the notebook that no longer exist.
import { test } from "node:test";
import assert from "node:assert/strict";
import { askable, banksOf, isGone, resolveQuestion } from "../js/lib/resolve.js";
import { fakeBank, fakeGenerators } from "./helpers/fakes.js";

const sources = (banks = new Map([["cj-fake", fakeBank()]])) => ({ generators: fakeGenerators, bankIds: ["cj-fake"], banks });

test("isGone: questions that exist", () => {
  for (const ref of ["g:ma-fake/1", "g:ma-fake/2147483646", "b:cj-fake/ab-001"]) assert.equal(isGone(ref, sources()), false, ref);
});

test("isGone: missing generator, seed, bank, question, draft, or a broken ref", () => {
  for (const ref of [
    "g:ma-pryc/1", "g:ma-fake/0", "g:ma-fake/2147483647", "g:ma-fake/x", "g:constructor/1",
    "b:cj-pryc/ab-001", "b:cj-fake/ab-999", "b:cj-fake/ab-006", "nesmysl", "",
  ]) assert.equal(isGone(ref, sources()), true, ref);
});

test("isGone: a bank that is not loaded may still have the question", () => {
  assert.equal(isGone("b:cj-fake/ab-999", sources(new Map())), false);
  assert.equal(isGone("b:cj-pryc/ab-001", sources(new Map())), true);
});

test("isGone agrees with resolveQuestion when the banks are loaded", () => {
  for (const ref of ["g:ma-fake/1", "g:ma-pryc/1", "g:constructor/1", "g:ma-fake/0", "b:cj-fake/ab-001", "b:cj-fake/ab-006"]) {
    assert.equal(isGone(ref, sources()), resolveQuestion(ref, sources()) === null, ref);
  }
});

test("askable leaves the stored queue alone", () => {
  const queue = Object.freeze(["g:ma-fake/1", "g:ma-pryc/1", "b:cj-fake/ab-001"].map((ref) => ({ ref })));
  assert.deepEqual(askable(queue, sources()).map((i) => i.ref), ["g:ma-fake/1", "b:cj-fake/ab-001"]);
  assert.equal(queue.length, 3);
});

test("banksOf: each existing bank once", () => {
  assert.deepEqual(banksOf(["b:cj-fake/ab-001", "b:cj-fake/ab-002", "b:cj-pryc/ab-001", "g:ma-fake/1", "x"], ["cj-fake"]), ["cj-fake"]);
});
