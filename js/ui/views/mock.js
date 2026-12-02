// Mock exams: links to the official tests, the timer, the points and the chart.
import { announce, confirmDialog, externalLink, h, svg } from "../dom.js";
import { EXAM_MINUTES, MAX_POINTS, SUBJECT_NAMES } from "../../config.js";
import { formatDay } from "../../lib/dates.js";
import { chartPoints, clockText, mockDay, mockSummary, pointsText, remainingSeconds, validatePoints } from "../../lib/mocks.js";
import { addMock, removeMock, startTimer, stopTimer } from "../../lib/state.js";

const SUBJECTS = ["ma", "cj"];
const POINTS_ERROR = "Zadej celé číslo od 0 do 50.";

// The points form: null when closed, else { text, error }. It lives here because every state change redraws the screen.
let form = null;
let ticking = null;

export function render(ctx) {
  const { timer } = ctx.getState();
  const test = timer && testById(ctx, timer.testId);
  if (!test) {
    form = null; // another open copy of the app may have ended the test
    return listScreen(ctx);
  }
  return form ? pointsScreen(ctx, test) : timerScreen(ctx, test);
}

export function leave() {
  form = null;
  stopTicking();
  announce("");
}

const testById = (ctx, id) => ctx.catalog.tests.tests.find((t) => t.id === id);
const testName = (test) => `${test.year} · ${test.attempt}`;

// Another screen under the same address: from the top, focus on `id` or the heading.
function show(id) {
  document.getElementById("main").scrollTop = 0;
  const target = id ? document.getElementById(id) : document.querySelector("#main h1");
  if (target?.tagName === "H1") target.tabIndex = -1;
  target?.focus({ preventScroll: true });
}

const pdfLinks = (test) => [
  externalLink(test.test, "Zadání (PDF)", `, ${SUBJECT_NAMES[test.subject]} ${testName(test)}`),
  externalLink(test.key, "Klíč (PDF)", `, ${SUBJECT_NAMES[test.subject]} ${testName(test)}`),
];

// Timer

function secondsLeft(ctx) {
  const { timer } = ctx.getState();
  const test = timer && testById(ctx, timer.testId);
  return test ? remainingSeconds(timer.startedAt, EXAM_MINUTES[test.subject], new Date()) : null;
}

function stopTicking() {
  clearInterval(ticking);
  ticking = null;
}

function tick(ctx) {
  const clock = document.getElementById("mock-clock");
  const left = secondsLeft(ctx);
  if (!clock || left === null) return stopTicking();
  const text = clockText(left);
  if (clock.textContent !== text) clock.textContent = text;
  if (left > 0) return;
  stopTicking();
  document.getElementById("mock-over").hidden = false;
  announce("Čas vypršel.");
}

function timerScreen(ctx, test) {
  const left = secondsLeft(ctx);
  stopTicking();
  if (left > 0) ticking = setInterval(tick, 500, ctx);
  return h("div", { class: "view" },
    h("h1", null, `${SUBJECT_NAMES[test.subject]} ${testName(test)}`),
    h("p", { id: "mock-clock", class: "clock mono", role: "timer", "aria-label": "Zbývající čas" }, clockText(left)),
    h("p", { id: "mock-over", class: "time-over", hidden: left > 0 }, "Čas vypršel."),
    h("div", { class: "btn-row" }, pdfLinks(test)),
    h("div", { class: "actions" },
      h("button", {
        type: "button", id: "mock-end", class: "btn btn-primary",
        onclick: () => {
          form = { text: "", error: null };
          ctx.redraw();
          show("mock-points");
        },
      }, "Ukončit")));
}

function begin(ctx, test) {
  form = null;
  const now = new Date();
  ctx.setState((state) => startTimer(state, test.id, now));
  show();
}

// Points

