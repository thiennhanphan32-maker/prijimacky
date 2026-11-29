import { test } from "node:test";
import assert from "node:assert/strict";
import { formatBankForReview } from "../tools/print-bank.mjs";
import { letterQuestion } from "./helpers/fakes.js";

const bank = {
  topicId: "cj-fake",
  questions: [
    letterQuestion("ab-001", {
      rule: "Býk je vyjmenované slovo po b.",
      prompt: ["mohutný b", { gap: 0 }, "k"],
      gaps: [{ options: ["í", "ý"], correct: "ý" }],
    }),
    letterQuestion("ab-002", {
      rule: "Mlýn a výr.",
      prompt: ["ml", { gap: 0 }, "n a v", { gap: 1 }, "r"],
      gaps: [
        { options: ["í", "ý"], correct: "ý" },
        { options: ["í", "ý"], correct: "ý" },
      ],
    }),
  ],
};

test("blind output hides answers and rules", () => {
  const out = formatBankForReview(bank, { blind: true }).split("\n");
  assert.equal(out[0], "ab-001  mohutný b_k  [í / ý]");
  assert.equal(out[1], "ab-002  ml_n a v_r  [í / ý] [í / ý]");
  const all = out.join("\n");
  assert.ok(!all.includes("→"));
  assert.ok(!all.includes("býk"));
  assert.ok(!all.includes("Býk"));
});

test("non-blind output has answers and rule", () => {
  const out = formatBankForReview(bank, { blind: false }).split("\n");
  assert.equal(out[0], "ab-001  mohutný b_k  [í / ý]  → ý  | Býk je vyjmenované slovo po b.");
  assert.equal(out[1], "ab-002  ml_n a v_r  [í / ý] [í / ý]  → ý, ý  | Mlýn a výr.");
});

test("importing the tool does not run the CLI", () => {
  assert.equal(typeof formatBankForReview, "function");
});
