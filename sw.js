// Made by tools/build-sw.mjs. Do not edit: change the template there and run node tools/build-sw.mjs
// Keeps the app's own files on the device so it opens without internet. Progress lives in localStorage, not in the cache.

const VERSION = "65efd2c10d4e";
const FILES = [
  "./",
  "data/banks/cj-pravopis-iy.json",
  "data/banks/index.json",
  "data/tests.json",
  "data/topics.json",
  "icon.svg",
  "icons/apple-touch-icon.png",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "index.html",
  "js/app.js",
  "js/config.js",
  "js/data.js",
  "js/generators/delitelnost.js",
  "js/generators/index.js",
  "js/generators/procenta.js",
  "js/generators/rovnice.js",
  "js/generators/util.js",
  "js/generators/vyrazy.js",
  "js/generators/zlomky.js",
  "js/lib/answers.js",
  "js/lib/attempt.js",
  "js/lib/backup.js",
  "js/lib/banks.js",
  "js/lib/cities.js",
  "js/lib/dates.js",
  "js/lib/entry.js",
  "js/lib/format.js",
  "js/lib/fraction.js",
  "js/lib/globes.js",
  "js/lib/keypad.js",
  "js/lib/kinds.js",
  "js/lib/mastery.js",
  "js/lib/mocks.js",
  "js/lib/plan.js",
  "js/lib/planet.js",
  "js/lib/question.js",
  "js/lib/refs.js",
  "js/lib/reports.js",
  "js/lib/resolve.js",
  "js/lib/review.js",
  "js/lib/rich.js",
  "js/lib/rng.js",
  "js/lib/road.js",
  "js/lib/routes.js",
  "js/lib/session.js",
  "js/lib/start.js",
  "js/lib/state.js",
  "js/lib/today.js",
  "js/lib/topics.js",
  "js/lib/wait.js",
  "js/store.js",
  "js/ui/dom.js",
  "js/ui/inputs.js",
  "js/ui/mark.js",
  "js/ui/planet/fallback.js",
  "js/ui/planet/overlay.js",
  "js/ui/planet/planet.js",
  "js/ui/planet/shaders.js",
  "js/ui/planet/webgl.js",
  "js/ui/rich.js",
  "js/ui/views/home.js",
  "js/ui/views/map.js",
  "js/ui/views/mistakes.js",
  "js/ui/views/mock.js",
  "js/ui/views/progress.js",
  "js/ui/views/session.js",
  "js/ui/views/topic.js",
  "manifest.webmanifest",
  "styles.css"
];
const CACHE = `prijimacky-${VERSION}`;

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
