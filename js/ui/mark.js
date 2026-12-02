// The mark of a kind of topic: the same shapes as the cities on the planet. The word is always next to it.
import { svg } from "./dom.js";

const POINTS = [[12, 4.5], [17.3, 6.7], [19.5, 12], [17.3, 17.3], [12, 19.5], [6.7, 17.3], [4.5, 12], [6.7, 6.7]];

const SHAPES = {
  strong: () => [
    svg("circle", { class: "mark-glow", cx: 12, cy: 12, r: 10 }),
    svg("circle", { class: "mark-fill", cx: 12, cy: 12, r: 4.5 }),
    POINTS.map(([cx, cy]) => svg("circle", { class: "mark-fill", cx, cy, r: 1 })),
  ],
  partial: () => [
    svg("circle", { class: "mark-line", cx: 12, cy: 12, r: 5.5 }),
    svg("path", { class: "mark-fill", d: "M12 6.5a5.5 5.5 0 0 0 0 11Z" }),
  ],
  weak: () => svg("path", { class: "mark-line", d: "m8 8 8 8m0-8-8 8" }),
  untested: () => svg("circle", { class: "mark-line", cx: 12, cy: 12, r: 4 }),
  soon: () => [6.5, 12, 17.5].map((cx) => svg("circle", { class: "mark-fill", cx, cy: 12, r: 1.5 })),
  paper: () => svg("path", { class: "mark-line", d: "M8 5.5h5l3 3v10H8Zm5 0v3h3" }),
};

export const cityMark = (kind) => svg("svg", { class: `mark mark-${kind}`, viewBox: "0 0 24 24", "aria-hidden": "true" }, SHAPES[kind]());
