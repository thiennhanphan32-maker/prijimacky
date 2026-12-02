// Backup file: export and safe re-import of the whole state.
import { STATE_VERSION, migrate } from "./state.js";

const NOT_A_BACKUP = "Tohle není záloha z tohoto webu.";
export const UNREADABLE = "Soubor se nepodařilo přečíst.";

// An error whose message is meant for the user.
export class BackupError extends Error {}

export const restoreErrorText = (err) => (err instanceof BackupError ? err.message : "Zálohu se nepodařilo obnovit.");

export function makeBackup(state, now = new Date()) {
  return JSON.stringify({ app: "prijimacky", version: STATE_VERSION, savedAt: now.toISOString(), state });
}

export function readBackup(text) {
  let obj;
  try {
    obj = JSON.parse(text);
  } catch {
    throw new BackupError(NOT_A_BACKUP);
  }
  if (obj === null || typeof obj !== "object" || obj.app !== "prijimacky" || obj.version !== STATE_VERSION) {
    throw new BackupError(NOT_A_BACKUP);
  }
  const state = migrate(obj.state);
  if (!state) throw new BackupError(NOT_A_BACKUP);
  return state;
}

export function backupFileName(day) {
  return `prijimacky-zaloha-${day}.json`;
}
