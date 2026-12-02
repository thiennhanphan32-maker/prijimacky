import { test } from "node:test";
import assert from "node:assert/strict";
import { entryInvite, untestedCount } from "../js/lib/entry.js";
import { emptyState, recordAnswer } from "../js/lib/state.js";
import { parseRoute } from "../js/lib/routes.js";

const topics = ["ma-a", "ma-b", "cj-a", "cj-soon"].map((id) => ({ id, subject: id.slice(0, 2) }));
topics.push({ id: "ma-paper", subject: "ma", paperOnly: true });
const available = new Set(["ma-a", "ma-b", "cj-a", "ma-paper"]);
const after = (topicId, n) => {
  let state = emptyState();
  for (let i = 0; i < n; i++) state = recordAnswer(state, { ref: `g:${topicId}/1`, topicId, correct: true }, "2027-01-10");
  return state;
};

test("untestedCount: available topics with fewer than three answers, without paper-only ones", () => {
  assert.equal(untestedCount(emptyState(), { topics, available }), 3);
  assert.equal(untestedCount(after("ma-a", 2), { topics, available }), 3);
  assert.equal(untestedCount(after("ma-a", 3), { topics, available }), 2);
  assert.equal(untestedCount(emptyState(), { topics, available: new Set() }), 0);
});

test("entryInvite: Czech plurals, nothing when all is tested", () => {
  const S = " ";
  assert.equal(entryInvite(0), null);
  const text = (n) => entryInvite(n).text;
  assert.equal(text(1), `Vstupní test · zbývá${S}1${S}téma`);
  assert.equal(text(2), `Vstupní test · zbývají${S}2${S}témata`);
  assert.equal(text(4), `Vstupní test · zbývají${S}4${S}témata`);
  assert.equal(text(5), `Vstupní test · zbývá${S}5${S}témat`);
  assert.equal(text(22), `Vstupní test · zbývá${S}22${S}témat`);
  assert.deepEqual(parseRoute(entryInvite(1).href), { name: "session", mode: "entry" });
});
