import assert from "node:assert/strict";
import { validateQuestion } from "../../js/lib/question.js";
import { richToText } from "../../js/lib/rich.js";
import { buildQuestion } from "../../js/lib/resolve.js";

export function assertValidQuestion(q) {
  const errors = validateQuestion(q);
  const prompt = q && Array.isArray(q.prompt) ? richToText(q.prompt) : "";
  const label = q && typeof q === "object" ? `${q.ref}: ${prompt}` : String(q);
  assert.deepEqual(errors, [], `${label}\n${errors.join("\n")}`);
}

export function forSeeds(generators, topicId, n, fn) {
  for (let seed = 1; seed <= n; seed++) fn(buildQuestion(generators, topicId, seed), seed);
}
