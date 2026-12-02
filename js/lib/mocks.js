// Mock exams: results over time, the timer and the points form.
import { MAX_POINTS, SUBJECT_NAMES } from "../config.js";
import { czPlural, daysBetween, todayString } from "./dates.js";

export const pointsText = (n) => `${n} ${czPlural(n, ["bod", "body", "bodů"])}`;

const byDay = (a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0);

export function mockSeries(mocks, subject) {
  return mocks.filter((m) => m.subject === subject).sort(byDay).map(({ day, points }) => ({ day, points }));
}

export function mockSummary(mocks, subject) {
  const points = mockSeries(mocks, subject).map((m) => m.points);
  if (points.length === 0) return null;
  return `${SUBJECT_NAMES[subject]}: naposledy ${pointsText(points.at(-1))}, nejlépe ${Math.max(...points)}.`;
}

// A clock moved back never gives more than the whole exam.
export function remainingSeconds(startedAtIso, minutes, now) {
  const total = minutes * 60;
  const left = Math.ceil(total - (now.getTime() - Date.parse(startedAtIso)) / 1000);
  return Math.min(total, Math.max(0, left));
}

export function clockText(seconds) {
  const two = (n) => String(n).padStart(2, "0");
  return `${two(Math.floor(seconds / 60))}:${two(seconds % 60)}`;
}

// The result belongs to the day the test was started, also when it ends after midnight.
export const mockDay = (startedAtIso) => todayString(new Date(startedAtIso));

export function validatePoints(text, max = MAX_POINTS) {
  const trimmed = text.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const n = Number(trimmed);
  return n <= max ? n : null;
}

// Both subjects share the days axis. All on one day: in the middle.
export function chartPoints(mocks, subject, { left, top, width, height }) {
  const days = mocks.map((m) => m.day).sort();
  const span = days.length ? daysBetween(days[0], days.at(-1)) : 0;
  return mockSeries(mocks, subject).map(({ day, points }) => ({
    x: left + (span === 0 ? 0.5 : daysBetween(days[0], day) / span) * width,
    y: top + (1 - points / MAX_POINTS) * height,
  }));
}
