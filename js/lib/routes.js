// Address hash -> screen. Anything unknown is the home screen.
const ROUTES = [
  [/^#mapa$/, () => ({ name: "map" })],
  [/^#tema\/([^/]+)$/, (id) => ({ name: "topic", id })],
  [/^#cviceni\/tema\/([^/]+)$/, (topicId) => ({ name: "session", mode: "practice", topicId })],
  [/^#cviceni\/test$/, () => ({ name: "session", mode: "entry" })],
  [/^#cviceni\/test\/([^/]+)$/, (topicId) => ({ name: "session", mode: "entry", topicId })],
  [/^#cviceni\/chyby$/, () => ({ name: "session", mode: "review" })],
  [/^#cviceni\/plan$/, () => ({ name: "session", mode: "plan" })],
  [/^#chyby$/, () => ({ name: "mistakes" })],
  [/^#nanecisto$/, () => ({ name: "mock" })],
  [/^#pokrok$/, () => ({ name: "progress" })],
];

export function parseRoute(hash) {
  for (const [pattern, make] of ROUTES) {
    const m = pattern.exec(hash);
    if (m) return make(m[1]);
  }
  return { name: "home" };
}
