// The planet on the home screen: turning, choosing a city and the label. There is one planet for the whole life of
// the app: the screen is drawn again and again, but it always gets the same element, so the terrain is baked once.
import { announce, h, icon } from "../dom.js";
import { createGlobePlan } from "../../lib/globes.js";
import { EDGE, hitCity, labelPlace, lonOf, nearTurn, planetLayout, stepCity } from "../../lib/planet.js";
import { createWebglGlobe } from "./webgl.js";
import { createFallbackGlobe } from "./fallback.js";
import { drawCities, drawPlaceholder, drawSky } from "./overlay.js";

const START_LON = 0.17;
const MAX_SCALE = 2;
const MOVING_SCALE = 1.2; // lower resolution while it moves
const REST_MS = 160;
const LIGHT_MS = 900;
const TAP_MOVE = 6;
const SHEET_OVERLAP = 24; // on a phone the sheet covers this much of the stage, see .sheet
const WIDE = matchMedia("(min-width: 900px)");
const STILL = matchMedia("(prefers-reduced-motion: reduce)");

export function createPlanet({ onOpen }) {
  const glCanvas = h("canvas", { class: "planet-canvas planet-globe", "aria-hidden": "true" });
  const canvas = h("canvas", { class: "planet-canvas", "aria-hidden": "true" });
  const stage = h("div", { id: "planet", class: "planet-stage", tabindex: "0", role: "application" }, glCanvas, canvas);
  const labelName = h("span", { class: "city-name" });
  const labelState = h("span", { class: "city-state" });
  const label = h("a", { id: "city-link", class: "city-label", hidden: true },
    h("span", { class: "city-text" }, labelName, " ", labelState),
    icon("next"));
  const element = h("div", { class: "planet" }, stage, label);
  const k = canvas.getContext("2d");

  let model = { cities: [], roads: [], stops: new Set(), percent: 0, text: "", header: null };
  let size = { width: 0, height: 0 };
  let layout = null;
  let points = [];
  let lon = START_LON;
  let selected = -1;
  let dismissed = false; // Escape also hides the label of today's city
  let shown = -1;
  let labelSize = null;

  let building = 0;
  let frame = 0;
  let moving = false;
  let rest = 0;
  let motion = null; // (time) => whether to go on
  let toLight = []; // [{ id, from }] waiting until the globe is ready; from: the kind it had before
  let lighting = null; // { cities: Map id => from, done }

  const visible = () => element.isConnected && !document.hidden;

  // ---- building the globe, a little at a time

  const plan = createGlobePlan();
  const globes = { webgl: null, simple: null };
  const makers = { webgl: () => createWebglGlobe(glCanvas), simple: createFallbackGlobe };

  function build() {
    building = 0;
    const kind = plan.next();
    if (!visible() || !kind) return;
    globes[kind] ??= makers[kind]();
    const result = globes[kind].step();
    if (result === "failed") {
      dropGlobe(kind);
      plan.failed(kind);
      if (plan.over()) toLight = []; // only the plain disc stays
      ask();
    }
    if (result === "ready") {
      plan.ready(kind);
      showGlobe();
      startLight();
    }
    buildLater(result === "wait" ? 16 : 4);
  }

  function buildLater(ms) {
    if (!building && plan.next()) building = setTimeout(build, ms);
  }

  function dropGlobe(kind) {
    globes[kind]?.dispose();
    globes[kind] = null;
  }

  // which canvas is seen
  function showGlobe() {
    if (plan.shown()) element.dataset.globe = plan.shown();
    else delete element.dataset.globe;
    ask();
  }

  glCanvas.addEventListener("webglcontextlost", (event) => {
    if (!globes.webgl) return; // we let it go ourselves
    globes.webgl = null; // what it had is gone with the context
    if (plan.lost()) event.preventDefault(); // so it can be restored
    showGlobe();
    buildLater(0);
  });

  glCanvas.addEventListener("webglcontextrestored", () => {
    plan.restored();
    buildLater(0);
  });

  // ---- drawing: only when something changed

  function ask() {
    if (!frame) frame = requestAnimationFrame(draw);
  }

  // A newly lit city: what it was before, and how far (0 to 1) the light is.
  function glow(i) {
    const { id } = model.cities[i];
    if (lighting?.cities.has(id)) return { from: lighting.cities.get(id), done: lighting.done };
    const waiting = toLight.find((city) => city.id === id);
    return waiting ? { from: waiting.from, done: 0 } : null;
  }

  function draw(time) {
    frame = 0;
    if (!visible() || !layout) return;
    if (motion && !motion(time)) {
      motion = null;
      settle();
    }
    const device = Math.min(devicePixelRatio || 1, MAX_SCALE);
    const view = {
      ...model, ...size, layout, lon, selected,
      scale: moving ? Math.min(device, MOVING_SCALE) : device,
      glow,
    };
    const [w, hh] = [Math.round(size.width * device), Math.round(size.height * device)];
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== hh) canvas.height = hh;
    k.setTransform(device, 0, 0, device, 0, 0);
    k.clearRect(0, 0, size.width, size.height);
    drawSky(k, view);
    const kind = plan.shown();
    if (kind === "webgl") globes.webgl.draw(view);
    else if (kind === "simple") globes.simple.draw(k, view);
    else drawPlaceholder(k, view);
    points = drawCities(k, view);
    showLabel();
    if (motion) ask();
  }

  function moved() {
    moving = true;
    clearTimeout(rest);
    rest = setTimeout(settle, REST_MS);
  }

  function settle() {
    clearTimeout(rest);
    if (!moving) return;
    moving = false;
    ask();
  }

  function measure() {
    size = { width: stage.clientWidth, height: stage.clientHeight };
    if (size.width === 0 || size.height === 0) return;
    const top = model.header ? model.header.offsetTop + model.header.offsetHeight : 0;
    layout = { ...planetLayout({ ...size, top, wide: WIDE.matches }), top };
    labelSize = null;
    ask();
  }

  const resizes = new ResizeObserver(measure);

  // ---- the chosen city

  // Nothing chosen: the first of today's cities that can be seen.
  function cityToShow() {
    if (selected >= 0) return points[selected]?.z > EDGE ? selected : -1;
    if (dismissed || lighting) return -1;
    return model.cities.findIndex((city, i) => model.stops.has(city.id) && points[i]?.z > 0.25);
  }

  function showLabel() {
    const i = cityToShow();
    if (i !== shown) {
      shown = i;
      labelSize = null;
      if (i < 0 && document.activeElement === label) stage.focus({ preventScroll: true });
      label.hidden = i < 0;
    }
    if (i < 0) return;
    if (!labelSize) {
      const city = model.cities[i];
      labelName.textContent = city.name;
      labelState.textContent = city.word;
      label.href = `#tema/${city.id}`;
      labelSize = { width: label.offsetWidth, height: label.offsetHeight };
    }
    const { x, y } = labelPlace(points[i], labelSize, { ...size, height: size.height - (WIDE.matches ? 0 : SHEET_OVERLAP), top: layout.top });
    label.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
  }

  function select(i) {
    selected = i;
    dismissed = i < 0;
    if (i >= 0) announce(`${model.cities[i].name}, ${model.cities[i].word}`);
    ask();
  }

  function stopMotion() {
    motion = null;
    if (lighting) lighting = null;
  }

  function turnTo(i) {
    lon = nearTurn(lon, lonOf(model.cities[i].v));
  }

  // ---- finger, mouse and keyboard

  let drag = null;

  function endDrag() {
    const id = drag?.id;
    drag = null;
    if (id !== undefined && stage.hasPointerCapture(id)) stage.releasePointerCapture(id);
  }

  stage.addEventListener("pointerdown", (event) => {
    // a second finger: the browser zooms, the planet stays
    if (drag && event.pointerId !== drag.id) return endDrag();
    if (!event.isPrimary || event.button !== 0) return;
    stopMotion();
    drag = { id: event.pointerId, x: event.clientX, time: event.timeStamp, x0: event.clientX, y0: event.clientY, far: 0, speed: 0 };
    stage.setPointerCapture(event.pointerId);
  });

  stage.addEventListener("pointermove", (event) => {
    if (drag?.id !== event.pointerId) return;
    if (event.buttons === 0) return endDrag(); // it was lifted somewhere else
    const dx = event.clientX - drag.x;
    drag.far = Math.max(drag.far, Math.hypot(event.clientX - drag.x0, event.clientY - drag.y0));
    if (drag.far < TAP_MOVE) return;
    drag.speed = dx / Math.max(1, event.timeStamp - drag.time);
    drag.x = event.clientX;
    drag.time = event.timeStamp;
    lon -= dx / layout.r;
    moved();
    ask();
  });

  stage.addEventListener("pointerup", (event) => {
    if (drag?.id !== event.pointerId) return;
    const { far, speed, time } = drag;
    drag = null;
    if (far < TAP_MOVE) {
      const box = stage.getBoundingClientRect();
      return select(hitCity(points, event.clientX - box.left, event.clientY - box.top));
    }
    // a finger that stopped before it was lifted does not throw
    if (STILL.matches || event.timeStamp - time > 80) return;
    coast(speed);
  });

  for (const type of ["pointercancel", "lostpointercapture"]) {
    stage.addEventListener(type, (event) => {
      if (drag?.id === event.pointerId) drag = null;
    });
  }

  function coast(speed) {
    let last = performance.now();
    motion = (time) => {
      const ms = Math.max(0, Math.min(32, time - last));
      last = time;
      lon -= (speed * ms) / layout.r;
      speed *= Math.exp(-ms / 240);
      moved();
      return Math.abs(speed) > 0.02;
    };
    ask();
  }

  stage.addEventListener("keydown", (event) => {
    if (event.ctrlKey || event.altKey || event.metaKey) return;
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (step && model.cities.length > 0) {
      event.preventDefault();
      stopMotion();
      const next = stepCity(selected < 0 ? shown ?? -1 : selected, step, model.cities.length);
      turnTo(next);
      select(next);
    } else if (event.key === "Enter" && shown !== null && shown >= 0) {
      event.preventDefault();
      onOpen(model.cities[shown].id);
    }
  });

  element.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || label.hidden) return;
    if (document.activeElement === label) stage.focus({ preventScroll: true });
    select(-1);
  });

  // ---- a newly learned topic

  function startLight() {
    if (toLight.length === 0 || !plan.shown() || !layout || !element.isConnected) return;
    const lit = new Map(toLight.map(({ id, from }) => [id, from]));
    const first = model.cities.findIndex((city) => lit.has(city.id));
    toLight = [];
    if (first < 0) return;
    stopMotion();
    selected = first;
    dismissed = false;
    const from = lon;
    turnTo(first);
    if (STILL.matches) return ask();
    const to = lon;
    lon = from;
    let start = null;
    lighting = { cities: lit, done: 0 };
    motion = (time) => {
      start ??= time;
      const part = Math.max(0, Math.min(1, (time - start) / LIGHT_MS));
      lon = from + (to - from) * (1 - (1 - part) ** 4);
      if (lighting) lighting.done = Math.max(0, (part - 0.4) / 0.6);
      if (part < 0.6) moved();
      if (part < 1) return true;
      lighting = null;
      return false;
    };
    ask();
  }

  function onVisibility() {
    if (!visible()) return;
    ask();
    buildLater(0);
  }

  let listening = false;

  return {
    element,
    // Draws this model. The element must be on the page in the next frame.
    update(next) {
      const id = model.cities[selected]?.id;
      model = next;
      endDrag();
      // the progress may have changed while they were waiting
      toLight = toLight.filter(({ id: known }) => model.cities.some((city) => city.id === known && city.kind === "strong"));
      selected = id === undefined ? -1 : model.cities.findIndex((city) => city.id === id);
      shown = null; // the label is made again
      stage.setAttribute("aria-label", `Planeta. ${model.text} Šipkami doleva a doprava procházíš témata, Enter téma otevře.`);
      if (!listening) {
        listening = true;
        resizes.observe(stage);
        document.addEventListener("visibilitychange", onVisibility);
      }
      requestAnimationFrame(() => {
        measure();
        startLight();
      });
      // the screen is painted first
      requestAnimationFrame(() => buildLater(60));
    },
    // Cities of newly learned topics: [{ id, from: the kind before }]. They wait until the globe is ready.
    light(cities) {
      toLight = [...toLight, ...cities];
    },
    // The progress was replaced: nothing was learned.
    forget() {
      toLight = [];
      stopMotion();
    },
    // Another screen is shown.
    leave() {
      stopMotion();
      endDrag();
      dismissed = false;
      clearTimeout(rest);
      clearTimeout(building);
      cancelAnimationFrame(frame);
      [moving, building, frame] = [false, 0, 0];
      resizes.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      listening = false;
    },
  };
}
