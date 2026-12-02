// Which globe is drawn and which one is being built: WebGL, or the simple one when WebGL is missing or lost.

const MAX_RESTORES = 1; // in one run of the app: a context lost again and again must not be built again and again

export function createGlobePlan() {
  let shown = null;
  let next = "webgl";
  let restores = 0;
  let mayRestore = false;
  let restoreLater = false;

  return {
    shown: () => shown,
    next: () => next,
    // neither can be drawn
    over: () => shown === null && next === null,
    ready(kind) {
      shown = kind;
      next = kind === "simple" && restoreLater ? "webgl" : null;
      restoreLater = false;
    },
    failed(kind) {
      next = kind === "webgl" && shown === null ? "simple" : null;
    },
    // The WebGL context is lost. Returns whether it may be restored.
    lost() {
      mayRestore = shown === "webgl" && restores < MAX_RESTORES;
      restoreLater = false;
      if (shown === "webgl") shown = null;
      next = shown === null ? "simple" : null;
      return mayRestore;
    },
    restored() {
      if (!mayRestore) return;
      mayRestore = false;
      restores++;
      if (shown === "simple") next = "webgl";
      else restoreLater = true;
    },
  };
}
