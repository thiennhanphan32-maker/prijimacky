// Draws Rich text (see the shared shapes in the plan): fractions, powers, roots and letter gaps.
import { h } from "./dom.js";
import { numberText, richToSpeech } from "../lib/rich.js";

const part = (p, options) => (Array.isArray(p) ? renderRich(p, options) : numberText(p));

function segment(seg, options) {
  const { fills } = options;
  if (typeof seg === "string") return seg;
  if ("frac" in seg) {
    const [top, bottom] = seg.frac;
    return h("span", { class: "frac", role: "img", "aria-label": richToSpeech([seg], fills) },
      h("span", { class: "frac-top" }, part(top, options)),
      h("span", { class: "frac-bottom" }, part(bottom, options)));
  }
  if ("pow" in seg) return h("span", { class: "pow" }, numberText(seg.pow[0]), h("sup", null, numberText(seg.pow[1])));
  if ("sqrt" in seg) {
    return h("span", { class: "sqrt", role: "img", "aria-label": richToSpeech([seg], fills) },
      "√", h("span", { class: "sqrt-body" }, part(seg.sqrt, options)));
  }
  const letter = fills?.[seg.gap];
  return h("span", { class: letter === undefined ? "gap" : "gap gap-filled" }, letter ?? "_");
}

export function renderRich(rich, { fills } = {}) {
  const out = document.createDocumentFragment();
  for (const seg of rich) out.append(segment(seg, { fills }));
  return out;
}
