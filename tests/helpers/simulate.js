// A student who does the whole daily plan every day, through the real code (not a test file).
import { readFileSync } from "node:fs";
import { GENERATORS } from "../../js/generators/index.js";
import { addDays } from "../../js/lib/dates.js";
import { createRng } from "../../js/lib/rng.js";
import { answerCurrent, createSession, finishedBlocks } from "../../js/lib/session.js";
import { buildItems, emptyBlocks } from "../../js/lib/start.js";
import { emptyState, markBlockDone, recordAnswer, setSettings } from "../../js/lib/state.js";
import { parseRef } from "../../js/lib/refs.js";
import { withTodayPlan } from "../../js/lib/today.js";
import { indexTopics } from "../../js/lib/topics.js";

const json = (path) => JSON.parse(readFileSync(new URL(`../../${path}`, import.meta.url), "utf8"));
const index = indexTopics(json("data/topics.json"));
const bankIds = json("data/banks/index.json").banks;
const banks = new Map(bankIds.map((id) => [id, json(`data/banks/${id}.json`)]));
const available = new Set([...Object.keys(GENERATORS), ...bankIds]);

export const TOPICS = index.topics.filter((t) => available.has(t.id) && !t.paperOnly).map((t) => t.id);

// Returns, per topic, the days (0, 1, …) with a question, and with a plan block of its own.
// `accuracy` is a number or topicId => number.
export function simulate({ days, accuracy, minutes = 20, seed = 1, start = "2026-12-02" }) {
  const rng = createRng(seed);
  const chance = typeof accuracy === "number" ? () => accuracy : accuracy;
  let state = setSettings(emptyState(), { minutes });
  const asked = new Map(TOPICS.map((id) => [id, []]));
  const planned = new Map(TOPICS.map((id) => [id, []]));
  const note = (map, id, day) => map.get(id).at(-1) !== day && map.get(id).push(day);
  for (let day = 0; day < days; day++) {
    const today = addDays(start, day);
    state = withTodayPlan(state, { today, topics: index.topics, available, mistakes: state.review });
    const plan = state.today;
    const req = { mode: "plan", state, today, plan, index, available, bankIds, banks, generators: GENERATORS, rng };
    const items = buildItems(req);
    for (const i of emptyBlocks(plan, items)) state = markBlockDone(state, today, i);
    let session = createSession(items, "plan");
    for (const { ref, block } of items) {
      const { topicId } = parseRef(ref);
      const correct = rng() < chance(topicId);
      session = answerCurrent(session, correct);
      state = recordAnswer(state, { ref, topicId, correct, review: plan.blocks[block].kind === "review" }, today);
      for (const i of finishedBlocks(session)) state = markBlockDone(state, today, i);
      note(asked, topicId, day);
      if (plan.blocks[block].kind !== "review") note(planned, topicId, day);
    }
  }
  return { state, asked, planned };
}

// The longest run of days without the topic, counting the start and the end.
export function longestGap(dayList, days) {
  let last = -1;
  let gap = 0;
  for (const day of [...dayList, days]) {
    gap = Math.max(gap, day - last - 1);
    last = day;
  }
  return gap;
}
