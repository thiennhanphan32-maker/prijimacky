// Makes the folder that goes online: only the app's own files, plus a fresh sw.js.
// No tests, tools or music. Run: node tools/build-site.mjs   (writes ./site)

import { rmSync, mkdirSync, copyFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { appFiles, buildServiceWorker } from "./build-sw.mjs";

export function buildSite(root, out) {
  rmSync(out, { recursive: true, force: true });
  const files = appFiles(root);
  for (const file of files) {
    mkdirSync(dirname(join(out, file)), { recursive: true });
    copyFileSync(join(root, file), join(out, file));
  }
  writeFileSync(join(out, "sw.js"), buildServiceWorker(root));
  return files.length + 1;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const root = join(dirname(fileURLToPath(import.meta.url)), "..");
  const count = buildSite(root, join(root, "site"));
  console.log(`site/ written: ${count} files`);
}
