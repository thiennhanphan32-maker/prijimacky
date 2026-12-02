import { addDays } from "./dates.js";

const INTERVALS = [3, 7];

export function afterAnswer(queue, { ref, topicId, correct }, today) {
  const existing = queue.find((it) => it.ref === ref);
  if (!correct) {
    const fresh = { ref, topicId, due: addDays(today, 1), streak: 0 };
    return existing ? queue.map((it) => (it === existing ? fresh : it)) : [...queue, fresh];
  }
  // practised again before its day: the question still comes back when planned
  if (!existing || existing.due > today) return queue.slice();
  if (existing.streak >= 2) return queue.filter((it) => it !== existing);
  const next = { ...existing, due: addDays(today, INTERVALS[existing.streak]), streak: existing.streak + 1 };
  return queue.map((it) => (it === existing ? next : it));
}

export function dueItems(queue, today) {
  return queue
    .filter((it) => it.due <= today)
    .sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : a.ref < b.ref ? -1 : a.ref > b.ref ? 1 : 0));
}

// How many questions come back on each later day.
export function upcomingDays(queue, today) {
  const counts = new Map();
  for (const it of queue) if (it.due > today) counts.set(it.due, (counts.get(it.due) ?? 0) + 1);
  return [...counts].sort(([a], [b]) => (a < b ? -1 : 1)).map(([day, count]) => ({ day, count }));
}