function pointsScreen(ctx, test) {
  const { text, error } = form;
  const input = h("input", {
    type: "text", id: "mock-points", class: "input short", inputmode: "numeric", autocomplete: "off", value: text,
    "aria-invalid": error ? "true" : null, "aria-describedby": error ? "mock-error" : null,
    oninput: () => (form.text = input.value),
  });
  const onsubmit = (event) => {
    event.preventDefault();
    savePoints(ctx, test, input.value);
  };
  return h("div", { class: "view" },
    h("h1", null, `${SUBJECT_NAMES[test.subject]} ${testName(test)}`),
    h("form", { class: "form", novalidate: true, onsubmit },
      h("label", { class: "field" }, "Kolik bodů jsi získal? (0–50)", input),
      error && h("p", { id: "mock-error", class: "error", role: "alert" }, error),
      h("div", { class: "actions" },
        h("button", { type: "submit", id: "mock-save", class: "btn btn-primary" }, "Uložit body"),
        h("button", {
          type: "button", id: "mock-resume", class: "btn",
          onclick: () => {
            form = null;
            ctx.redraw();
            show("mock-end");
          },
        }, "Zpět k časovači"))),
    h("div", { class: "btn-row" }, pdfLinks(test)),
    h("button", { type: "button", id: "mock-discard", class: "link-btn", onclick: () => discard(ctx) }, "Ukončit bez zapsání bodů"));
}

function savePoints(ctx, test, text) {
  const points = validatePoints(text);
  if (points === null) {
    form = { text, error: POINTS_ERROR };
    ctx.redraw();
    const input = document.getElementById("mock-points");
    input.focus();
    input.select();
    return;
  }
  form = null;
  const { startedAt } = ctx.getState().timer;
  const result = { testId: test.id, subject: test.subject, points, day: mockDay(startedAt) };
  const saved = ctx.setState((state) => stopTimer(addMock(state, result), startedAt));
  show();
  if (saved) ctx.toast(`Uloženo: ${pointsText(points)}.`);
}

async function discard(ctx) {
  const { startedAt } = ctx.getState().timer;
  const sure = await confirmDialog({ title: "Ukončit test", text: "Ukončit test bez zapsání bodů?", yes: "Ukončit", no: "Zrušit" });
  if (!sure) return;
  form = null;
  ctx.setState((state) => stopTimer(state, startedAt));
  show();
}

// Results

const BOX = { left: 28, top: 10, width: 318, height: 150 };
const CHART = { width: 360, height: 186 };

function marker(subject, { x, y }) {
  return subject === "ma"
    ? svg("circle", { class: "chart-mark", cx: x, cy: y, r: 4 })
    : svg("rect", { class: "chart-mark", x: x - 4, y: y - 4, width: 8, height: 8 });
}

function chart(mocks) {
  const days = mocks.map((m) => m.day).sort();
  const [first, last] = [days[0], days.at(-1)];
  const bottom = BOX.top + BOX.height;
  const right = BOX.left + BOX.width;
  const dayLabel = (x, anchor, day) =>
    svg("text", { class: "chart-label", x, y: bottom + 18, "text-anchor": anchor }, formatDay(day));
  // hidden from screen readers: the summaries under it say the same in words
  return svg("svg", { class: "chart", viewBox: `0 0 ${CHART.width} ${CHART.height}`, "aria-hidden": "true" },
    [0, 10, 20, 30, 40, 50].map((value) => {
      const y = BOX.top + (1 - value / MAX_POINTS) * BOX.height;
      return [
        svg("line", { class: "chart-grid", x1: BOX.left, x2: right, y1: y, y2: y }),
        svg("text", { class: "chart-label", x: BOX.left - 8, y: y + 4, "text-anchor": "end" }, value),
      ];
    }),
    first === last
      ? dayLabel(BOX.left + BOX.width / 2, "middle", first)
      : [dayLabel(BOX.left, "start", first), dayLabel(right, "end", last)],
    SUBJECTS.map((subject) => {
      const points = chartPoints(mocks, subject, BOX);
      return points.length > 0 && svg("g", { class: `chart-${subject}` },
        svg("polyline", { class: "chart-line", points: points.map(({ x, y }) => `${x},${y}`).join(" ") }),
        points.map((point) => marker(subject, point)));
    }));
}

