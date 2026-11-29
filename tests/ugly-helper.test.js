import { test } from "node:test";
import assert from "node:assert/strict";
import { BAD_STEP } from "./helpers/ugly.js";
import { GENERATORS } from "../js/generators/index.js";
import { forSeeds } from "./helpers/questions.js";
import { richToText } from "../js/lib/rich.js";

test("BAD_STEP rejects an operator followed by a bare negative number", () => {
  for (const bad of ["2 · −3", "4 + −5", "4 − −5", "10 : −5"]) assert.match(bad, BAD_STEP, bad);
});

test("BAD_STEP allows a punctuation colon and parenthesised negatives", () => {
  for (const ok of ["Výsledek: −8", "Sečti: −5x = 5.", "5 : (−5) = −1", "2 · (−3)", "x = −8", "−6 · 4 = −24"]) {
    assert.doesNotMatch(ok, BAD_STEP, ok);
  }
});

test("punctuation: every step ends with a period, a Výsledek step does not (a choice keeps its own)", () => {
  for (const topic of ["ma-rovnice", "ma-vyrazy", "ma-delitelnost"]) {
    forSeeds(GENERATORS, topic, 400, (q, seed) => {
      q.solution.forEach((step, i) => {
        const text = richToText(step);
        const why = `${topic} seed ${seed}: ${text}`;
        if (text.includes("Výsledek:")) {
          const own = q.kind === "choice" && q.choices.some((c) => text.endsWith(richToText(c)));
          if (!own) assert.doesNotMatch(text, /\.$/, why);
          assert.equal(i, q.solution.length - 1, why);
        } else assert.match(text, /\.$/, why);
      });
    });
  }
});
