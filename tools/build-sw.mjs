// Writes sw.js: the list of app files to keep for offline use, and a version that
// changes whenever any of those files changes. Run after changing app files:
//   node tools/build-sw.mjs

import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { join, relative, sep, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT_FILES = ["index.html", "styles.css", "manifest.webmanifest", "icon.svg"];
const FOLDERS = ["js", "icons", "data"];

function walk(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? walk(path) : [path];
  });
}

export function appFiles(root) {
  const files = ROOT_FILES.filter((f) => existsSync(join(root, f)));
  for (const folder of FOLDERS) {
    files.push(...walk(join(root, folder)).map((p) => relative(root, p).split(sep).join("/")));
  }
  return files.sort();
}

const TEXT_FILE = /\.(html|css|js|mjs|json|webmanifest|svg)$/;

// Git stores text files with LF, but a Windows working tree may have CRLF. Text is hashed
// with LF so the version is the same on every checkout; binary files are hashed as they are.
function contentOf(path) {
  const bytes = readFileSync(path);
  return TEXT_FILE.test(path) ? Buffer.from(bytes.toString("latin1").replace(/\r\n/g, "\n"), "latin1") : bytes;
}

export function buildServiceWorker(root) {
  const files = appFiles(root);
  const hash = createHash("sha256");
  for (const file of files) {
    hash.update(file);
    hash.update("\0");
    hash.update(contentOf(join(root, file)));
    hash.update("\0");
  }
  const version = hash.digest("hex").slice(0, 12);
  return TEMPLATE.replace("__VERSION__", version).replace("__FILES__", JSON.stringify(["./", ...files], null, 2));
}

const TEMPLATE = `// Made by tools/build-sw.mjs. Do not edit: change the template there and run node tools/build-sw.mjs
// Keeps the app's own files on the device so it opens without internet. Progress lives in localStorage, not in the cache.

const VERSION = "__VERSION__";
const FILES = __FILES__;
const CACHE = \`prijimacky-\${VERSION}\`;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      // cache: "reload" skips the browser's own HTTP cache, so a new version never stores old files.
      .then((cache) => cache.addAll(FILES.map((file) => new Request(file, { cache: "reload" }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("prijimacky-") && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET" || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const hit = await cache.match(request, { ignoreSearch: true });
      if (hit) return hit;
      try {
        return await fetch(request);
      } catch (err) {
        // Offline: any page address inside the app opens the app itself.
        const app = request.mode === "navigate" && (await cache.match("./"));
        if (app) return app;
        throw err;
      }
    }),
  );
});
`;

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const root = join(dirname(fileURLToPath(import.meta.url)), "..");
  writeFileSync(join(root, "sw.js"), buildServiceWorker(root));
  console.log(`sw.js written: ${appFiles(root).length} files`);
}
