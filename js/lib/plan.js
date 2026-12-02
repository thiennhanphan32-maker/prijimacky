// Daily plan: what to practise today, and which untested topics to try next.
import { PLAN_BUDGET, PLAN_BLOCK_QUESTIONS, ENTRY_QUESTIONS } from "../config.js";

// A strong topic fills the rest of the plan. An overdue one, whatever its status, comes first.
const RANK = { overdue: -1, weak: 0, untested: 1, partial: 2, strong: 3 };

// A topic is overdue when nothing was asked from it for this many days per topic in the plan.
// Twice the number of topics keeps at least half of the plan for the weakest ones.
const OVERDUE_DAYS_PER_TOPIC = 2;

function entryCount(answerCounts, topicId) {
  return Math.max(1, ENTRY_QUESTIONS - (answerCounts.get(topicId) ?? 0));
}

const byPriority = (a, b) => a.rank - b.rank || a.last - b.last || a.order - b.order;

// Alternates between subjects. Starts with the subject of the first candidate, or with another one than `after`.
function interleave(candidates, after) {
  const sorted = [...candidates].sort(byPriority);
  const queues = new Map();
  for (const c of sorted) {
    if (!queues.has(c.subject)) queues.set(c.subject, []);
    queues.get(c.subject).push(c);
  }
  const subjects = [...queues.keys()];
  const out = [];
  let turn = after === subjects[0] ? 1 : 0;
  while (out.length < sorted.length) {
    const q = queues.get(subjects[turn % subjects.length]);
    if (q.length) out.push(q.shift());
    turn++;
  }
  return out;
}

function reviewCount(dueCount, budget) {
  const share = dueCount > budget ? Math.floor(budget * 0.75) : Math.ceil(budget / 2);
  return Math.min(dueCount, share);
}

// lastAnswered: topic id -> position of its last answer. Equally weak topics take turns by it.
// idleDays: topic id -> days since its last new question.
export function buildDailyPlan({
  topics, statuses, answerCounts, lastAnswered = new Map(), idleDays = new Map(), available, dueCount, minutes,
}) {
  const budget = PLAN_BUDGET[minutes] ?? 12;
  let review = reviewCount(dueCount, budget);
  let left = budget - review;

  const usable = topics.filter((t) => !t.paperOnly && available.has(t.id));
  const overdueAfter = usable.length * OVERDUE_DAYS_PER_TOPIC;
  const candidates = usable.map((t, order) => {
    const status = statuses.get(t.id) ?? "untested";
    const overdue = (idleDays.get(t.id) ?? 0) >= overdueAfter;
    return {
      topicId: t.id,
      subject: t.subject,
      order,
      last: lastAnswered.get(t.id) ?? -1,
      rank: overdue ? RANK.overdue : RANK[status],
      ...(status === "untested"
        ? { kind: "entry", count: entryCount(answerCounts, t.id) }
        : { kind: "practice", count: PLAN_BLOCK_QUESTIONS }),
    };
  });

  const first = interleave(candidates.filter((c) => c.rank < RANK.strong));
  const filler = interleave(candidates.filter((c) => c.rank === RANK.strong), first.at(-1)?.subject);
  const blocks = [];
  for (const c of [...first, ...filler]) {
    if (left <= 0) break;
    const count = Math.min(c.count, left);
    blocks.push({ kind: c.kind, topicId: c.topicId, subject: c.subject, count });
    left -= count;
  }

  if (left > 0 && dueCount > review) {
    review += Math.min(dueCount - review, left);
  }
  if (review > 0) blocks.unshift({ kind: "review", count: review });

  return { blocks, total: blocks.reduce((s, b) => s + b.count, 0) };
}

export function nextEntryTopics({ topics, statuses, available, answerCounts, max }) {
  const out = [];
  for (const t of topics) {
    if (out.length >= max) break;
    if (t.paperOnly || !available.has(t.id)) continue;
    if ((statuses.get(t.id) ?? "untested") !== "untested") continue;
    out.push({ topicId: t.id, count: entryCount(answerCounts, t.id) });
  }
  return out;
}
