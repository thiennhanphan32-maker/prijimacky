import { addDays } from "./dates.js";

const INTERVALS = [3, 7];

export function afterAnswer(queue, { ref, topicId, correct }, today) {
  const existing = queue.find((it) => it.ref === ref);
  if (!correct) {
    const fresh = { ref, topicId, due: addDays(today, 1), streak: 0 };
    return existing ? queue.map((it) => (it === existing ? fresh : it)) : [...queue, fresh];
  }
  if (!existing) return queue.slice();
  if (existing.streak >= 2) return queue.filter((it) => it !== existing);
  const next = { ...existing, due: addDays(today, INTERVALS[existing.streak]), streak: existing.streak + 1 };
  return queue.map((it) => (it === existing ? next : it));
}

export function dueItems(queue, today) {
  return queue
    .filter((it) => it.due <= today)
    .sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : a.ref < b.ref ? -1 : a.ref > b.ref ? 1 : 0));
}
