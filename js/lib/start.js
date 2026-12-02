// Which questions a new practice session asks.
//
// req = { mode, topicId?, state, today, index, available, bankIds, plan?, generators, banks, rng }
// `plan` is state.today, only for the mode "plan".
import { ENTRY_QUESTIONS, ENTRY_TOPICS_PER_SITTING, PRACTICE_QUESTIONS, REVIEW_SESSION_MAX } from "../config.js";
import { nextEntryTopics } from "./plan.js";
import { parseRef } from "./refs.js";
import { banksOf, pickRefs, resolveQuestion } from "./resolve.js";
import { dueItems } from "./review.js";
import { planItems } from "./session.js";
import { answersByTopic, recentRefs, statusesFrom } from "./state.js";

const RECENT = 10;

const canAsk = ({ index, available }, topicId) => {
  const topic = index.byId.get(topicId);
  return Boolean(topic) && !topic.paperOnly && available.has(topicId);
};

const answerCount = ({ state }, topicId) => answersByTopic(state).get(topicId)?.length ?? 0;
const missingEntry = (req, topicId) => Math.max(1, ENTRY_QUESTIONS - answerCount(req, topicId));

// What is left of a plan block that was left in the middle. At least one question, so it is never done unasked.
function remaining(req, { kind, topicId, count }) {
  const today = req.state.answers.filter((a) => a.topicId === topicId && a.day === req.plan.date);
  const asked = today.filter((a) => !a.review).length;
  const reviewed = today.length - asked; // repeated mistakes are no part of the block
  const missing = ENTRY_QUESTIONS - (answerCount(req, topicId) - reviewed);
  return Math.max(1, kind === "entry" ? Math.min(count - asked, missing) : count - asked);
}

const dueRefs = ({ state, today }) => dueItems(state.review, today).map((item) => item.ref);

function entryTopics(req) {
  if (req.topicId) return [{ topicId: req.topicId, count: missingEntry(req, req.topicId) }];
  const { topics } = req.index;
  return nextEntryTopics({
    topics,
    statuses: statusesFrom(req.state, topics),
    available: req.available,
    answerCounts: new Map([...answersByTopic(req.state)].map(([id, results]) => [id, results.length])),
    max: ENTRY_TOPICS_PER_SITTING,
  });
}

const openBlocks = ({ blocks, done }) => blocks.filter((_, i) => !done.includes(i));

// The banks to load before buildItems can work.
export function banksNeeded(req) {
  const dueTopics = () => banksOf(dueRefs(req), req.bankIds);
  let topics = [];
  if (req.mode === "practice") topics = [req.topicId];
  else if (req.mode === "entry") topics = entryTopics(req).map((t) => t.topicId);
  else if (req.mode === "review") topics = dueTopics();
  else if (req.mode === "plan") {
    topics = openBlocks(req.plan).flatMap((block) => (block.kind === "review" ? dueTopics() : [block.topicId]));
  }
  return [...new Set(topics)].filter((id) => req.bankIds.includes(id));
}

// `used` are refs the session asks elsewhere.
function pickTopic(req, topicId, count, used = []) {
  if (!canAsk(req, topicId)) return [];
  const avoid = new Set([...recentRefs(req.state, topicId, RECENT), ...used].map((ref) => parseRef(ref)?.key));
  return pickRefs({ topicId, count, rng: req.rng, generators: req.generators, bank: req.banks.get(topicId), avoid });
}

const asItems = (refs) => refs.map((ref) => ({ ref }));

export function buildItems(req) {
  // a question can disappear from a bank, and the app must not stop on it
  const exists = (ref) => resolveQuestion(ref, req) !== null;
  switch (req.mode) {
    case "practice": return asItems(pickTopic(req, req.topicId, PRACTICE_QUESTIONS));
    case "entry": return asItems(entryTopics(req).flatMap((t) => pickTopic(req, t.topicId, t.count)));
    case "review": return asItems(dueRefs(req).filter(exists).slice(0, REVIEW_SESSION_MAX));
    case "plan": {
      const due = openBlocks(req.plan).some((block) => block.kind === "review") ? dueRefs(req).filter(exists) : [];
      const pick = (topicId, count, kind) =>
        pickTopic(req, topicId, remaining(req, { kind, topicId, count }), due);
      return planItems(req.plan.blocks, req.plan.done, { dueRefs: due, pick });
    }
    default: return [];
  }
}

// Plan blocks that can no longer be done, for example when the mistakes were repeated outside the plan.
export function emptyBlocks({ blocks, done }, items) {
  return blocks.map((_, i) => i).filter((i) => !done.includes(i) && !items.some((item) => item.block === i));
}

export function emptyMessage({ mode, topicId }) {
  if (topicId) return "Tohle téma zatím procvičit nejde.";
  if (mode === "review") return "V sešitu chyb teď nic není.";
  if (mode === "plan") return "Na dnešek hotovo ✓";
  return "Vstupní test máš hotový pro všechna dostupná témata.";
}
