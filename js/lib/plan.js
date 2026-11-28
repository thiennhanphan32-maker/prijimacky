// Daily plan: what to practise today, and which untested topics to try next.
import { PLAN_BUDGET, PLAN_BLOCK_QUESTIONS, ENTRY_QUESTIONS } from "../config.js";

const RANK = { weak: 0, untested: 1, partial: 2 };

function entryCount(answerCounts, topicId) {
  return Math.max(1, ENTRY_QUESTIONS - (answerCounts.get(topicId) ?? 0));
}

// Alternates between subjects, starting with the subject of the first candidate.
function interleave(candidates) {
  if (candidates.length === 0) return [];
  const queues = new Map();
  for (const c of candidates) {
    if (!queues.has(c.subject)) queues.set(c.subject, []);
    queues.get(c.subject).push(c);
  }
  for (const q of queues.values()) q.sort((a, b) => a.rank - b.rank || a.order - b.order);
  const best = candidates.reduce((a, b) => (b.rank - a.rank || b.order - a.order) < 0 ? b : a);
  const subjects = [best.subject, ...[...queues.keys()].filter((s) => s !== best.subject)];
  const out = [];
  let turn = 0;
  while (out.length < candidates.length) {
    for (let i = 0; i < subjects.length; i++) {
      const q = queues.get(subjects[(turn + i) % subjects.length]);
      if (q.length) {
        out.push(q.shift());
        turn = (turn + i + 1) % subjects.length;
        break;
      }
    }
  }
  return out;
}

export function buildDailyPlan({ topics, statuses, answerCounts, available, dueCount, minutes }) {
  const budget = PLAN_BUDGET[minutes] ?? 12;
  let review = dueCount > 0 ? Math.min(dueCount, Math.ceil(budget / 2)) : 0;
  let left = budget - review;

  const open = [];
  const strong = [];
  topics.forEach((t, order) => {
    if (t.paperOnly || !available.has(t.id)) return;
    const status = statuses.get(t.id) ?? "untested";
    const base = { topicId: t.id, subject: t.subject, order };
    if (status === "strong") strong.push({ ...base, rank: 3, kind: "practice", count: PLAN_BLOCK_QUESTIONS });
    else if (status === "untested") open.push({ ...base, rank: RANK.untested, kind: "entry", count: entryCount(answerCounts, t.id) });
    else open.push({ ...base, rank: RANK[status], kind: "practice", count: PLAN_BLOCK_QUESTIONS });
  });

  const blocks = [];
  for (const c of [...interleave(open), ...interleave(strong)]) {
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
