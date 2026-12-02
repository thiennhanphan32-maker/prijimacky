// Today's plan from the saved progress: made once a day, then kept.
import { buildDailyPlan } from "./plan.js";
import { dueItems } from "./review.js";
import { answersByTopic, ensureTodayPlan, idleDays, lastAnswered, statusesFrom } from "./state.js";

// `mistakes` is the notebook without questions that no longer exist.
export function withTodayPlan(state, { today, topics, available, mistakes }) {
  return ensureTodayPlan(state, today, () =>
    buildDailyPlan({
      topics,
      statuses: statusesFrom(state, topics),
      answerCounts: new Map([...answersByTopic(state)].map(([id, results]) => [id, results.length])),
      lastAnswered: lastAnswered(state),
      idleDays: idleDays(state, topics, today),
      available,
      dueCount: dueItems(mistakes, today).length,
      minutes: state.settings.minutes,
    }));
}
