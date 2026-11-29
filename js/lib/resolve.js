import { randInt, shuffle } from "./rng.js";
import { makeRef, parseRef } from "./refs.js";
import { approvedIds, bankQuestion } from "./banks.js";

export function buildQuestion(generators, topicId, seed) {
  const gen = generators && generators[topicId];
  if (!gen) return null;
  return { ref: makeRef("g", topicId, seed), topicId, ...gen.generate(seed) };
}

export function resolveQuestion(ref, { generators, banks }) {
  const p = parseRef(ref);
  if (!p) return null;
  if (p.source === "g") {
    if (!/^[1-9]\d*$/.test(p.key) || Number(p.key) > 2147483646) return null;
    return buildQuestion(generators, p.topicId, Number(p.key));
  }
  const bank = banks && banks.get(p.topicId);
  return bank ? bankQuestion(bank, p.key) : null;
}

export function pickRefs({ topicId, count, rng, generators, bank, avoid = new Set() }) {
  if (generators && generators[topicId]) {
    const seeds = new Set();
    while (seeds.size < count) seeds.add(randInt(rng, 1, 2147483646));
    return [...seeds].map((s) => makeRef("g", topicId, s));
  }
  if (!bank) return [];
  const ids = approvedIds(bank);
  const fresh = shuffle(rng, ids.filter((id) => !avoid.has(id)));
  const used = shuffle(rng, ids.filter((id) => avoid.has(id)));
  return fresh.concat(used).slice(0, count).map((id) => makeRef("b", bank.topicId, id));
}
