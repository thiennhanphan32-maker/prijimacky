// What a topic looks like on the planet and in lists, and how many cities are lit.
import { STATUS_LABELS, statusCounts } from "./mastery.js";

export const KIND_LABELS = { ...STATUS_LABELS, soon: "Připravuji", paper: "Jen na papíře" };

export function topicKind(topic, status = "untested", available) {
  if (topic.paperOnly) return "paper";
  return status === "untested" && !available.has(topic.id) ? "soon" : status;
}

// The same topics as in masteryPercent: a paper-only topic is not counted.
export function cityCounts(topics, statuses) {
  const { strong, partial, weak, untested, paperOnly } = statusCounts(topics, statuses);
  return { lit: strong, half: partial, total: strong + partial + weak + untested, uncounted: paperOnly };
}

// The preposition before a spoken number (to 199): ze dvou, ze třinácti, ze čtyřiceti, ze sta, z pěti.
export function zOf(n) {
  if (n >= 100) return "ze";
  const first = n < 20 ? n % 10 : Math.floor(n / 10); // the digit of the first spoken word
  return [3, 4, 6, 7].includes(first) || n === 2 ? "ze" : "z";
}

const litPart = ({ lit, half, total }, after) => `${lit} ${zOf(total)} ${total}${after}${half > 0 ? `, ${half} napůl` : ""}`;

// One subject, after its percentage.
export const litShort = (counts) => `svítí ${litPart(counts, "")}`;

export function litText(counts) {
  const { lit, half, total, uncounted } = counts;
  if (lit === 0 && half === 0) return "Zatím nesvítí žádné město.";
  if (lit === total) return uncounted > 0 ? "Svítí všechna města, která se počítají." : "Svítí všechna města.";
  return `Svítí ${litPart(counts, " měst")}.`;
}

export const newlyLit = (topics, before, after) => topics
  .filter((t) => !t.paperOnly && after.get(t.id) === "strong" && before.get(t.id) !== "strong")
  .map((t) => t.id);
