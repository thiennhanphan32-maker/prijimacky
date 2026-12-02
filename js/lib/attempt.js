// One answer of a practice session: what it does to the session and to the saved progress.
import { checkAnswer } from "./answers.js";
import { answerCurrent, finishedBlocks } from "./session.js";
import { markBlockDone, recordAnswer } from "./state.js";

// An answer that cannot be read leaves the session where it is.
export function attempt(session, question, response) {
  const result = checkAnswer(question, response);
  return { result, session: result.unreadable ? session : answerCurrent(session, result.correct) };
}

// The blocks belong to `plan`. The saved one can be another: of a new day, or from a backup.
export function markBlocksDone(state, plan, indexes) {
  if (JSON.stringify(state.today?.blocks) !== JSON.stringify(plan.blocks)) return state;
  return indexes.reduce((s, i) => markBlockDone(s, plan.date, i), state);
}

// `session` is the one after the answer; `plan` only in the mode "plan".
export function recordAttempt(state, { question, result, session, plan, today }) {
  if (result.unreadable) return state;
  const { ref, topicId } = question;
  const { block } = session.items[session.index - 1];
  const review = session.mode === "review" || plan?.blocks[block]?.kind === "review";
  const next = recordAnswer(state, { ref, topicId, correct: result.correct, review }, today);
  return plan ? markBlocksDone(next, plan, finishedBlocks(session)) : next;
}
