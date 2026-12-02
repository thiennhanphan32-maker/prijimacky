import { h, icon } from "../dom.js";
import { cityMark } from "../mark.js";
import { SUBJECT_NAMES } from "../../config.js";
import { entryInvite, untestedCount } from "../../lib/entry.js";
import { KIND_LABELS, cityCounts, litText, topicKind, zOf } from "../../lib/kinds.js";
import { masteryPercent } from "../../lib/mastery.js";
import { statusesFrom } from "../../lib/state.js";

export function statusChip(ctx, topic, status) {
  const kind = topicKind(topic, status, ctx.available);
  return h("span", { class: `chip chip-${kind}` }, cityMark(kind), KIND_LABELS[kind]);
}

// The way to the entry test of everything, or nothing when all is tested.
export function entryLink(ctx) {
  const invite = entryInvite(untestedCount(ctx.getState(), { topics: ctx.catalog.index.topics, available: ctx.available }));
  return invite && h("div", { class: "rows" },
    h("a", { id: "entry-link", class: "row", href: invite.href },
      h("span", { class: "row-name" }, invite.title, " ", h("span", { class: "row-sub" }, invite.text)),
      icon("next")));
}

function topicRow(ctx, topic, status) {
  const kind = topicKind(topic, status, ctx.available);
  return h("li", null,
    h("a", { class: `row row-${kind}`, href: `#tema/${topic.id}` },
      cityMark(kind),
      h("span", { class: "row-name" }, topic.name),
      " ",
      h("span", { class: "row-state" }, KIND_LABELS[kind])));
}

export function render(ctx) {
  const { areas, topics } = ctx.catalog.index;
  const statuses = statusesFrom(ctx.getState(), topics);

  const subjectSection = (subject) => {
    const own = topics.filter((t) => t.subject === subject);
    const { lit, total } = cityCounts(own, statuses);
    return h("section", { class: "subject", "aria-labelledby": `subject-${subject}` },
      h("div", { class: "subject-head" },
        h("h2", { id: `subject-${subject}` }, SUBJECT_NAMES[subject]),
        h("p", null, `${masteryPercent(own, statuses)} % · svítí ${lit} ${zOf(total)} ${total}`)),
      areas.filter((a) => a.subject === subject).map((area) => [
        h("h3", { id: `area-${area.id}` }, area.name),
        h("ul", { class: "topics", role: "list", "aria-labelledby": `area-${area.id}` },
          topics.filter((t) => t.area === area.id).map((t) => topicRow(ctx, t, statuses.get(t.id)))),
      ]));
  };

  return h("div", { class: "view" },
    h("header", null,
      h("h1", null, "Mapa"),
      h("p", { class: "big-percent" }, `${masteryPercent(topics, statuses)} %`, h("span", { class: "visually-hidden" }, " už umím")),
      h("p", null, litText(cityCounts(topics, statuses)))),
    entryLink(ctx),
    subjectSection("ma"),
    subjectSection("cj"));
}
