import { h } from "../dom.js";
import { cityMark } from "../mark.js";
import { createPlanet } from "../planet/planet.js";
import { SUBJECT_NAMES } from "../../config.js";
import { buildCities, buildRoads } from "../../lib/cities.js";
import { countdownParts, czPlural } from "../../lib/dates.js";
import { KIND_LABELS, cityCounts, litText, newlyLit, topicKind } from "../../lib/kinds.js";
import { masteryPercent } from "../../lib/mastery.js";
import { planMinutes, statusesFrom } from "../../lib/state.js";
import { withTodayPlan } from "../../lib/today.js";
import { entryLink } from "./map.js";

export const tasks = (n) => `${n} ${czPlural(n, ["úloha", "úlohy", "úloh"])}`;

// Made when the home screen is shown for the first time, and kept.
let planet = null;
let land = null; // { topics, cities, roads }
// What the student knew when this screen was drawn the last time: a topic learned since then lights up its city.
let known = null;

const statusesOf = (ctx) => statusesFrom(ctx.getState(), ctx.catalog.index.topics);

// The app calls this when it starts and when all the progress is replaced: that is not learning.
export function remember(ctx) {
  known = statusesOf(ctx);
  planet?.forget();
}

export function leave() {
  planet?.leave();
}

// Makes today's plan once a day and saves it. The plan session needs it too.
export function todayPlan(ctx) {
  const withPlan = (state) => withTodayPlan(state, {
    today: ctx.today(), topics: ctx.catalog.index.topics, available: ctx.available, mistakes: ctx.mistakes(state.review),
  });
  if (withPlan(ctx.getState()) !== ctx.getState()) ctx.setState(withPlan);
  return ctx.getState().today;
}

function blockRow(ctx, block, done) {
  const name = block.kind === "review" ? "Sešit chyb" : ctx.catalog.index.byId.get(block.topicId)?.name ?? block.topicId;
  return h("li", { class: done ? "stop stop-done" : "stop" },
    h("i", { class: "stop-mark", "aria-hidden": "true" }),
    h("span", { class: "stop-name" }, name, block.kind === "entry" && [" ", h("span", { class: "stop-sub" }, "vstupní test")]),
    " ",
    h("span", { class: "stop-count" }, done ? "hotovo" : tasks(block.count)));
}

function planAction(total, doneCount) {
  if (doneCount === total) return h("a", { id: "plan-go", class: "btn btn-primary btn-go", href: "#mapa" }, "Procvičit něco navíc");
  return h("a", { id: "plan-go", class: "btn btn-primary btn-go", href: "#cviceni/plan" }, doneCount === 0 ? "Vyrazit" : "Pokračovat");
}

function subjectBar(ctx, subject, statuses) {
  const percent = masteryPercent(ctx.catalog.index.topics.filter((t) => t.subject === subject), statuses);
  return h("div", { class: "subject-bar" },
    h("p", { class: "subject-line" }, h("span", { id: `bar-${subject}` }, SUBJECT_NAMES[subject]), " ", h("span", null, `${percent} %`)),
    h("div", {
      class: "bar", role: "progressbar", "aria-labelledby": `bar-${subject}`,
      "aria-valuemin": "0", "aria-valuemax": "100", "aria-valuenow": String(percent),
    }, h("div", { class: "bar-fill", style: { transform: `scaleX(${percent / 100})` } })));
}

function showPlanet(ctx, { statuses, percent, stops, header }) {
  const { topics } = ctx.catalog.index;
  if (land?.topics !== topics) {
    const cities = buildCities(topics);
    land = { topics, cities, roads: buildRoads(cities) };
  }
  planet ??= createPlanet({ onOpen: (id) => ctx.navigate(`#tema/${id}`) });
  const cities = land.cities.map((city) => {
    const kind = topicKind(ctx.catalog.index.byId.get(city.id), statuses.get(city.id), ctx.available);
    return { ...city, kind, word: KIND_LABELS[kind] };
  });
  planet.update({ cities, roads: land.roads, stops, percent, header, text: litText(cityCounts(topics, statuses)) });
  const before = known ?? statuses;
  known = statuses;
  planet.light(newlyLit(topics, before, statuses).map((id) => ({
    id, from: topicKind(ctx.catalog.index.byId.get(id), before.get(id), ctx.available),
  })));
  return planet.element;
}

export function render(ctx) {
  const { blocks, done } = todayPlan(ctx);
  const { topics } = ctx.catalog.index;
  const statuses = statusesOf(ctx);
  const percent = masteryPercent(topics, statuses);
  const doneCount = blocks.filter((_, i) => done.includes(i)).length;
  const stops = new Set(blocks.filter((b, i) => b.topicId && !done.includes(i)).map((b) => b.topicId));
  const { big, small } = countdownParts(ctx.today());

  const header = h("header", { class: "home-top" },
    h("h1", { class: "visually-hidden" }, "Přijímačky"),
    h("p", { class: "count" }, big && [h("b", { class: /\d/.test(big) ? null : "count-word" }, big), " "], h("span", null, small)),
    h("p", { class: "count count-known" }, h("b", null, `${percent} %`), " ", h("span", null, "už umím")));

  return h("div", { class: "home" },
    h("section", { class: "sky", "aria-label": "Planeta" },
      header,
      showPlanet(ctx, { statuses, percent, stops, header })),
    h("section", { class: "sheet", "aria-labelledby": "plan-title" },
      h("div", { class: "subject-bars" }, subjectBar(ctx, "ma", statuses), subjectBar(ctx, "cj", statuses)),
      h("div", { class: "sheet-title" },
        h("h2", { id: "plan-title" }, "Dnešní cesta"),
        blocks.length > 0 && h("p", null, `${planMinutes(ctx.getState())} minut`)),
      blocks.length === 0
        ? h("p", null, "Dnes není co dělat. Mrkni na mapu.")
        : h("ol", { class: "way", role: "list" }, blocks.map((block, i) => blockRow(ctx, block, done.includes(i)))),
      blocks.length > 0 && doneCount === blocks.length && h("p", { class: "all-done" }, cityMark("strong"), "Na dnešek hotovo"),
      entryLink(ctx)),
    blocks.length > 0 && h("div", { class: "home-go" }, planAction(blocks.length, doneCount)));
}
