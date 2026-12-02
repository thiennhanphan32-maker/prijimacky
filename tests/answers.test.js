import { test } from "node:test";
import assert from "node:assert/strict";
import { parseNumber, checkAnswer, givenText, expectedText, feedbackSpeech } from "../js/lib/answers.js";
import { GENERATORS } from "../js/generators/index.js";
import { richToText } from "../js/lib/rich.js";

const M = "−";
const EN = "–";
const S = " ";

const val = (text, opts) => {
  const r = parseNumber(text, opts);
  assert.equal(r.ok, true, `${JSON.stringify(text)} should parse`);
  return r.value;
};
const reason = (text, opts) => {
  const r = parseNumber(text, opts);
  assert.equal(r.ok, false, `${JSON.stringify(text)} should fail`);
  return r.reason;
};

test("parseNumber decimals and signs", () => {
  assert.deepEqual(val("0,75"), { n: 3, d: 4 });
  assert.deepEqual(val("0.75"), { n: 3, d: 4 });
  assert.equal(parseNumber("0,75").isFraction, false);
  assert.deepEqual(val(" 12 "), { n: 12, d: 1 });
  assert.deepEqual(val(`${M}3`), { n: -3, d: 1 });
  assert.deepEqual(val(`${EN}3`), { n: -3, d: 1 });
  assert.deepEqual(val("-3"), { n: -3, d: 1 });
});

test("parseNumber thousands groups", () => {
  assert.deepEqual(val("1 200"), { n: 1200, d: 1 });
  assert.deepEqual(val(`1${S}200`), { n: 1200, d: 1 });
  assert.deepEqual(val("1 200,5"), { n: 2401, d: 2 });
  assert.equal(reason("12 34"), "format");
  assert.equal(reason("1 20"), "format");
});

test("parseNumber fractions", () => {
  const r = parseNumber("6/8");
  assert.equal(r.ok, true);
  assert.deepEqual(r.value, { n: 3, d: 4 });
  assert.deepEqual(r.raw, { n: 6, d: 8 });
  assert.equal(r.isFraction, true);
  assert.deepEqual(val("-3/4"), { n: -3, d: 4 });
  assert.equal(reason("3/-4"), "format");
  assert.equal(reason("1 1/2"), "mixed");
  assert.equal(reason("3/0"), "zero-denominator");
});

test("parseNumber bad input", () => {
  assert.equal(reason(""), "empty");
  assert.equal(reason("   "), "empty");
  for (const t of ["abc", "1,2,3", "1..2", "12 34", "3-", "--3", "1,"]) {
    assert.equal(reason(t), "format", t);
  }
  assert.equal(reason(undefined), "empty");
});

test("parseNumber percent and unit", () => {
  assert.deepEqual(val("15 %"), { n: 15, d: 1 });
  assert.deepEqual(val("250 Kč", { unit: "Kč" }), { n: 250, d: 1 });
  assert.deepEqual(val("250 kč", { unit: "Kč" }), { n: 250, d: 1 });
  assert.equal(reason("250 cm", { unit: "Kč" }), "format");
  assert.equal(reason("250 Kč"), "format");
});

const numQ = (value, form, unit) => ({
  kind: "number",
  answer: { value, form, ...(unit ? { unit } : {}) },
});

test("checkAnswer number, lowest, 3/4", () => {
  const q = numQ({ n: 3, d: 4 }, "lowest");
  assert.deepEqual(checkAnswer(q, "3/4"), { correct: true, expected: "3/4" });
  assert.deepEqual(checkAnswer(q, "6/8"), {
    correct: false,
    expected: "3/4",
    hint: "Hodnota sedí, ale zlomek ještě zkrať.",
  });
  assert.deepEqual(checkAnswer(q, "0,75"), {
    correct: false,
    expected: "3/4",
    hint: "Hodnota sedí, ale výsledek zapiš jako zlomek.",
  });
  const wrong = checkAnswer(q, "1/2");
  assert.equal(wrong.correct, false);
  assert.equal(wrong.expected, "3/4");
  assert.equal(wrong.hint, undefined);
});

test("checkAnswer number, lowest, 2", () => {
  const q = numQ({ n: 2, d: 1 }, "lowest");
  assert.equal(checkAnswer(q, "2").correct, true);
  assert.equal(checkAnswer(q, "2,0").correct, true);
  const r = checkAnswer(q, "4/2");
  assert.equal(r.correct, false);
  assert.equal(r.hint, "Hodnota sedí, ale zlomek ještě zkrať.");
});

