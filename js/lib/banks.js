import { validateQuestion } from "./question.js";
import { makeRef } from "./refs.js";

const ID = /^[a-z]+-\d{3}$/;
const STATUSES = ["approved", "draft"];
const META = ["id", "status", "rule"];

export const approvedIds = (bank) => bank.questions.filter((q) => q.status === "approved").map((q) => q.id);

export function bankQuestion(bank, id) {
  const src = bank.questions.find((q) => q.id === id && q.status === "approved");
  if (!src) return null;
  const q = {};
  for (const [k, v] of Object.entries(src)) if (!META.includes(k) && v !== undefined) q[k] = v;
  return { ...q, ref: makeRef("b", bank.topicId, src.id), topicId: bank.topicId };
}

export function validateBank(bank) {
  if (bank === null || typeof bank !== "object" || typeof bank.topicId !== "string" || !Array.isArray(bank.questions)) {
    return ["bank: needs topicId and questions"];
  }
  const errors = [];
  const seen = new Set();
  bank.questions.forEach((q, i) => {
    const id = q && q.id;
    const at = `questions[${i}] (${id})`;
    if (typeof id !== "string" || !ID.test(id)) errors.push(`${at}: id must look like ab-001`);
    else if (seen.has(id)) errors.push(`${at}: duplicate id`);
    else seen.add(id);
    if (!q || !STATUSES.includes(q.status)) return errors.push(`${at}: status must be approved or draft`);
    if (q.status !== "approved") return;
    if (typeof q.rule !== "string" || q.rule.trim() === "") errors.push(`${at}: approved question needs a rule`);
    const built = bankQuestion({ topicId: bank.topicId, questions: [q] }, id);
    if (!built) return errors.push(`${at}: cannot be built`);
    errors.push(...validateQuestion(built).map((e) => `${at}: ${e}`));
  });
  return errors;
}
