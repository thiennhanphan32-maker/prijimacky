// Practice screen. The session lives in `run`, not in the page: every state change redraws the whole screen.
import { announce, h, promptDialog } from "../dom.js";
import { createInput } from "../inputs.js";
import { renderRich } from "../rich.js";
import { GENERATORS } from "../../generators/index.js";
import { checkAnswer, givenText } from "../../lib/answers.js";
import { resolveQuestion } from "../../lib/resolve.js";
import { richToText } from "../../lib/rich.js";
import { createRng, randomSeed } from "../../lib/rng.js";
import { answerCurrent, createSession, currentItem, finishedBlocks, isFinished, summarize } from "../../lib/session.js";
import { banksNeeded, buildItems, emptyBlocks, emptyMessage } from "../../lib/start.js";
import { addReport, markBlockDone, recordAnswer, statusesFrom } from "../../lib/state.js";
import { todayPlan } from "./home.js";
import { statusChip } from "./map.js";

// A second tap of a double tap must not skip the feedback.
const NEXT_DELAY = 400;

// { route, status: "loading" | "error" | "empty" | "question" | "end", session, question, response, result, ... }
let run = null;

export function render(ctx, route) {
  if (!run) {
    run = { route, ctx, status: "loading" };
    prepare(run);
  }
  return SCREENS[run.status](run);
}

// The app calls this before it shows another screen (or the same one from the start).
export function leave() {
  run = null;
  announce("");
}

async function prepare(r) {
  const { ctx, route } = r;
  // Wait even when nothing has to load: the app is drawing the screen right now.
  await Promise.resolve();
  if (run !== r) return;
  try {
    const plan = route.mode === "plan" ? todayPlan(ctx) : null;
    const today = ctx.today();
    const request = {
      mode: route.mode,
      topicId: route.topicId,
      state: ctx.getState(),
      today,
      index: ctx.catalog.index,
      available: ctx.available,
      bankIds: ctx.catalog.bankIds,
      plan,
      generators: GENERATORS,
      banks: ctx.banks,
      rng: createRng(randomSeed()),
    };
    await Promise.all(banksNeeded(request).map((id) => ctx.loadBank(id)));
    if (run !== r) return;

    const items = buildItems(request);
    r.session = createSession(items, route.mode);
    r.planDate = plan?.date;
    nextQuestion(r);
    if (items.length === 0) r.status = "empty";
    const empty = plan ? emptyBlocks(plan, items) : [];
    if (empty.length > 0) ctx.setState(markDone(r, ctx.getState(), empty));
    else ctx.redraw();
    focusStart(r);
  } catch (err) {
    console.error(err);
    if (run !== r) return;
    r.status = "error";
    ctx.redraw();
    announce("Úlohy se nepodařilo načíst.");
  }
}

// The date guards against a plan that was replaced by a new day's plan.
const markDone = (r, state, blocks) => blocks.reduce((s, block) => markBlockDone(s, r.planDate, block), state);

function nextQuestion(r) {
  const item = currentItem(r.session);
  r.status = item ? "question" : "end";
  r.question = item && resolveQuestion(item.ref, { generators: GENERATORS, banks: r.ctx.banks });
  r.response = undefined;
  r.result = null;
  r.solutionOpen = false;
}

function focusStart(r) {
  document.getElementById("main").scrollTop = 0;
  const target = r.status !== "question"
    ? document.querySelector("#main h1")
    : document.getElementById(r.question.kind === "number" ? "answer" : "session-prompt");
  if (target?.tagName === "H1") target.tabIndex = -1;
  target?.focus({ preventScroll: true });
}

function check(r) {
  if (r.result) return;
  const { ctx, question } = r;
  const { ref, topicId } = question;
  r.result = checkAnswer(question, r.response);
  r.checkedAt = performance.now();
  r.solutionOpen = !r.result.correct;
  r.session = answerCurrent(r.session, r.result.correct);

  let state = recordAnswer(ctx.getState(), { ref, topicId, correct: r.result.correct }, ctx.today());
  if (r.planDate) state = markDone(r, state, finishedBlocks(r.session));
  ctx.setState(state);

  document.getElementById("session-primary")?.focus({ preventScroll: true });
  const feedback = document.getElementById("session-feedback");
  feedback?.scrollIntoView({ block: "nearest" });
  announce(feedbackTexts(r).join(" "));
}

function next(r) {
  if (performance.now() - r.checkedAt < NEXT_DELAY) return;
  announce("");
  nextQuestion(r);
  r.ctx.redraw();
  focusStart(r);
}

async function report(r) {
  const { ctx, question, response, result } = r;
  const note = await promptDialog({ title: "V úloze je chyba", label: "Co je špatně? (nepovinné)", maxLength: 300 });
  if (note === null || run !== r) return;
  ctx.setState(addReport(ctx.getState(), {
    ref: question.ref,
    topicId: question.topicId,
    prompt: richToText(question.prompt),
    given: givenText(question, response),
    expected: result.expected,
    note,
    day: ctx.today(),
  }));
  ctx.toast("Díky, uloženo do seznamu nahlášených úloh.");
}

// Enter checks the answer and goes on, wherever the focus is, except on a control with its own job for Enter.
document.addEventListener("keydown", (event) => {
  if (event.key !== "Enter" || event.isComposing || event.defaultPrevented) return;
  if (!run || run.status !== "question" || document.querySelector("dialog[open]")) return;
  const primary = document.getElementById("session-primary");
  const control = event.target.closest("a, button");
  if (event.repeat && (!control || control === primary)) return event.preventDefault();
  const chosen = control?.matches('[aria-checked="true"], [aria-pressed="true"]');
  if (control && !(chosen && !primary?.disabled)) return;
  event.preventDefault();
  primary?.click();
});

