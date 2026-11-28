import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname, relative, sep } from "node:path";
import { buildSite } from "../tools/build-site.mjs";

function fakeApp() {
  const root = mkdtempSync(join(tmpdir(), "site-"));
  const files = {
    "index.html": "<html></html>",
    "styles.css": "body{}",
    "js/app.js": "app",
    "icons/icon-192.png": "png",
    "data/topics.json": "{}",
    "sw.js": "old service worker",
    "tests/browser/db.test.html": "test page",
    "tools/build-sw.mjs": "tool",
    "test-music/a.mp3": "mp3",
    "package.json": "{}",
  };
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  return root;
}

function listFiles(dir) {
  return readdirSync(dir, { withFileTypes: true, recursive: true })
    .filter((e) => e.isFile())
    .map((e) => relative(dir, join(e.parentPath ?? e.path, e.name)).split(sep).join("/"))
    .sort();
}

test("the site folder holds only the app's own files", () => {
  const root = fakeApp();
  const out = join(root, "site");
  buildSite(root, out);
  assert.deepEqual(listFiles(out), ["data/topics.json", "icons/icon-192.png", "index.html", "js/app.js", "styles.css", "sw.js"]);
});

test("the site gets a freshly made service worker, not the old file", () => {
  const root = fakeApp();
  const out = join(root, "site");
  buildSite(root, out);
  const sw = readFileSync(join(out, "sw.js"), "utf8");
  assert.notEqual(sw, "old service worker");
  assert.match(sw, /"js\/app.js"/);
});

test("building again removes files that are no longer part of the app", () => {
  const root = fakeApp();
  const out = join(root, "site");
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, "leftover.txt"), "old");
  buildSite(root, out);
  assert.ok(!listFiles(out).includes("leftover.txt"));
});