test("checkAnswer number, any, 3/2", () => {
  const q = numQ({ n: 3, d: 2 }, "any");
  for (const t of ["1,5", "3/2", "6/4"]) assert.equal(checkAnswer(q, t).correct, true, t);
  assert.equal(checkAnswer(q, "3/2").expected, "1,5");
});

test("checkAnswer expected text per ruling R1", () => {
  assert.equal(checkAnswer(numQ({ n: 1, d: 3 }, "any"), "x").expected, "1/3");
  assert.equal(checkAnswer(numQ({ n: -7, d: 1 }, "integer"), "x").expected, `${M}7`);
  assert.equal(checkAnswer(numQ({ n: 1200, d: 1 }, "any"), "x").expected, `1${S}200`);
});

test("checkAnswer number with unit", () => {
  const q = numQ({ n: 250, d: 1 }, "any", "Kč");
  assert.deepEqual(checkAnswer(q, "250 Kč"), { correct: true, expected: "250\u00A0Kč" });
  assert.equal(checkAnswer(q, "250").correct, true);
  assert.equal(checkAnswer(numQ({ n: 15, d: 1 }, "any", "%"), "15 %").expected, "15\u00A0%");
});

test("checkAnswer unreadable input hints", () => {
  const q = numQ({ n: 3, d: 2 }, "any");
  assert.equal(checkAnswer(q, "abc").hint, "Tohle neumím přečíst jako číslo. Piš třeba 12, 0,5 nebo 3/4.");
  assert.equal(checkAnswer(q, "1 1/2").hint, "Smíšené číslo zapiš jako zlomek, třeba 3/2.");
  assert.equal(checkAnswer(q, "3/0").hint, "Jmenovatel nesmí být 0.");
  assert.equal(checkAnswer(q, "abc").correct, false);
  const empty = checkAnswer(q, "");
  assert.equal(empty.correct, false);
  assert.equal(typeof empty.hint, "string");
});

test("checkAnswer choice", () => {
  const q = { kind: "choice", choices: [["1/2"], [{ frac: [1, 3] }], ["1/4"]], correct: 1 };
  assert.deepEqual(checkAnswer(q, 1), { correct: true, expected: "1/3" });
  const r = checkAnswer(q, 0);
  assert.equal(r.correct, false);
  assert.equal(r.expected, "1/3");
});

test("checkAnswer statements", () => {
  const q = { kind: "statements", truth: [true, false, true] };
  assert.deepEqual(checkAnswer(q, [true, false, true]), {
    correct: true,
    expected: "A, N, A",
    details: [true, true, true],
  });
  assert.deepEqual(checkAnswer(q, [true, true, true]), {
    correct: false,
    expected: "A, N, A",
    details: [true, false, true],
  });
});

test("checkAnswer letter", () => {
  const q = {
    kind: "letter",
    prompt: ["b", { gap: 0 }, "k"],
    gaps: [{ options: ["í", "ý"], correct: "ý" }],
  };
  assert.deepEqual(checkAnswer(q, ["ý"]), { correct: true, expected: "býk", details: [true] });
  assert.deepEqual(checkAnswer(q, ["í"]), { correct: false, expected: "býk", details: [false] });
  assert.equal(checkAnswer(q, []).correct, false);
});

test("parseNumber: real mixed numbers vs thousands before a slash", () => {
  assert.equal(reason("1 1/2"), "mixed");
  assert.equal(reason("2 3/5"), "mixed");
  const r = parseNumber("1 200/3");
  assert.equal(r.ok, true);
  assert.deepEqual(r.value, { n: 400, d: 1 });
  assert.deepEqual(r.raw, { n: 1200, d: 3 });
  assert.equal(r.isFraction, true);
  assert.deepEqual(parseNumber(`1${S}200/3`).raw, { n: 1200, d: 3 });
  assert.deepEqual(parseNumber(`${M}1 200/3`).raw, { n: -1200, d: 3 });
});

