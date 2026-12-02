import { h, icon } from "../dom.js";
import { STATUS_LABELS, masteryPercent } from "../../lib/mastery.js";
import { statusesFrom } from "../../lib/state.js";

export const SUBJECT_NAMES = { ma: "Matematika", cj: "Čeština" };

export function statusChip(ctx, topic, status) {
  let kind = status;
  let text = STATUS_LABELS[status];
  if (topic.paperOnly) [kind, text] = ["none", "Jen na papíře"];
  else if (!ctx.available.has(topic.id)) [kind, text] = ["none", "Připravuji"];
  return h("span", { class: `chip chip-${kind}` }, text);
}

function topicRow(ctx, topic, status) {
  return h("li", null,
    h("a", { class: "row", href: `#tema/${topic.id}` },
      h("span", { class: "row-name" }, topic.name),
      " ",
      statusChip(ctx, topic, status),
      icon("next")));
}

export function render(ctx) {
  const { areas, topics } = ctx.catalog.index;
  const statuses = statusesFrom(ctx.getState(), topics);

  const subjectSection = (subject) => {
    const percent = masteryPercent(topics.filter((t) => t.subject === subject), statuses);
    return h("section", { class: `subject subject-${subject}`, "aria-labelledby": `subject-${subject}` },
      h("h2", { id: `subject-${subject}` },
        `${SUBJECT_NAMES[subject]} `, h("span", { class: "mono" }, `${percent} %`)),
      areas.filter((a) => a.subject === subject).map((area) => [
        h("h3", { id: `area-${area.id}` }, area.name),
        h("ul", { class: "rows", role: "list", "aria-labelledby": `area-${area.id}` },
          topics.filter((t) => t.area === area.id).map((t) => topicRow(ctx, t, statuses.get(t.id)))),
      ]));
  };

  return h("div", { class: "view" }, h("h1", null, "Mapa"), subjectSection("ma"), subjectSection("cj"));
}
