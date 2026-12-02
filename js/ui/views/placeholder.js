import { h } from "../dom.js";

const TITLES = { session: "Cvičení", mistakes: "Chyby", mock: "Nanečisto", progress: "Pokrok" };

export function render(ctx, route) {
  return h("div", { class: "view" },
    h("h1", null, TITLES[route.name]),
    h("p", null, "Tahle část přibude v dalším kroku."));
}