const topicOf = (r, id) => r.ctx.catalog.index.byId.get(id);

function back(r) {
  const { mode, topicId } = r.route;
  const fallback = { plan: "#dnes", review: "#chyby" }[mode] ?? (topicOf(r, topicId) ? `#tema/${topicId}` : "#mapa");
  r.ctx.back(fallback);
}

const homeLink = (primary) => h("a", { class: primary ? "btn btn-primary" : "btn", href: "#dnes" }, "Zpět na Dnes");

function feedbackTexts(r) {
  const { correct, expected, hint } = r.result;
  return [correct ? "Správně!" : "Tohle není správně.", `Správná odpověď: ${expected}`, hint].filter(Boolean);
}

function feedback(r) {
  const { question, result } = r;
  const [verdict] = feedbackTexts(r);
  // choices can have fractions and powers, so they are drawn, not written
  const expected = question.kind === "choice" ? renderRich(question.choices[question.correct]) : result.expected;
  // screen readers get this text from the live region (announce), which a redraw does not replace
  return h("div", { id: "session-feedback", class: result.correct ? "feedback feedback-right" : "feedback feedback-wrong" },
    h("p", { class: "verdict" }, h("span", { "aria-hidden": "true" }, result.correct ? "✓ " : "✗ "), verdict),
    h("p", { class: "rich" }, "Správná odpověď: ", h("strong", null, expected)),
    result.hint && h("p", null, result.hint));
}

function solution(r) {
  if (!r.solutionOpen) {
    return h("button", {
      type: "button", id: "session-solution", class: "btn", "aria-expanded": "false",
      onclick: () => {
        r.solutionOpen = true;
        r.ctx.redraw();
      },
    }, "Ukázat řešení");
  }
  // the same id as the button: it takes over the focus
  return h("section", { class: "card solution", "aria-labelledby": "session-solution" },
    h("h2", { id: "session-solution", tabindex: "-1" }, "Řešení"),
    h("ol", { role: "list" }, r.question.solution.map((step) => h("li", { class: "rich" }, renderRich(step)))));
}

function questionScreen(r) {
  const { question, result, session } = r;
  const fills = () => (question.kind === "letter" ? r.response : undefined);
  const prompt = h("p", { id: "session-prompt", class: "prompt rich", tabindex: "-1" }, renderRich(question.prompt, { fills: fills() }));
  const primary = h("button", {
    type: "button", id: "session-primary", class: "btn btn-primary", onclick: () => (result ? next(r) : check(r)),
  }, result ? "Další" : "Zkontrolovat");
  const input = createInput(question, {
    value: r.response,
    onChange() {
      r.response = input.response();
      primary.disabled = !input.complete();
      if (question.kind === "letter") prompt.replaceChildren(renderRich(question.prompt, { fills: fills() }));
    },
  });
  primary.disabled = !result && !input.complete();
  if (result) {
    input.lock();
    input.showResult(result);
  }

  const number = result ? session.index : session.index + 1;
  return h("div", { class: "view session" },
    h("header", { class: "session-top" },
      h("p", { class: "mono" },
        h("span", { class: "visually-hidden" }, "Úloha "), `${number} / ${session.items.length}`),
      h("button", { type: "button", id: "session-quit", class: "btn btn-small", onclick: () => back(r) }, "Konec"),
      h("h1", null, topicOf(r, question.topicId)?.name ?? "Cvičení")),
    prompt,
    input.element,
    result && [
      feedback(r),
      solution(r),
      question.note && h("p", { class: "muted" }, question.note),
      h("button", { type: "button", id: "session-report", class: "link-btn", onclick: () => report(r) }, "V úloze je chyba"),
    ],
    h("div", { class: result ? "actions session-actions stick" : "actions session-actions" }, primary));
}

function endScreen(r) {
  const { correct, total, topics } = summarize(r.session);
  const known = topics.map((t) => ({ ...t, topic: topicOf(r, t.topicId) })).filter((t) => t.topic);
  const statuses = statusesFrom(r.ctx.getState(), known.map((t) => t.topic));
  const again = r.route.mode === "practice";
  return h("div", { class: "view" },
    h("h1", null, `Hotovo! ${correct} z ${total} správně`),
    h("ul", { class: "rows", role: "list" }, known.map((t) => h("li", { class: "row" },
      h("span", { class: "row-name" }, t.topic.name),
      statusChip(r.ctx, t.topic, statuses.get(t.topicId))))),
    h("div", { class: "actions" },
      again && h("button", { type: "button", class: "btn btn-primary", onclick: () => r.ctx.navigate(location.hash) }, "Další kolo"),
      homeLink(!again)));
}

const SCREENS = {
  loading: () => h("div", { class: "view" }, h("h1", null, "Cvičení"), h("p", null, "Načítám úlohy…")),
  error: (r) => h("div", { class: "view" },
    h("h1", null, "Cvičení"),
    h("p", null, "Úlohy se nepodařilo načíst."),
    h("div", { class: "actions" },
      h("button", {
        type: "button", id: "session-retry", class: "btn btn-primary",
        onclick: () => {
          r.status = "loading";
          r.ctx.redraw();
          prepare(r);
        },
      }, "Zkusit znovu"),
      homeLink(false))),
  empty: (r) => h("div", { class: "view" },
    h("h1", null, emptyMessage(r.route)),
    h("div", { class: "actions" }, homeLink(true))),
  question: questionScreen,
  end: endScreen,
};
