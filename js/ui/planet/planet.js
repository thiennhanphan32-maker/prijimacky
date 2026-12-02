// The planet on the home screen: turning, choosing a city and the label. There is one planet for the whole life of
// the app: the screen is drawn again and again, but it always gets the same element, so the terrain is baked once.
import { announce, h } from "../dom.js";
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
const WIDE = matchMedia("(min-width: 900px)");
const STILL = matchMedia("(prefers-reduced-motion: reduce)");

export function createPlanet({ onOpen }) {
  const glCanvas = h("canvas", { class: "planet-canvas planet-globe", "aria-hidden": "true" });
  const canvas = h("canvas", { class: "planet-canvas", "aria-hidden": "true" });
  const stage = h("div", { id: "planet", class: "planet-stage", tabindex: "0", role: "application" }, glCanvas, canvas);
  const labelName = h("p", { class: "city-name" });
  const labelState = h("p", { class: "city-state" });
  const labelLink = h("a", { id: "city-link", class: "city-link" }, "Otevřít téma");
  const label = h("div", { class: "city-label", hidden: true }, labelName, labelState, labelLink);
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

  let globe = null;
  let ready = false;
  let building = 0;
  let glBroken = false;
  let frame = 0;
  let moving = false;
  let rest = 0;
  let motion = null; // (time) => whether to go on
  let toLight = []; // ids waiting until the globe is ready
  let lighting = null; // { ids, done }

  const visible = () => element.isConnected && !document.hidden;

  // ---- building the globe, a little at a time

  function build() {
    building = 0;
    if (!visible() || ready) return;
    globe ??= glBroken ? createFallbackGlobe() : createWebglGlobe(glCanvas);
    const result = globe.step();
    if (result === "failed") {
      if (glBroken) return; // not even the simple one: the plain disc stays
      glBroken = true;
      globe = null;
    }
    if (result === "ready") {
      ready = true;
      element.dataset.globe = globe.kind;
      startLight();
      return ask();
    }
    buildLater(result === "wait" ? 40 : 8);
  }

  function buildLater(ms) {
    if (!building && !ready) building = setTimeout(build, ms);
  }

  function dropGlobe(broken) {
    globe = null;
    ready = false;
    glBroken = broken;
    delete element.dataset.globe;
    ask();
    buildLater(0);
  }

  glCanvas.addEventListener("webglcontextlost", (event) => {
    event.preventDefault(); // so it can be restored
    if (!glBroken) dropGlobe(true);
  });
  glCanvas.addEventListener("webglcontextrestored", () => dropGlobe(false));

  // ---- drawing: only when something changed

  function ask() {
    if (!frame) frame = requestAnimationFrame(draw);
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
      glow: (i) => (lighting?.ids.has(model.cities[i].id) ? lighting.done : toLight.includes(model.cities[i]?.id) ? 0 : null),
    };
    const [w, hh] = [Math.round(size.width * device), Math.round(size.height * device)];
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== hh) canvas.height = hh;
    k.setTransform(device, 0, 0, device, 0, 0);
    k.clearRect(0, 0, size.width, size.height);
    drawSky(k, view);
    if (!ready) drawPlaceholder(k, view);
    else if (globe.kind === "webgl") globe.draw(view);
    else globe.draw(k, view);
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
      if (i < 0 && label.contains(document.activeElement)) stage.focus({ preventScroll: true });
      label.hidden = i < 0;
    }
    if (i < 0) return;
    if (!labelSize) {
      const city = model.cities[i];
      labelName.textContent = city.name;
      labelState.textContent = city.word;
      labelLink.href = `#tema/${city.id}`;
      labelLink.setAttribute("aria-label", `Otevřít téma ${city.name}`);
      labelSize = { width: label.offsetWidth, height: label.offsetHeight };
    }
    const { x, y } = labelPlace(points[i], labelSize, { ...size, top: layout.top });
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

  stage.addEventListener("pointerdown", (event) => {
    if (drag || event.button !== 0) return;
    stopMotion();
    drag = { id: event.pointerId, x: event.clientX, time: event.timeStamp, x0: event.clientX, y0: event.clientY, far: 0, speed: 0 };
    stage.setPointerCapture(event.pointerId);
  });

  stage.addEventListener("pointermove", (event) => {
    if (drag?.id !== event.pointerId) return;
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
    if (label.contains(document.activeElement)) stage.focus({ preventScroll: true });
    select(-1);
  });

  // ---- a newly learned topic

  function startLight() {
    if (toLight.length === 0 || !ready || !layout) return;
    const ids = new Set(toLight);
    const first = model.cities.findIndex((city) => ids.has(city.id));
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
    const start = performance.now();
    lighting = { ids, done: 0 };
    motion = (time) => {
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
      selected = id === undefined ? -1 : model.cities.findIndex((city) => city.id === id);
      shown = null; // the label is made again
      stage.setAttribute("aria-label", `Planeta. ${model.text} Šipkami doleva a doprava procházíš témata, Enter téma otevře.`);
      if (!listening) {
        listening = true;
        resizes.observe(stage);
        document.addEventListener("visibilitychange", onVisibility);
      }
      requestAnimationFrame(measure);
      // the screen is painted first
      requestAnimationFrame(() => buildLater(60));
    },
    light(ids) {
      toLight = ids;
      startLight();
    },
    // Another screen is shown.
    leave() {
      stopMotion();
      toLight = [];
      drag = null;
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
