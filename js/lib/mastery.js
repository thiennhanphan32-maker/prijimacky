// Topic status from the last answers, and the overall "Zvládnuto" percentage.

export const STATUS_LABELS = {
  untested: "Nezkoušeno",
  weak: "Neumím",
  partial: "Trochu",
  strong: "Umím",
};

const WINDOW = 6;
const MIN_RESULTS = 3;

export function topicStatus(results) {
  const last = results.slice(-WINDOW);
  const n = last.length;
  if (n < MIN_RESULTS) return "untested";
  const right = last.filter(Boolean).length;
  if (right * 5 >= n * 4) return "strong"; // ratio >= 0.8
  if (right * 5 <= n) return "weak"; // ratio <= 0.2
  return "partial";
}

const POINTS = { strong: 1, partial: 0.5, weak: 0, untested: 0 };

export function masteryPercent(topics, statuses) {
  const counted = topics.filter((t) => !t.paperOnly);
  if (counted.length === 0) return 0;
  let sum = 0;
  for (const t of counted) sum += POINTS[statuses.get(t.id) ?? "untested"] ?? 0;
  return Math.round((sum * 100) / counted.length);
}

export function statusCounts(topics, statuses) {
  const counts = { strong: 0, partial: 0, weak: 0, untested: 0, paperOnly: 0 };
  for (const t of topics) counts[t.paperOnly ? "paperOnly" : statuses.get(t.id) ?? "untested"]++;
  return counts;
}
