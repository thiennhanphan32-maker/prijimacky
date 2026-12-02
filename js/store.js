// localStorage load/save. Never throws: broken data is kept aside, a full storage is reported.
import { STORAGE_KEY } from "./config.js";
import { emptyState, migrate } from "./lib/state.js";

// `localStorage` is read inside the try: when the browser blocks storage, reading it throws.
export function loadState(storage) {
  let text = null;
  try {
    storage ??= localStorage;
    text = storage.getItem(STORAGE_KEY);
  } catch {
    return { state: emptyState(), recovered: false };
  }
  if (text === null || text === undefined) return { state: emptyState(), recovered: false };

  const state = parseState(text);
  if (state) return { state, recovered: false };

  try {
    storage.setItem(`prijimacky:corrupt:${Date.now()}`, text);
    // copy is safe: replace the broken value so the next load does not copy it again
    storage.setItem(STORAGE_KEY, JSON.stringify(emptyState()));
  } catch {
    // storage full: nothing more we can do, still start clean
  }
  return { state: emptyState(), recovered: true };
}

export function saveState(state, storage) {
  try {
    storage ??= localStorage;
    storage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

function readText(storage) {
  try {
    storage ??= localStorage;
    return storage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function parseState(text) {
  try {
    return migrate(JSON.parse(text));
  } catch {
    return null;
  }
}

function keepBroken(text, storage) {
  try {
    storage ??= localStorage;
    storage.setItem(`prijimacky:corrupt:${Date.now()}`, text);
  } catch {
    // storage full: nothing more we can do
  }
}

// Holds the current state. Another open copy of the app (a tab, the installed app) saves to the same place,
// so every change goes on top of what is saved now. Changes save at once, so nothing can come between.
export function createStore(state, storage) {
  let replacements = 0;
  let known = JSON.stringify(state); // the stored text this copy has already seen
  let unsaved = []; // changes that could not be saved

  // Takes over what another copy saved. Removed or broken text is no progress, so the one in memory stays.
  function sync() {
    const text = readText(storage);
    if (text === null || text === known) return false;
    known = text;
    const stored = parseState(text);
    if (!stored) {
      keepBroken(text, storage);
      return false;
    }
    state = unsaved.reduce((s, change) => change(s), stored);
    replacements++;
    return true;
  }

  function save(next) {
    if (!saveState(next, storage)) return false;
    known = JSON.stringify(next);
    unsaved = [];
    return true;
  }

  return {
    get: () => state,
    sync,
    // A change of the progress: a pure function, state => new state.
    // It counts even when it could not be saved; the result says whether it was.
    set(change) {
      sync();
      const next = change(state);
      if (next === state && unsaved.length === 0) return true;
      state = next;
      unsaved.push(change);
      return save(next);
    },
    // Other progress instead of this one. All or nothing: when it cannot be saved, the current one stays.
    replace(next) {
      if (!save(next)) return false;
      state = next;
      replacements++;
      return true;
    },
    // How many times the whole progress became another one, here or in another copy.
    replacements: () => replacements,
  };
}
