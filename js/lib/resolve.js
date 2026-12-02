import { randInt, shuffle } from "./rng.js";
import { makeRef, parseRef } from "./refs.js";
import { approvedIds, bankQuestion } from "./banks.js";

export function buildQuestion(generators, topicId, seed) {
  if (!generators || !Object.hasOwn(generators, topicId)) return null;
  const gen = generators[topicId];
  return { ref: makeRef("g", topicId, seed), topicId, ...gen.generate(seed) };
}

const isSeed = (key) => /^[1-9]\d*$/.test(key) && Number(key) <= 2147483646;

export function resolveQuestion(ref, { generators, banks }) {
  const p = parseRef(ref);
  if (!p) return null;
  if (p.source === "g") {
    if (!isSeed(p.key)) return null;
    return buildQuestion(generators, p.topicId, Number(p.key));
  }
  const bank = banks && banks.get(p.topicId);
  return bank ? bankQuestion(bank, p.key) : null;
}

// True when the question certainly no longer exists. A bank that is not loaded (yet) may still have it.
export function isGone(ref, { generators, bankIds, banks }) {
  const p = parseRef(ref);
  if (!p) return true;
  if (p.source === "g") return !Object.hasOwn(generators, p.topicId) || !isSeed(p.key);
  if (!bankIds.includes(p.topicId)) return true;
  const bank = banks.get(p.topicId);
  return Boolean(bank) && !approvedIds(bank).includes(p.key);
}

// The queue without questions that no longer exist. They stay saved, they are only not counted.
export const askable = (queue, sources) => queue.filter((item) => !isGone(item.ref, sources));

// The banks the refs come from, each once.
export function banksOf(refs, bankIds) {
  const topics = refs.map(parseRef).filter((p) => p?.source === "b").map((p) => p.topicId);
  return [...new Set(topics)].filter((id) => bankIds.includes(id));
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
