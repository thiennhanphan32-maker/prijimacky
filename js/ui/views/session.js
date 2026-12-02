// Practice screen. The session lives in `run`, not in the page: every state change redraws the whole screen.
import { announce, h, icon, promptDialog, svg } from "../dom.js";
import { createInput } from "../inputs.js";
import { renderRich } from "../rich.js";
import { GENERATORS } from "../../generators/index.js";
import { expectedText, feedbackSpeech, givenText, verdictText } from "../../lib/answers.js";
import { attempt, markBlocksDone, recordAttempt } from "../../lib/attempt.js";
import { resolveQuestion } from "../../lib/resolve.js";
import { richToText } from "../../lib/rich.js";
import { ROAD_WIDTH, roadStops } from "../../lib/road.js";
import { createRng, randomSeed } from "../../lib/rng.js";
import { createSession, currentItem, summarize } from "../../lib/session.js";
import { banksNeeded, buildItems, emptyBlocks, emptyMessage } from "../../lib/start.js";
import { addReport, statusesFrom } from "../../lib/state.js";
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
    r.plan = plan;
    nextQuestion(r);
    if (items.length === 0) r.status = "empty";
    const empty = plan ? emptyBlocks(plan, items) : [];
    if (empty.length > 0) ctx.setState((state) => markBlocksDone(state, plan, empty));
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

function nextQuestion(r) {
  const item = currentItem(r.session);
  r.status = item ? "question" : "end";
  r.question = item && resolveQuestion(item.ref, { generators: GENERATORS, banks: r.ctx.banks });
  r.response = undefined;
  r.result = null;
  r.hint = null;
  r.solutionOpen = false;
  r.sheetTop = 0;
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
  const tried = attempt(r.session, question, r.response);
  if (tried.result.unreadable) return correctIt(r, tried.result.hint);
  Object.assign(r, tried);
  r.checkedAt = performance.now();
  r.solutionOpen = !r.result.correct;
  r.sheetIn = true;
  const today = ctx.today();
  ctx.setState((state) => recordAttempt(state, { ...tried, question, plan: r.plan, today }));
  // a later redraw must not slide the sheet in again
  r.sheetIn = false;

  document.getElementById("session-primary")?.focus({ preventScroll: true });
  announce(feedbackSpeech(question, r.result));
}

// An answer that cannot be read does not count: the student corrects it.
function correctIt(r, hint) {
  r.hint = hint;
  r.ctx.redraw();
  document.getElementById("answer")?.focus({ preventScroll: true });
  for (const id of ["answer", "answer-error"]) document.getElementById(id)?.scrollIntoView({ block: "nearest" });
  // emptied first, so the same hint is said again
  announce("");
  setTimeout(() => run === r && r.hint === hint && announce(hint), 50);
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
  const reported = {
    ref: question.ref,
    topicId: question.topicId,
    prompt: richToText(question.prompt),
    given: givenText(question, response),
    expected: expectedText(question, result),
    note,
    day: ctx.today(),
  };
  ctx.setState((state) => addReport(state, reported));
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

function feedback(r) {
  const { question, result } = r;
  // choices can have fractions and powers, so they are drawn, not written
  const expected = question.kind === "choice" ? renderRich(question.choices[question.correct]) : expectedText(question, result);
  // screen readers get this text from the live region (announce), which a redraw does not replace
  return h("div", { id: "session-feedback", class: "feedback" },
    h("p", { class: "verdict" }, icon(result.correct ? "check" : "cross"), verdictText(result)),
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
  return h("section", { class: "solution", "aria-labelledby": "session-solution" },
    h("h2", { id: "session-solution", tabindex: "-1" }, "Řešení"),
    h("ol", { role: "list" }, r.question.solution.map((step) => h("li", { class: "rich" }, renderRich(step)))));
}

// The text of the sheet. A redraw keeps how far it is scrolled.
function sheetScroll(r, ...content) {
  const top = r.sheetTop;
  const element = h("div", { class: "fb-scroll", onscroll: () => (r.sheetTop = element.scrollTop) }, content);
  // the page has it right after this screen is drawn
  queueMicrotask(() => (element.scrollTop = top));
  return element;
}

// The road has the same meaning as "Úloha 3 z 8", which screen readers get.
function road(number, count) {
  const { stops, progress } = roadStops(count, number - 1);
  return h("p", { class: "road" },
    h("span", { class: "visually-hidden" }, `Úloha ${number} z ${count}`),
    svg("svg", { viewBox: `0 0 ${ROAD_WIDTH} 24`, "aria-hidden": "true" },
      svg("path", { class: "road-line", d: `M${stops[0].x} 12H${stops.at(-1).x}` }),
      svg("path", { class: "road-line road-done", d: `M${stops[0].x} 12H${progress}` }),
      stops.map(({ x, r: radius, state }) => svg("circle", { class: `road-stop road-${state}`, cx: x, cy: 12, r: radius }))));
}

function questionScreen(r) {
  const { question, result, session } = r;
  const fills = () => (question.kind === "letter" ? r.response : undefined);
  const prompt = h("p", { id: "session-prompt", class: "prompt rich", tabindex: "-1" }, renderRich(question.prompt, { fills: fills() }));
  const primary = h("button", {
    type: "button", id: "session-primary", class: "btn btn-primary btn-go", onclick: () => (result ? next(r) : check(r)),
  }, result ? "Další" : "Zkontrolovat");
  const input = createInput(question, {
    value: r.response,
    error: r.hint,
    onChange() {
      r.response = input.response();
      if (r.hint) {
        r.hint = null;
        announce("");
        input.clearError();
      }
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
  return h("div", { class: `view session session-${question.kind}` },
    h("header", { class: "session-top" },
      road(number, session.items.length),
      h("button", { type: "button", id: "session-quit", class: "quit-btn", onclick: () => back(r) }, "Konec"),
      h("h1", null, topicOf(r, question.topicId)?.name ?? "Cvičení")),
    prompt,
    input.element,
    result
      // it sticks to the bottom and takes its own place under the answer, so the whole question can be scrolled to
      ? h("div", { class: ["fb", result.correct ? "fb-right" : "fb-wrong", r.sheetIn && "fb-in"].filter(Boolean).join(" ") },
        sheetScroll(r,
          feedback(r),
          solution(r),
          question.note && h("p", { class: "muted" }, question.note),
          h("button", { type: "button", id: "session-report", class: "link-btn", onclick: () => report(r) }, "V úloze je chyba")),
        h("div", { class: "fb-go" }, primary))
      : h("div", { class: "session-go" }, primary));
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
