// What a topic looks like on the planet and in lists, and how many cities are lit.
import { STATUS_LABELS, statusCounts } from "./mastery.js";

export const KIND_LABELS = { ...STATUS_LABELS, soon: "Připravuji", paper: "Jen na papíře" };

export function topicKind(topic, status = "untested", available) {
  if (topic.paperOnly) return "paper";
  return status === "untested" && !available.has(topic.id) ? "soon" : status;
}

// The same topics as in masteryPercent: a paper-only topic is not counted.
export function cityCounts(topics, statuses) {
  const { strong, partial, weak, untested } = statusCounts(topics, statuses);
  return { lit: strong, half: partial, total: strong + partial + weak + untested };
}

// The preposition before a spoken number: ze dvou, ze čtyřiceti, z pěti.
export function zOf(n) {
  if (n >= 20) return [4, 6, 7].includes(Math.floor(n / 10)) || n === 100 ? "ze" : "z";
  return [2, 3, 4, 6, 7, 14, 16, 17].includes(n) ? "ze" : "z";
}

export function litText({ lit, half, total }) {
  if (lit === 0 && half === 0) return "Zatím nesvítí žádné město.";
  if (lit === total) return "Svítí všechna města.";
  return `Svítí ${lit} ${zOf(total)} ${total} měst${half > 0 ? `, ${half} napůl` : ""}.`;
}

export const newlyLit = (topics, before, after) => topics
  .filter((t) => !t.paperOnly && after.get(t.id) === "strong" && before.get(t.id) !== "strong")
  .map((t) => t.id);
