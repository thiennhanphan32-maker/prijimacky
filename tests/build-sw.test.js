import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { buildServiceWorker } from "../tools/build-sw.mjs";

function fakeApp(files) {
  const root = mkdtempSync(join(tmpdir(), "sw-"));
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  return root;
}

const listed = (source) => JSON.parse(source.match(/const FILES = (\[[\s\S]*?\]);/)[1]);
const version = (source) => source.match(/const VERSION = "([^"]+)"/)[1];

const appFiles = {
  "index.html": "<html></html>",
  "styles.css": "body{}",
  "manifest.webmanifest": "{}",
  "icon.svg": "<svg/>",
  "icons/icon-192.png": "png",
  "data/topics.json": "{}",
  "js/app.js": "1",
  "js/lib/queue.js": "2",
  "tests/queue.test.js": "test",
  "tools/build-sw.mjs": "tool",
  "test-music/a.mp3": "mp3",
  "node_modules/x/index.js": "dep",
  "README.md": "readme",
};

test("every app file is cached, and nothing else", () => {
  const files = listed(buildServiceWorker(fakeApp(appFiles)));
  assert.deepEqual(files.sort(), [
    "./", "data/topics.json", "icon.svg", "icons/icon-192.png", "index.html", "js/app.js", "js/lib/queue.js", "manifest.webmanifest", "styles.css",
  ]);
});

test("changing any app file changes the version", () => {
  const a = version(buildServiceWorker(fakeApp(appFiles)));
  const b = version(buildServiceWorker(fakeApp({ ...appFiles, "js/lib/queue.js": "3" })));
  const c = version(buildServiceWorker(fakeApp({ ...appFiles, "tests/queue.test.js": "changed test" })));
  assert.notEqual(a, b);
  assert.equal(a, c);
});

test("version does not depend on line endings of text files", () => {
  const lf = { ...appFiles, "index.html": "<html>\n<body>\n</body>\n</html>\n", "js/app.js": "a\nb\n", "data/topics.json": "{\n}\n" };
  const crlf = Object.fromEntries(Object.entries(lf).map(([k, v]) => [k, v.replace(/\n/g, "\r\n")]));
  assert.equal(buildServiceWorker(fakeApp(lf)), buildServiceWorker(fakeApp(crlf)));
});

test("a binary file with CRLF bytes hashes differently from one with LF bytes", () => {
  const a = Buffer.from([0x89, 0x50, 0x0d, 0x0a, 0x1a, 0x0a]);
  const b = Buffer.from([0x89, 0x50, 0x0a, 0x1a, 0x0a]);
  assert.notEqual(
    version(buildServiceWorker(fakeApp({ ...appFiles, "icons/icon-192.png": a }))),
    version(buildServiceWorker(fakeApp({ ...appFiles, "icons/icon-192.png": b }))),
  );
});

test("sw.js is up to date (run: node tools/build-sw.mjs)", () => {
  const root = join(dirname(fileURLToPath(import.meta.url)), "..");
  assert.equal(readFileSync(join(root, "sw.js"), "utf8"), buildServiceWorker(root));
});

import vm from "node:vm";

// Runs the generated service worker with stand-ins for the browser's cache and network.
function loadWorker({ cached = {}, online = true } = {}) {
  const handlers = {};
  const stored = [];
  const opened = [];
  const cache = {
    addAll: async (requests) => stored.push(...requests),
    match: async (request) => cached[new URL(typeof request === "string" ? request : request.url, "https://app.test/").pathname],
  };
  class Request {
    constructor(url, init = {}) {
      this.url = url;
      this.cache = init.cache ?? "default";
      this.mode = init.mode ?? "cors";
      this.method = "GET";
    }
  }
  const context = {
    self: { addEventListener: (type, fn) => (handlers[type] = fn), skipWaiting: async () => {}, location: { origin: "https://app.test" } },
    caches: { open: async (name) => (opened.push(name), cache), keys: async () => [] },
    fetch: async (request) => {
      if (!online) throw new TypeError("offline");
      return `network:${new URL(request.url).pathname}`;
    },
    Request,
    URL,
  };
  vm.runInNewContext(buildServiceWorker(fakeApp(appFiles)), context);
  const fire = async (type, extra) => {
    let promise;
    const event = { ...extra, waitUntil: (p) => (promise = p), respondWith: (p) => (promise = p) };
    handlers[type](event);
    return promise;
  };
  return { fire, stored, opened, Request };
}

test("installing downloads every app file fresh, not from the browser's own cache", async () => {
  const worker = loadWorker();
  await worker.fire("install");
  assert.ok(worker.stored.length > 0);
  for (const request of worker.stored) assert.equal(request.cache, "reload", String(request.url ?? request));
});

test("a page the app does not keep loads from the network", async () => {
  const worker = loadWorker({ cached: { "/": "app" } });
  const request = new worker.Request("https://app.test/tests/browser/db.test.html", { mode: "navigate" });
  assert.equal(await worker.fire("fetch", { request }), "network:/tests/browser/db.test.html");
});

test("offline, opening an app address shows the app", async () => {
  const worker = loadWorker({ cached: { "/": "app" }, online: false });
  const request = new worker.Request("https://app.test/somewhere", { mode: "navigate" });
  assert.equal(await worker.fire("fetch", { request }), "app");
});

test("cache name is prijimacky-<hash>", async () => {
  const worker = loadWorker();
  await worker.fire("install");
  assert.equal(worker.opened.length, 1);
  assert.match(worker.opened[0], /^prijimacky-[0-9a-f]{12}$/);
});
