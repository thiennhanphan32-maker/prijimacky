// App state: shape, migration and pure updates. Every function returns a new state.
import { daysBetween } from "./dates.js";
import { afterAnswer } from "./review.js";
import { topicStatus } from "./mastery.js";

export const STATE_VERSION = 1;

const MINUTES = [10, 20, 40];
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const isStr = (v) => typeof v === "string" && v.length > 0;
const isPoints = (v) => Number.isInteger(v) && v >= 0 && v <= 50;

export function emptyState() {
  return {
    version: STATE_VERSION,
    answers: [],
    review: [],
    today: null,
    settings: { minutes: 20, targetSchool: "", targetPoints: null },
    mocks: [],
    timer: null,
    reports: [],
  };
}

function validReviewItem(it) {
  return (
    isObj(it) && isStr(it.ref) && isStr(it.topicId) &&
    typeof it.due === "string" && DAY_RE.test(it.due) &&
    (it.streak === 0 || it.streak === 1 || it.streak === 2)
  );
}

function cleanSettings(base, patch) {
  const out = { ...base };
  if (!isObj(patch)) return out;
  if (MINUTES.includes(patch.minutes)) out.minutes = patch.minutes;
  if (typeof patch.targetSchool === "string") out.targetSchool = patch.targetSchool.trim().slice(0, 60);
  if (patch.targetPoints === null) out.targetPoints = null;
  else if (Number.isInteger(patch.targetPoints) && patch.targetPoints >= 0 && patch.targetPoints <= 100) {
    out.targetPoints = patch.targetPoints;
  }
  return out;
}

export function migrate(raw) {
  if (!isObj(raw) || raw.version !== STATE_VERSION) return null;
  if (!Array.isArray(raw.answers) || !Array.isArray(raw.review)) return null;
  const base = emptyState();
  return {
    version: STATE_VERSION,
    answers: raw.answers.filter(validAnswer).map(cleanAnswer),
    review: raw.review.filter(validReviewItem).map((it) => ({ ...it })),
    today: cleanToday(raw.today),
    settings: cleanSettings(base.settings, raw.settings),
    mocks: list(raw.mocks).filter(validMock).map((m) => ({ ...m })),
    timer: cleanTimer(raw.timer),
    reports: list(raw.reports).filter((r) => isObj(r) && isStr(r.ref) && isStr(r.topicId)).map(cleanReport),
  };
}

const list = (v) => (Array.isArray(v) ? v : []);
const isDay = (v) => typeof v === "string" && DAY_RE.test(v);

function validAnswer(a) {
  return isObj(a) && isStr(a.ref) && isStr(a.topicId) && typeof a.correct === "boolean" && isDay(a.day);
}

// answers saved by older versions have no mark
function cleanAnswer({ review, ...answer }) {
  return review === true ? { ...answer, review } : answer;
}

function validMock(m) {
  return isObj(m) && typeof m.testId === "string" && (m.subject === "ma" || m.subject === "cj") && isPoints(m.points) && isDay(m.day);
}

function cleanReport(r) {
  const s = (v) => (typeof v === "string" ? v : "");
  return { ref: r.ref, topicId: r.topicId, prompt: s(r.prompt), given: s(r.given), expected: s(r.expected), note: s(r.note), day: s(r.day) };
}

function cleanToday(t) {
  if (!isObj(t) || !isDay(t.date) || !Array.isArray(t.blocks) || !Array.isArray(t.done)) return null;
  if (!t.blocks.every(isObj) || !t.done.every(Number.isInteger)) return null;
  const today = { date: t.date, blocks: t.blocks.map((b) => ({ ...b })), done: t.done.slice() };
  // plans saved by older versions have no minutes
  if (MINUTES.includes(t.minutes)) today.minutes = t.minutes;
  return today;
}

function cleanTimer(t) {
  if (!isObj(t) || !isStr(t.testId) || typeof t.startedAt !== "string" || Number.isNaN(Date.parse(t.startedAt))) return null;
  return { testId: t.testId, startedAt: t.startedAt };
}

// review: the answer is from the notebook of mistakes
export function recordAnswer(state, { ref, topicId, correct, review = false }, today) {
  return {
    ...state,
    answers: [...state.answers, { ref, topicId, correct, day: today, ...(review && { review }) }],
    review: afterAnswer(state.review, { ref, topicId, correct }, today),
  };
}

export function answersByTopic(state) {
  const map = new Map();
  for (const a of state.answers) {
    if (!map.has(a.topicId)) map.set(a.topicId, []);
    map.get(a.topicId).push(a.correct);
  }
  return map;
}

// Where in the answers each topic was answered last. A topic that was never answered is not there.
export function lastAnswered(state) {
  return new Map(state.answers.map((a, i) => [a.topicId, i]));
}

// For how many days each topic had no new question; repeated mistakes do not count.
// A topic that was never answered waits since the first answer of all.
export function idleDays(state, topics, today) {
  if (state.answers.length === 0) return new Map();
  const days = new Map(state.answers.filter((a) => !a.review).map((a) => [a.topicId, a.day]));
  return new Map(topics.map((t) => [t.id, daysBetween(days.get(t.id) ?? state.answers[0].day, today)]));
}

export function statusesFrom(state, topics) {
  const by = answersByTopic(state);
  return new Map(topics.map((t) => [t.id, topicStatus(by.get(t.id) ?? [])]));
}

export function recentRefs(state, topicId, n) {
  const out = [];
  for (let i = state.answers.length - 1; i >= 0 && out.length < n; i--) {
    if (state.answers[i].topicId === topicId) out.push(state.answers[i].ref);
  }
  return out;
}

export function ensureTodayPlan(state, today, makePlan) {
  if (state.today && state.today.date === today) return state;
  const { blocks } = makePlan();
  return { ...state, today: { date: today, blocks, done: [], minutes: state.settings.minutes } };
}

// The minutes today's plan was made for. The setting may have changed since.
export function planMinutes(state) {
  return state.today?.minutes ?? state.settings.minutes;
}

export function markBlockDone(state, today, index) {
  if (!state.today || state.today.date !== today) return state;
  if (state.today.done.includes(index)) return state;
  return { ...state, today: { ...state.today, done: [...state.today.done, index] } };
}

export function setSettings(state, patch) {
  return { ...state, settings: cleanSettings(state.settings, patch) };
}

export function addMock(state, { testId, subject, points, day }) {
  if (!isPoints(points)) throw new RangeError("Body musí být celé číslo 0 až 50.");
  return { ...state, mocks: [...state.mocks, { testId, subject, points, day }] };
}

// The state may have been read again meanwhile, so the result is found by what it says.
export function removeMock(state, mock) {
  const index = state.mocks.findIndex((m) =>
    m.testId === mock.testId && m.subject === mock.subject && m.points === mock.points && m.day === mock.day);
  return index < 0 ? state : { ...state, mocks: state.mocks.filter((_, i) => i !== index) };
}

export function startTimer(state, testId, now) {
  return { ...state, timer: { testId, startedAt: now.toISOString() } };
}

// Stops the timer started at `startedAt`, so it never stops another one.
export function stopTimer(state, startedAt) {
  if (state.timer?.startedAt !== startedAt) return state;
  return { ...state, timer: null };
}

export function addReport(state, report) {
  return { ...state, reports: [...state.reports, report] };
}

export function clearReports(state) {
  return { ...state, reports: [] };
}
