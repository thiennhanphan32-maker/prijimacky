import { test } from "node:test";
import assert from "node:assert/strict";
import { todayString, addDays, daysBetween, czPlural, countdown, countdownParts, formatDay } from "../js/lib/dates.js";

test("todayString uses local calendar fields around midnight", () => {
  assert.equal(todayString(new Date(2027, 2, 28, 23, 30)), "2027-03-28");
  assert.equal(todayString(new Date(2027, 2, 29, 0, 30)), "2027-03-29");
});

test("addDays across DST change, year and leap day", () => {
  assert.equal(addDays("2027-03-27", 1), "2027-03-28");
  assert.equal(addDays("2027-03-28", 1), "2027-03-29");
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(addDays("2027-01-01", -1), "2026-12-31");
  assert.equal(addDays("2028-02-28", 1), "2028-02-29");
});

test("daysBetween", () => {
  assert.equal(daysBetween("2026-11-28", "2027-04-12"), 135);
  assert.equal(daysBetween("2027-03-28", "2027-03-28"), 0);
  assert.equal(daysBetween("2027-04-13", "2027-04-12"), -1);
  assert.equal(daysBetween("2027-03-27", "2027-03-29"), 2);
});

test("czPlural", () => {
  const w = ["den", "dny", "dní"];
  assert.equal(czPlural(1, w), "den");
  assert.equal(czPlural(2, w), "dny");
  assert.equal(czPlural(4, w), "dny");
  for (const n of [5, 0, 21, 22]) assert.equal(czPlural(n, w), "dní", String(n));
});

test("countdown", () => {
  assert.deepEqual(countdown("2026-11-28"), { days: 135, text: "za 135 dní" });
  assert.equal(countdown("2027-04-10").text, "za 2 dny");
  assert.equal(countdown("2027-04-11").text, "zítra");
  assert.equal(countdown("2027-04-12").text, "dnes");
  assert.deepEqual(countdown("2027-04-13"), { days: -1, text: "2. termín je dnes" });
  assert.equal(countdown("2027-04-14").text, "už proběhly");
  assert.equal(countdown("2027-04-04", "2027-04-03", "2027-04-05").text, "už proběhly");
  assert.equal(countdown("2027-04-01", "2027-04-03").text, "za 2 dny");
});

test("formatDay: Czech date that does not wrap", () => {
  assert.equal(formatDay("2026-12-05"), "5. 12. 2026");
});

test("countdown of the home screen", () => {
  assert.deepEqual(countdownParts("2026-12-02"), { big: "131", small: "dní do přijímaček" });
  assert.deepEqual(countdownParts("2027-04-10"), { big: "2", small: "dny do přijímaček" });
  assert.deepEqual(countdownParts("2027-04-11"), { big: "1", small: "den do přijímaček" });
  assert.deepEqual(countdownParts("2027-04-12"), { big: "Dnes", small: "jsou přijímačky" });
  assert.deepEqual(countdownParts("2027-04-13"), { big: "Dnes", small: "je 2. termín přijímaček" });
  assert.deepEqual(countdownParts("2027-04-14"), { big: "", small: "Přijímačky už proběhly" });
});
