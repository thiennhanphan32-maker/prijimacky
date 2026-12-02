import { EXAM_DATE, SECOND_EXAM_DATE } from "../config.js";

const DAY_MS = 86400000;

function utcMs(day) {
  const [y, m, d] = day.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

const pad = (n, w) => String(n).padStart(w, "0");

export function todayString(date = new Date()) {
  return `${pad(date.getFullYear(), 4)}-${pad(date.getMonth() + 1, 2)}-${pad(date.getDate(), 2)}`;
}

export function addDays(day, n) {
  const d = new Date(utcMs(day) + n * DAY_MS);
  return `${pad(d.getUTCFullYear(), 4)}-${pad(d.getUTCMonth() + 1, 2)}-${pad(d.getUTCDate(), 2)}`;
}

export function daysBetween(from, to) {
  return Math.round((utcMs(to) - utcMs(from)) / DAY_MS);
}

export function czPlural(n, [one, few, many]) {
  if (n === 1) return one;
  if (n >= 2 && n <= 4) return few;
  return many;
}

export function countdown(today, examDate = EXAM_DATE, secondDate = SECOND_EXAM_DATE) {
  const days = daysBetween(today, examDate);
  let text;
  if (days > 1) text = `za ${days} ${czPlural(days, ["den", "dny", "dní"])}`;
  else if (days === 1) text = "zítra";
  else if (days === 0) text = "dnes";
  else if (today === secondDate) text = "2. termín je dnes";
  else text = "už proběhly";
  return { days, text };
}

// The countdown for the home screen: what is big and what is under it.
export function countdownParts(today) {
  const { days, text } = countdown(today);
  if (days > 0) return { big: String(days), small: `${czPlural(days, ["den", "dny", "dní"])} do přijímaček` };
  if (days === 0) return { big: "Dnes", small: "jsou přijímačky" };
  if (today === SECOND_EXAM_DATE) return { big: "Dnes", small: "je 2. termín přijímaček" };
  return { big: "", small: `Přijímačky ${text}` };
}

export function formatDay(day) {
  const [y, m, d] = day.split("-").map(Number);
  return `${d}. ${m}. ${y}`;
}
