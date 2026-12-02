// Boot: load data and progress, then show the screen the address asks for.
import { loadCatalog, bankLoader } from "./data.js";
import { STORAGE_KEY } from "./config.js";
import { createStore, loadState } from "./store.js";
import { GENERATORS } from "./generators/index.js";
import { czPlural, todayString } from "./lib/dates.js";
import { askable, banksOf } from "./lib/resolve.js";
import { dueItems } from "./lib/review.js";
import { parseRoute } from "./lib/routes.js";
import { settledWithin } from "./lib/wait.js";
import { closeDialogs, h, icon, toast } from "./ui/dom.js";
import * as home from "./ui/views/home.js";
import * as map from "./ui/views/map.js";
import * as topic from "./ui/views/topic.js";
import * as session from "./ui/views/session.js";
import * as mistakes from "./ui/views/mistakes.js";
import * as mock from "./ui/views/mock.js";
import * as progress from "./ui/views/progress.js";

const VIEWS = { home, map, topic, session, mistakes, mock, progress };
const BANKS_WAIT = 2500;
const LOAD_ERROR = "Web se nepodařilo načíst. Zkus stránku obnovit.";

// screens: route names (or session modes) that belong to the item; the first is the item's own screen.
const NAV = [
  { hash: "#dnes", label: "Dnes", icon: "today", screens: ["home", "plan"] },
  { hash: "#mapa", label: "Mapa", icon: "map", screens: ["map", "topic", "practice", "entry"] },
  { hash: "#chyby", label: "Chyby", icon: "mistakes", screens: ["mistakes", "review"] },
  { hash: "#nanecisto", label: "Nanečisto", icon: "mock", screens: ["mock"] },
  { hash: "#pokrok", label: "Pokrok", icon: "progress", screens: ["progress"] },
];

const shell = document.getElementById("app");
const main = document.getElementById("main");
const nav = document.getElementById("nav");

function today() {
  let dev = null;
  try {
    dev = localStorage.getItem("prijimacky:dev-today");
  } catch {
    // storage is blocked: use the real date
  }
  return dev || todayString();
}

const errorView = () => h("div", { class: "view", role: "alert" }, h("h1", null, LOAD_ERROR));

// Draws the navigation once and returns the function that keeps it current.
function makeNav(ctx) {
  const items = NAV.map((item) => {
    const badge = item.hash === "#chyby" ? h("span", { class: "badge" }) : null;
    const link = h("a", { class: "tab", href: item.hash },
      h("span", { class: "tab-icon" }, icon(item.icon), badge),
      h("span", null, item.label));
    return { ...item, link, badge };
  });
  nav.replaceChildren(...items.map((item) => item.link));

  return (route) => {
    const due = dueItems(ctx.mistakes(), ctx.today()).length;
    for (const { screens, link, badge } of items) {
      const at = screens.indexOf(route.mode ?? route.name);
      if (at < 0) link.removeAttribute("aria-current");
      else link.setAttribute("aria-current", at === 0 ? "page" : "true");
      if (!badge) continue;
      badge.hidden = due === 0;
      badge.textContent = due > 99 ? "99+" : String(due);
      if (due === 0) link.removeAttribute("aria-label");
      else link.setAttribute("aria-label", `Chyby, ${due} ${czPlural(due, ["úloha", "úlohy", "úloh"])} k opakování`);
    }
  };
}

// The tab order follows the layout: tabs below the content on a phone, the sidebar before it on a laptop.
function placeNav() {
  const wide = matchMedia("(min-width: 900px)");
  const place = () => (wide.matches ? shell.prepend(nav) : shell.append(nav));
  wide.addEventListener("change", place);
  place();
  nav.hidden = false;
}

function focusHeading() {
  const heading = main.querySelector("h1");
  if (!heading) return;
  heading.tabIndex = -1;
  heading.focus({ preventScroll: true });
}

