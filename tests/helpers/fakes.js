// Shared fixtures for the question-source tests (not a test file).
export const fakeGenerators = {
  "ma-fake": {
    generate(seed) {
      return {
        kind: "number",
        prompt: [`Kolik je ${seed} + 1?`],
        answer: { value: { n: seed + 1, d: 1 }, form: "integer" },
        solution: [[`${seed} + 1 = ${seed + 1}`]],
      };
    },
  },
};

export const letterQuestion = (id, extra = {}) => ({
  id,
  status: "approved",
  rule: "Pravidlo",
  kind: "letter",
  prompt: ["V", { gap: 0 }, "t"],
  gaps: [{ options: ["i", "y"], correct: "i" }],
  solution: [["Pravidlo"]],
  ...extra,
});

// 5 approved questions ab-001..ab-005 and 1 draft ab-006 without a rule.
export const fakeBank = () => ({
  topicId: "cj-fake",
  questions: [1, 2, 3, 4, 5]
    .map((i) => letterQuestion(`ab-00${i}`))
    .concat([letterQuestion("ab-006", { status: "draft", rule: undefined })]),
});
