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

  let state = null;
  try {
    state = migrate(JSON.parse(text));
  } catch {
    state = null;
  }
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