async function start(catalog) {
  const loaded = loadState();
  const store = createStore(loaded.state);
  if (loaded.recovered) toast("Uložený pokrok byl poškozený, začínáme znovu. Kopie zůstala v prohlížeči.");

  let rendering = false;
  let shownDay = null;
  let shownView = null;

  // How many screens of this app are behind the current one in the history. A reload keeps the number.
  let depth = history.state?.depth ?? 0;
  history.replaceState({ depth }, "");

  const banks = new Map();
  const ctx = {
    catalog,
    available: new Set([...Object.keys(GENERATORS), ...catalog.bankIds]),
    banks,
    loadBank: bankLoader(banks),
    getState: store.get,
    // A change of the progress: a pure function, state => new state. Another open copy may have changed the state
    // meanwhile, so the change must not use a state read before.
    setState(change) {
      const before = store.replacements();
      const saved = store.set(change);
      if (store.replacements() !== before) home.remember(ctx);
      if (!saved) toast("Pokrok se nepodařilo uložit.");
      // a view that saves while it is being drawn already draws the new state
      if (!rendering) render();
      if (store.replacements() !== before) refreshWhen(loadReviewBanks());
      return saved;
    },
    // Replaces all the progress, or nothing: when it cannot be saved, the current one stays.
    restore(next) {
      if (!store.replace(next)) return false;
      home.remember(ctx);
      render();
      refreshWhen(loadReviewBanks());
      return true;
    },
    // the notebook without questions that no longer exist
    mistakes: (review = store.get().review) => askable(review, { generators: GENERATORS, bankIds: catalog.bankIds, banks }),
    today,
    navigate(hash) {
      if (location.hash === hash) showRoute();
      else location.hash = hash;
    },
    back(fallback) {
      if (depth > 0) history.back();
      else ctx.navigate(fallback);
    },
    redraw: () => render(),
    toast,
  };

  // Whether a question still exists is known only with its bank. A bank that fails to load is no reason to stop.
  const loadReviewBanks = () =>
    Promise.allSettled(banksOf(store.get().review.map((item) => item.ref), catalog.bankIds).map((id) => ctx.loadBank(id)));

  // Only screens that count the mistakes are drawn again. They have nothing typed to lose.
  function refresh() {
    const route = parseRoute(location.hash);
    if (route.name === "home" || route.name === "mistakes") render();
    else updateNav(route);
  }

  function refreshWhen(loading) {
    const before = store.replacements();
    loading.then(() => {
      if (store.replacements() === before) refresh();
    });
  }

  // Takes over what another open copy of the app saved. A running session keeps its question and what is typed.
  function syncCopies() {
    if (!store.sync()) return;
    home.remember(ctx);
    // before the first screen there is nothing to draw
    if (shownView && shownView !== session) render();
    else updateNav(parseRoute(location.hash));
    refreshWhen(loadReviewBanks());
  }

  const updateNav = makeNav(ctx);
  home.remember(ctx);

  function render() {
    const route = parseRoute(location.hash);
    const focused = main.contains(document.activeElement) ? document.activeElement : null;
    let view;
    shownView = VIEWS[route.name];
    rendering = true;
    try {
      view = shownView.render(ctx, route);
    } catch (err) {
      console.error(err);
      view = errorView();
    } finally {
      rendering = false;
    }
    main.replaceChildren(view);
    updateNav(route);
    shownDay = ctx.today();
    const title = main.querySelector("h1")?.textContent ?? "Přijímačky";
    document.title = title === "Přijímačky" ? title : `${title} · Přijímačky`;
    if (!focused) return;
    // redrawing must not drop the keyboard focus
    const same = focused.id ? document.getElementById(focused.id) : null;
    if (same) same.focus({ preventScroll: true });
    else focusHeading();
  }

  function showRoute() {
    closeDialogs();
    shownView?.leave?.();
    render();
    main.scrollTop = 0;
    focusHeading();
  }

  addEventListener("hashchange", () => {
    depth = history.state?.depth ?? depth + 1;
    history.replaceState({ depth }, "");
    showRoute();
  });
  addEventListener("storage", (event) => {
    if (event.key === STORAGE_KEY || event.key === null) syncCopies();
  });
  // Left open overnight: the countdown, the plan and the badge must be today's.
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) return;
    syncCopies();
    if (shownDay !== ctx.today()) refresh();
  });

  updateNav(parseRoute(location.hash));
  placeNav();
  const loading = loadReviewBanks();
  const loadedInTime = await settledWithin(loading, BANKS_WAIT);
  // the menu works meanwhile, so a screen may be there already
  if (shownView) refresh();
  else render();
  if (!loadedInTime) refreshWhen(loading);
}

try {
  await start(await loadCatalog());
} catch (err) {
  console.error(err);
  main.replaceChildren(errorView());
}

// Keep the app's files on the device so it opens without internet. A failure only means no offline use.
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}
