import { h, icon } from "../dom.js";
import { answersByTopic, statusesFrom } from "../../lib/state.js";
import { SUBJECT_NAMES, statusChip } from "./map.js";

function cermatLink(ctx, subject) {
  return h("a", { class: "btn", href: ctx.catalog.tests.listing[subject], target: "_blank", rel: "noopener" },
    `Testy CERMAT (${SUBJECT_NAMES[subject].toLowerCase()})`,
    icon("external"),
    h("span", { class: "visually-hidden" }, " – otevře se v nové kartě"));
}

function actions(ctx, topic, status) {
  if (topic.paperOnly || !ctx.available.has(topic.id)) {
    const text = topic.paperOnly
      ? "Konstrukce se rýsují na papíře. Vezmi si oficiální test a rýsuj podle zadání."
      : "Úlohy k tomuhle tématu připravuji. Zatím ho můžeš procvičit na oficiálních testech.";
    return [h("p", null, text), h("div", { class: "actions" }, cermatLink(ctx, topic.subject))];
  }
  const untested = status === "untested";
  return h("div", { class: "actions" },
    untested && h("a", { class: "btn btn-primary", href: `#cviceni/test/${topic.id}` }, "Vstupní test (3 úlohy)"),
    h("a", { class: untested ? "btn" : "btn btn-primary", href: `#cviceni/tema/${topic.id}` }, "Procvičit (8 úloh)"));
}

export function render(ctx, route) {
  const { index } = ctx.catalog;
  const topic = index.byId.get(route.id);
  if (!topic) {
    return h("div", { class: "view" },
      h("h1", null, "Tohle téma neznám."),
      h("div", { class: "actions" }, h("a", { class: "btn", href: "#mapa" }, "Zpět na mapu")));
  }

  const state = ctx.getState();
  const status = statusesFrom(state, [topic]).get(topic.id);
  const count = answersByTopic(state).get(topic.id)?.length ?? 0;
  return h("div", { class: "view" },
    h("a", { class: "back", href: "#mapa" }, icon("back"), "Mapa"),
    h("div", null,
      h("h1", null, topic.name),
      h("p", { class: "muted" }, index.areas.find((a) => a.id === topic.area).name)),
    h("p", null, topic.about),
    h("div", { class: "topic-facts" },
      statusChip(ctx, topic, status),
      h("span", { class: "muted" }, `Odpovědí: ${count}`)),
    actions(ctx, topic, status));
}