test("givenText writes what the student answered as plain text", () => {
  assert.equal(givenText(numQ({ n: 1, d: 2 }, "any"), " 0,5 "), "0,5");
  assert.equal(givenText({ kind: "choice", choices: [["a"], [{ pow: ["x", 2] }]], correct: 0 }, 1), "x²");
  assert.equal(givenText({ kind: "statements", truth: [true, false], statements: [["a"], ["b"]] }, [true, false]), "Platí, Neplatí");
  const letter = { kind: "letter", prompt: ["b", { gap: 0 }, "k"], gaps: [{ options: ["í", "ý"], correct: "ý" }] };
  assert.equal(givenText(letter, ["í"]), "bík");
});

test("expectedText uses the words of the buttons for statements", () => {
  const q = { kind: "statements", statements: [["a"], ["b"], ["c"]], truth: [false, false, true] };
  const result = checkAnswer(q, [true, false, true]);
  assert.equal(result.expected, "N, N, A");
  assert.equal(expectedText(q, result), "Neplatí, Neplatí, Platí");
  const number = numQ({ n: 1, d: 2 }, "any");
  assert.equal(expectedText(number, checkAnswer(number, "1")), "0,5");
});

test("feedbackSpeech: sentences end with a full stop and choices are read as words", () => {
  const say = (q, response) => feedbackSpeech(q, checkAnswer(q, response));
  assert.equal(say(numQ({ n: 3, d: 4 }, "lowest"), "6/8"),
    "Tohle není správně. Správná odpověď: 3/4. Hodnota sedí, ale zlomek ještě zkrať.");
  assert.equal(say(numQ({ n: 2, d: 1 }, "any"), "2"), "Správně! Správná odpověď: 2.");
  assert.equal(say({ kind: "choice", choices: [[{ frac: [1, 2] }], ["2"]], correct: 0 }, 1),
    "Tohle není správně. Správná odpověď: 1 lomeno 2.");
  assert.equal(say({ kind: "letter", prompt: ["B", { gap: 0 }, "k."], gaps: [{ options: ["í", "ý"], correct: "ý" }] }, ["ý"]),
    "Správně! Správná odpověď: Býk.");
  assert.equal(say({ kind: "statements", statements: [["a"], ["b"]], truth: [true, false] }, [true, false]),
    "Správně! Správná odpověď: Platí, Neplatí.");
});

test("parseNumber: spaces, plus and other hyphens", () => {
  const same = [
    ["- 3", -3], ["−  3", -3], ["+3", 3], ["+ 3", 3], ["‑3", -3], ["‑ 3", -3],
    ["1 200", 1200], ["- 1 200", -1200], [" 12 ", 12],
  ];
  for (const [text, n] of same) assert.deepEqual(val(text), { n, d: 1 }, JSON.stringify(text));
  for (const text of ["3 / 4", "3 /4", "3/ 4", "+3/4", "+ 3 / 4", "6 / 8"]) assert.deepEqual(val(text), { n: 3, d: 4 }, text);
  assert.deepEqual(val("- 3 / 4"), { n: -3, d: 4 });
  assert.deepEqual(val("- 0,5"), { n: -1, d: 2 });
  for (const text of ["1 1 / 2", "+1 1/2", "- 1 1/2", "1 1/2"]) assert.equal(reason(text), "mixed", text);
  assert.deepEqual(parseNumber("1 200 / 3").raw, { n: 1200, d: 3 });
});

test("parseNumber: what is not one number stays unreadable", () => {
  const bad = [
    "5,", "5.", ",5", "+-3", "-+3", "- -3", "+", "-", "/", "3/", "/4", "3/-4", "3/ -4", "1/2/3", "3 4", "1 2 3",
    "5 + 3", "5 - 3", "2 * 3", "x", "x = 5", "x=", "1\n2", "\n-\n3", "5 minut", "5 procent", "5 korun", "5,-", "1e3", "0x10", "½",
  ];
  for (const text of bad) assert.equal(parseNumber(text).ok, false, text);
});

