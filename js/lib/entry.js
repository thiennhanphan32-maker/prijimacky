// The invitation to the entry test, as long as an available topic is untested.
import { czPlural } from "./dates.js";
import { statusesFrom } from "./state.js";

export function untestedCount(state, { topics, available }) {
  const statuses = statusesFrom(state, topics);
  return topics.filter((t) => !t.paperOnly && available.has(t.id) && statuses.get(t.id) === "untested").length;
}

export function entryInvite(count) {
  if (count === 0) return null;
  const left = `${czPlural(count, ["zbývá", "zbývají", "zbývá"])} ${count} ${czPlural(count, ["téma", "témata", "témat"])}`;
  return { href: "#cviceni/test", title: "Zjisti, co umíš", text: `Vstupní test · ${left}` };
}
