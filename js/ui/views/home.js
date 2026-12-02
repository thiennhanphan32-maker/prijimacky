import { h } from "../dom.js";
import { countdown, czPlural } from "../../lib/dates.js";
import { masteryPercent } from "../../lib/mastery.js";
import { buildDailyPlan } from "../../lib/plan.js";
import { dueItems } from "../../lib/review.js";
import { answersByTopic, ensureTodayPlan, planMinutes, statusesFrom } from "../../lib/state.js";

export const tasks = (n) => `${n} ${czPlural(n, ["úloha", "úlohy", "úloh"])}`;

// Makes today's plan once a day and saves it. The plan session needs it too.
export function todayPlan(ctx) {
  const state = ctx.getState();
  const today = ctx.today();
  const { topics } = ctx.catalog.index;
  const next = ensureTodayPlan(state, today, () =>
    buildDailyPlan({
      topics,
      statuses: statusesFrom(state, topics),
      answerCounts: new Map([...answersByTopic(state)].map(([id, results]) => [id, results.length])),
      available: ctx.available,
      dueCount: dueItems(ctx.mistakes(), today).length,
      minutes: state.settings.minutes,
    }));
  if (next !== state) ctx.setState(next);
  return next.today;
}

function blockLabel(ctx, block) {
  if (block.kind === "review") return `Sešit chyb · ${tasks(block.count)}`;
  const name = ctx.catalog.index.byId.get(block.topicId)?.name ?? block.topicId;
  return block.kind === "entry" ? `${name} · vstupní test · ${tasks(block.count)}` : `${name} · ${tasks(block.count)}`;
}

function blockRow(ctx, block, done) {
  return h("li", { class: done ? "block block-done" : "block" },
    h("span", null, blockLabel(ctx, block)),
    done && h("span", { class: "check" },
      h("span", { "aria-hidden": "true" }, "✓"),
      h("span", { class: "visually-hidden" }, " hotovo")));
}

function planAction(total, doneCount) {
  if (doneCount < total) {
    return h("a", { class: "btn btn-primary", href: "#cviceni/plan" }, doneCount === 0 ? "Začít" : "Pokračovat");
  }
  return [
    h("p", { class: "all-done" }, "Na dnešek hotovo ✓"),
    h("a", { class: "btn", href: "#mapa" }, "Procvičit něco dalšího"),
  ];
}

export function render(ctx) {
  const { blocks, done } = todayPlan(ctx);
  const state = ctx.getState();
  const { topics } = ctx.catalog.index;
  const percent = masteryPercent(topics, statusesFrom(state, topics));
  const doneCount = blocks.filter((_, i) => done.includes(i)).length;

  return h("div", { class: "view" },
    h("header", null,
      h("h1", null, "Přijímačky"),
      h("p", { class: "countdown mono" }, countdown(ctx.today()).text)),
    h("div", { class: "mastery" },
      h("p", { class: "mastery-line" },
        h("span", { id: "mastery-label" }, "Zvládnuto"),
        h("span", { class: "mono" }, `${percent} %`)),
      h("div", {
        class: "bar", role: "progressbar", "aria-labelledby": "mastery-label",
        "aria-valuemin": "0", "aria-valuemax": "100", "aria-valuenow": String(percent),
      }, h("div", { class: "bar-fill", style: { width: `${percent}%` } }))),
    h("div", { class: "planet", "aria-hidden": "true", style: { "--lit": String(percent / 100) } },
      h("div", { class: "planet-glow" }),
      h("div", { class: "planet-body" }),
      h("div", { class: "planet-light" })),
    h("section", { class: "card", "aria-labelledby": "plan-title" },
      h("h2", { id: "plan-title" }, `Dnes · ${planMinutes(state)} minut`),
      blocks.length === 0
        ? h("p", null, "Dnes není co dělat. Mrkni na mapu.")
        : h("ol", { role: "list" }, blocks.map((block, i) => blockRow(ctx, block, done.includes(i))))),
    blocks.length > 0 && h("div", { class: "actions" }, planAction(blocks.length, doneCount)));
}