// The same marks as in the chart, so the summaries are also its legend.
function legendLine(subject, text) {
  return h("li", { class: `legend chart-${subject}` },
    svg("svg", { class: "legend-mark", viewBox: "0 0 24 12", "aria-hidden": "true" },
      svg("polyline", { class: "chart-line", points: "0,6 24,6" }), marker(subject, { x: 12, y: 6 })),
    text);
}

export function mockSummaries(mocks) {
  if (mocks.length === 0) return h("p", null, "Zatím tu není žádný výsledek.");
  return h("ul", { class: "legends", role: "list" },
    SUBJECTS.map((subject) => [subject, mockSummary(mocks, subject)])
      .filter(([, text]) => text)
      .map(([subject, text]) => legendLine(subject, text)));
}

function resultRow(ctx, mock) {
  const test = testById(ctx, mock.testId);
  const name = [SUBJECT_NAMES[mock.subject], test && testName(test)].filter(Boolean).join(" ");
  const remove = async () => {
    const sure = await confirmDialog({
      title: "Smazat výsledek", text: `${name}, ${pointsText(mock.points)}. Opravdu smazat?`, yes: "Smazat", no: "Zrušit",
    });
    if (!sure) return;
    ctx.setState((state) => removeMock(state, mock));
  };
  return h("li", { class: "row" },
    h("span", { class: "row-name" }, `${name}: ${pointsText(mock.points)}`, h("span", { class: "row-sub" }, formatDay(mock.day))),
    h("button", { type: "button", class: "btn btn-small", onclick: remove },
      "Smazat", h("span", { class: "visually-hidden" }, ` výsledek ${name}, ${formatDay(mock.day)}`)));
}

function results(ctx) {
  const { mocks } = ctx.getState();
  return h("section", { class: "subject", "aria-labelledby": "mock-results" },
    h("h2", { id: "mock-results" }, "Výsledky"),
    mocks.length > 0 && chart(mocks),
    mockSummaries(mocks),
    mocks.length > 0 && h("ul", { class: "rows", role: "list" }, mocks.slice().reverse().map((mock) => resultRow(ctx, mock))));
}

// Tests

function testRow(ctx, test) {
  return h("li", { class: "test" },
    h("p", { class: "test-name" }, testName(test)),
    h("div", { class: "btn-row" },
      pdfLinks(test),
      h("button", { type: "button", id: `mock-start-${test.id}`, class: "btn", onclick: () => begin(ctx, test) },
        "Spustit časovač", h("span", { class: "visually-hidden" }, `, ${SUBJECT_NAMES[test.subject]} ${testName(test)}`))));
}

function testSection(ctx, subject) {
  const { tests, listing } = ctx.catalog.tests;
  return h("section", { class: `subject subject-${subject}`, "aria-labelledby": `mock-${subject}` },
    h("h2", { id: `mock-${subject}` }, `${SUBJECT_NAMES[subject]} (${EXAM_MINUTES[subject]} min)`),
    h("ul", { class: "rows", role: "list" }, tests.filter((t) => t.subject === subject).map((t) => testRow(ctx, t))),
    h("div", { class: "actions" },
      externalLink(listing[subject], `Všechny testy CERMAT (${SUBJECT_NAMES[subject].toLowerCase()})`)));
}

function listScreen(ctx) {
  stopTicking();
  return h("div", { class: "view" },
    h("h1", null, "Nanečisto"),
    results(ctx),
    h("p", null, "Starší testy můžou obsahovat i učivo, které se od roku 2027 už nezkouší, například objem válce."),
    SUBJECTS.map((subject) => testSection(ctx, subject)),
    h("section", { class: "subject", "aria-labelledby": "mock-apps" },
      h("h2", { id: "mock-apps" }, "Procvičování od CERMATu"),
      h("div", { class: "actions" }, ctx.catalog.tests.practiceApps.map(({ name, url }) => externalLink(url, name)))));
}
