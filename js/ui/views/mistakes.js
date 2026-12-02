import { h } from "../dom.js";
import { formatDay } from "../../lib/dates.js";
import { dueItems, upcomingDays } from "../../lib/review.js";
import { tasks } from "./home.js";

export function render(ctx) {
  const queue = ctx.mistakes();
  const due = dueItems(queue, ctx.today()).length;
  const days = upcomingDays(queue, ctx.today());
  return h("div", { class: "view" },
    h("h1", null, "Chyby"),
    queue.length === 0 && h("p", null, "Sešit chyb je prázdný. Chyby z procvičování se sem samy přidají."),
    h("p", null, `K opakování dnes: ${due}`),
    h("div", { class: "actions" },
      h("button", {
        type: "button", id: "mistakes-review", class: "btn btn-primary", disabled: due === 0,
        onclick: () => ctx.navigate("#cviceni/chyby"),
      }, "Opakovat")),
    days.length > 0 && h("section", { class: "subject", "aria-labelledby": "mistakes-days" },
      h("h2", { id: "mistakes-days" }, "Další dny"),
      h("ul", { class: "rows", role: "list" },
        days.map(({ day, count }) => h("li", { class: "row" }, `${formatDay(day)}: ${tasks(count)}`)))));
}
