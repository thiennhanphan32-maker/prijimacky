import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { validateBank, bankQuestion, approvedIds } from "../js/lib/banks.js";
import { richToText } from "../js/lib/rich.js";

const bank = JSON.parse(readFileSync(new URL("../data/banks/cj-pravopis-iy.json", import.meta.url), "utf8"));
const index = JSON.parse(readFileSync(new URL("../data/banks/index.json", import.meta.url), "utf8"));

const SENTENCES = [
  "Na pastvě se pásl mohutný býk.",
  "Pes celou noc vyl na měsíc.",
  "Babička sbírá léčivé bylinky.",
  "Na pizzu dej hodně sýra.",
  "Kotě si lízalo tlapku.",
  "Po obědě začal zívat.",
  "Kluci si na hřišti hráli s míčem.",
  "V lese jsme zahlédli lišku.",
  "Vítr celou noc bil do oken.",
  "Venku bylo celý den krásně.",
  "Ve sklenici byla pitná voda.",
  "Na kopci stál starý mlýn a v lese houkal výr.",
  "Ze zahrady bylo slyšet zpěv ptáků.",
  "Přes kuchyň přeběhla myš.",
  "Po tréninku jsme se myli ve sprše a trenér nám radil, jak lépe mířit na koš.",
  "Kůň má na nohou silná kopyta.",
  "Na jaře je ve vzduchu hodně pylu z květů.",
  "Musíme ráno brzy vstávat, protože jedeme na výlet.",
  "Jak se tahle květina nazývá?",
  "Na krmítku sedí sýkora.",
];

test("index lists the bank", () => {
  assert.deepEqual(index, { banks: ["cj-pravopis-iy"] });
  assert.equal(bank.topicId, "cj-pravopis-iy");
});

test("bank is valid with 20 approved questions", () => {
  assert.deepEqual(validateBank(bank), []);
  assert.equal(bank.questions.length, 20);
  assert.equal(approvedIds(bank).length, 20);
});

test("every question is a letter question with i/y or í/ý gaps", () => {
  for (const q of bank.questions) {
    assert.equal(q.kind, "letter", q.id);
    for (const g of q.gaps) {
      const ok = JSON.stringify(g.options) === '["i","y"]' || JSON.stringify(g.options) === '["í","ý"]';
      assert.ok(ok, `${q.id}: ${JSON.stringify(g.options)}`);
    }
  }
});

test("prompts are unique and each has a rule and a solution", () => {
  const texts = bank.questions.map((q) => richToText(q.prompt));
  assert.equal(new Set(texts).size, texts.length);
  for (const q of bank.questions) {
    assert.ok(q.rule.length > 0);
    assert.deepEqual(q.solution, [[q.rule]], q.id);
  }
});

test("filled with the correct letters, the prompts give the 20 sentences", () => {
  const filled = bank.questions.map((q) => {
    const built = bankQuestion(bank, q.id);
    return richToText(built.prompt, built.gaps.map((g) => g.correct));
  });
  assert.deepEqual(filled, SENTENCES);
});