test("parseNumber: the words for a unit, only for that unit", () => {
  const forms = {
    min: ["36", "36 min", "36min", "36 minut", "36 minuty", "36 minuta", "36 MINUT"],
    "%": ["36", "36 %", "36%", "36 procent", "36 procenta", "36 Procent"],
    "Kč": ["36", "36 Kč", "36 korun", "36 koruna", "36 koruny", "36,-", "36,–", "36,- Kč", "36 ,-"],
  };
  for (const [unit, texts] of Object.entries(forms)) {
    for (const text of texts) assert.deepEqual(val(text, { unit }), { n: 36, d: 1 }, `${unit}: ${text}`);
    for (const [other, words] of Object.entries(forms)) {
      if (other === unit) continue;
      // a percent sign was always dropped
      for (const text of words.slice(1).filter((t) => !t.endsWith("%"))) {
        assert.equal(parseNumber(text, { unit }).ok, false, `${unit}: ${text}`);
      }
    }
  }
  assert.deepEqual(val("1 200,50 korun", { unit: "Kč" }), { n: 2401, d: 2 });
  for (const text of ["36,", "36, Kč", "korun", ",-", "36,-5", "36 minut minut", "36 korun korun"]) {
    assert.equal(parseNumber(text, { unit: "Kč" }).ok, false, text);
  }
  assert.equal(parseNumber("36 minut minut", { unit: "min" }).ok, false);
  assert.equal(parseNumber("36 hodin", { unit: "min" }).ok, false);
});

test("parseNumber: \"x =\" only for an equation with that unknown", () => {
  for (const text of ["x = 5", "x=5", "X =5", " x= 5 ", "x = +5", "x = 5", "5"]) {
    assert.deepEqual(val(text, { unknown: "x" }), { n: 5, d: 1 }, text);
  }
  assert.deepEqual(val("x = - 3 / 4", { unknown: "x" }), { n: -3, d: 4 });
  for (const text of ["y = 5", "2x = 5", "-x = 5", "x 5", "x = x = 5", "x = ", "x", "= 5", "5 = x", "x = 1 1/2", "x == 5"]) {
    assert.equal(parseNumber(text, { unknown: "x" }).ok, false, text);
  }
});

test("checkAnswer: an answer that cannot be read is marked, a wrong one is not", () => {
  const q = { kind: "number", answer: { value: { n: 3, d: 4 }, form: "lowest", unknown: "x" } };
  for (const text of ["abc", "", "1 1/2", "3/0", "5,", "y = 3/4"]) {
    const r = checkAnswer(q, text);
    assert.equal(r.unreadable, true, text);
    assert.equal(r.correct, false, text);
    assert.equal(typeof r.hint, "string", text);
  }
  for (const text of ["6/8", "0,75", "1/2", "5"]) {
    const r = checkAnswer(q, text);
    assert.equal(r.unreadable, undefined, text);
    assert.equal(r.correct, false, text);
  }
  assert.equal(checkAnswer(q, "x = 3 / 4").correct, true);
});

test("equations say what the unknown is, other questions do not", () => {
  for (const [id, { generate }] of Object.entries(GENERATORS)) {
    for (let seed = 1; seed <= 200; seed++) {
      const { kind, answer, prompt } = generate(seed);
      if (kind !== "number") continue;
      assert.equal(answer.unknown, id === "ma-rovnice" ? "x" : undefined, richToText(prompt));
    }
  }
});

// For every generated question: each spelling of a number is right exactly when its value is the answer.
test("no spelling makes a wrong value right", () => {
  for (const { generate } of Object.values(GENERATORS)) {
    for (let seed = 1; seed <= 60; seed++) {
      const q = generate(seed);
      if (q.kind !== "number") continue;
      const { value: { n, d }, unit, unknown } = q.answer;
      for (const [vn, right] of [[n, true], [n + d, false], [n - d, false], [-n, n === 0], [n * 10, n === 0], [n + 1, false]]) {
        const abs = Math.abs(vn);
        const plain = d === 1 || vn % d === 0 ? String(abs / d) : `${abs}/${d}`;
        const spaced = plain.replace("/", " / ");
        const signs = vn < 0 ? ["-", "− ", "‑"] : ["", "+", "+ "];
        const before = ["", unknown && `${unknown} = `].filter((t) => t !== undefined);
        const after = ["", ...({ min: [" minut"], "%": [" procent"], "Kč": [" korun", ",-"] }[unit] ?? [])];
        for (const b of before) for (const s of signs) for (const a of after) for (const t of [plain, spaced]) {
          assert.equal(checkAnswer(q, `${b}${s}${t}${a}`).correct, right, `${richToText(q.prompt)} ${b}${s}${t}${a}`);
        }
      }
    }
  }
});
