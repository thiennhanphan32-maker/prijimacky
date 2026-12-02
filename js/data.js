// Loads and checks the data files. Anything wrong throws, so a broken file is never used.
import { validateTopics, indexTopics, validateTests } from "./lib/topics.js";
import { validateBank } from "./lib/banks.js";

export async function loadJson(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  return response.json();
}

function assertNoErrors(path, errors) {
  if (errors.length) throw new Error(`${path}: ${errors.join("; ")}`);
}

export async function loadCatalog() {
  const [topics, tests, banks] = await Promise.all([
    loadJson("data/topics.json"),
    loadJson("data/tests.json"),
    loadJson("data/banks/index.json"),
  ]);
  assertNoErrors("data/topics.json", validateTopics(topics));
  assertNoErrors("data/tests.json", validateTests(tests));
  const index = indexTopics(topics);
  const bankIds = banks?.banks;
  if (!Array.isArray(bankIds) || !bankIds.every((id) => index.byId.has(id))) {
    throw new Error("data/banks/index.json: banks must be a list of topic ids");
  }
  return { index, tests, bankIds };
}

export async function loadBank(topicId) {
  const path = `data/banks/${topicId}.json`;
  const bank = await loadJson(path);
  assertNoErrors(path, validateBank(bank));
  if (bank.topicId !== topicId) throw new Error(`${path}: is the bank of ${bank.topicId}`);
  return bank;
}

// Loads each bank once: finished banks stay in `banks`, calls made meanwhile share one load.
// A failed load is forgotten, so the next call tries again.
export function bankLoader(banks, load = loadBank) {
  const pending = new Map();
  return async (id) => {
    if (banks.has(id)) return banks.get(id);
    if (!pending.has(id)) {
      const loading = load(id)
        .then((bank) => {
          banks.set(id, bank);
          return bank;
        })
        .finally(() => pending.delete(id));
      pending.set(id, loading);
    }
    return pending.get(id);
  };
}
