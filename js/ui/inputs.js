// Answer inputs, one per question kind. Each has the same interface:
// { element, response(), complete(), lock(), showResult(result) }
// The number input can also show an `error` (why the answer cannot be read) and has clearError().
//
// `value` is a response given earlier: the screen is redrawn when the state changes, and an answer must survive it.
// Elements have fixed ids, so the app can give the focus back after a redraw.
import { h, icon } from "./dom.js";
import { renderRich } from "./rich.js";
import { TRUTH_WORDS } from "../lib/answers.js";
import { ERASE, KEYS, eraseText, insertText } from "../lib/keypad.js";

const MAX_LENGTH = 30;

const answerTag = (ok, text) => h("span", { class: ok ? "tag tag-right" : "tag tag-wrong" },
  icon(ok ? "check" : "cross"), text);

function keypad(field, onChange) {
  const press = (key) => {
    const { selectionStart: start, selectionEnd: end } = field;
    const next = key === ERASE ? eraseText(field.value, start, end) : insertText(field.value, start, end, key);
    if (next.value.length > MAX_LENGTH) return;
    field.value = next.value;
    field.setSelectionRange(next.caret, next.caret);
    onChange();
  };
  return h("div", {
    class: "keypad", role: "group", "aria-label": "Číselná klávesnice",
    // tapping a key must not take the focus and the caret from the field
    onmousedown: (event) => event.preventDefault(),
  }, KEYS.map((key) => h("button", {
    type: "button", class: "key", "aria-label": key.label, onclick: () => press(key.text),
  }, key.text === ERASE ? icon("erase") : key.text)));
}

function numberInput(question, { onChange, value = "", error = null }) {
  const { form, unit } = question.answer;
  const touch = matchMedia("(pointer: coarse)").matches;
  const hint = form === "lowest" && h("p", { id: "answer-hint", class: "muted" }, "Zlomek piš jako 3/4.");
  const described = ["session-prompt", unit && "answer-unit", hint && "answer-hint"].filter(Boolean).join(" ");
  // the hint is said by the live region, so it is not an alert here
  const problem = error && h("p", { id: "answer-error", class: "error" }, error);
  const field = h("input", {
    id: "answer", type: "text", class: "input answer-field", maxlength: String(MAX_LENGTH), inputmode: touch && "none",
    autocomplete: "off", autocapitalize: "off", spellcheck: "false", enterkeyhint: "done",
    "aria-describedby": problem ? `${described} answer-error` : described, "aria-invalid": problem && "true", oninput: onChange,
  });
  field.value = value;
  const keys = touch ? keypad(field, onChange) : null;
  return {
    element: h("div", { class: "answer" },
      h("div", { class: "answer-head" }, h("label", { for: "answer" }, "Odpověď"), hint),
      h("div", { class: "answer-line" }, field, unit && h("span", { id: "answer-unit" }, unit)),
      problem,
      keys),
    response: () => field.value,
    complete: () => field.value.trim() !== "",
    clearError() {
      problem?.remove();
      field.removeAttribute("aria-invalid");
      field.setAttribute("aria-describedby", described);
    },
    lock() {
      field.readOnly = true;
      keys?.remove();
    },
    showResult(result) {
      field.classList.add(result.correct ? "is-right" : "is-wrong");
      if (!result.correct) field.setAttribute("aria-invalid", "true");
    },
  };
}

function choiceInput(question, { onChange, value }) {
  let chosen = value;
  const options = question.choices.map((choice, i) => h("button", {
    type: "button", id: `option-${i}`, class: "option", role: "radio", onclick: () => choose(i),
  }, h("span", { class: "option-text" }, renderRich(choice))));
  const update = () => options.forEach((option, i) => {
    option.setAttribute("aria-checked", String(i === chosen));
    option.tabIndex = i === (chosen ?? 0) ? 0 : -1;
  });
  function choose(i) {
    chosen = i;
    update();
    onChange();
  }
  const onkeydown = (event) => {
    if (event.ctrlKey || event.altKey || event.metaKey) return;
    const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const i = (options.indexOf(event.target.closest(".option")) + step + options.length) % options.length;
    choose(i);
    options[i].focus();
  };
  update();
  return {
    element: h("div", { class: "options", role: "radiogroup", "aria-labelledby": "session-prompt", onkeydown }, options),
    response: () => chosen,
    complete: () => chosen !== undefined,
    lock: () => options.forEach((option) => (option.disabled = true)),
    showResult() {
      if (chosen !== question.correct) {
        options[chosen].classList.add("is-wrong");
        options[chosen].append(answerTag(false, "tvoje odpověď"));
      }
      options[question.correct].classList.add("is-right");
      options[question.correct].append(answerTag(true, "správná odpověď"));
    },
  };
}

// Several groups of buttons with one choice in each, used for statements and letter gaps.
// rows: [{ id, label, options: [{ id, value, text }], correct }]
function groupsInput(rows, { onChange, value }) {
  const chosen = rows.map((_, i) => value?.[i]);
  const drawn = rows.map((row, i) => {
    const buttons = row.options.map((option) => h("button", {
      type: "button", id: option.id, class: "option option-small",
      onclick: () => {
        chosen[i] = option.value;
        update();
        onChange();
      },
    }, option.text));
    const labelId = `${row.id}-label`;
    const element = h("div", { class: "answer-row", role: "group", "aria-labelledby": labelId },
      h("p", { id: labelId, class: "rich" }, row.label),
      h("div", { class: "answer-row-buttons" }, buttons));
    return { row, buttons, element };
  });
  const update = () => drawn.forEach(({ row, buttons }, i) => buttons.forEach((button, j) =>
    button.setAttribute("aria-pressed", String(row.options[j].value === chosen[i]))));
  update();
  return {
    element: h("div", { class: "answer" }, drawn.map((d) => d.element)),
    response: () => chosen.slice(),
    complete: () => chosen.every((v) => v !== undefined),
    lock: () => drawn.forEach(({ buttons }) => buttons.forEach((button) => (button.disabled = true))),
    showResult({ details }) {
      drawn.forEach(({ row, buttons, element }, i) => {
        const ok = details[i];
        const right = row.options.find((option) => option.value === row.correct);
        buttons.forEach((button, j) => {
          if (row.options[j] === right) button.classList.add("is-right");
          else if (row.options[j].value === chosen[i]) button.classList.add("is-wrong");
        });
        element.append(h("p", null, answerTag(ok, ok ? "správně" : `správně je: ${right.text}`)));
      });
    },
  };
}

const statementsInput = (question, options) => groupsInput(question.statements.map((statement, i) => ({
  id: `statement-${i}`,
  label: renderRich(statement),
  options: [
    { id: `statement-${i}-yes`, value: true, text: TRUTH_WORDS.true },
    { id: `statement-${i}-no`, value: false, text: TRUTH_WORDS.false },
  ],
  correct: question.truth[i],
})), options);

const letterInput = (question, options) => groupsInput(question.gaps.map((gap, i) => ({
  id: `gap-${i}`,
  label: `Mezera ${i + 1}`,
  options: gap.options.map((text, j) => ({ id: `gap-${i}-${j}`, value: text, text })),
  correct: gap.correct,
})), options);

const INPUTS = { number: numberInput, choice: choiceInput, statements: statementsInput, letter: letterInput };

export const createInput = (question, options) => INPUTS[question.kind](question, options);
