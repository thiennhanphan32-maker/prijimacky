// The detailed planet (WebGL2). It is built in small steps, so a screen never waits for it.
// Both kinds of globe have: step() => "more" | "wait" | "ready" | "failed", draw(...), dispose().
import { BAKE, SURFACE, VERTEX } from "./shaders.js";
import { CONTINENTS } from "../../lib/cities.js";
import { TILT } from "../../lib/planet.js";

const [BAKE_WIDTH, BAKE_HEIGHT, STRIP] = [2048, 1024, 64];

// Compiling and linking only starts here; the result is asked for later, so the browser can do it in the background.
function startProgram(gl, fragment) {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  return program;
}

function checkProgram(gl, program) {
  if (gl.getProgramParameter(program, gl.LINK_STATUS)) return;
  const logs = gl.getAttachedShaders(program).map((shader) => gl.getShaderInfoLog(shader));
  throw new Error([gl.getProgramInfoLog(program), ...logs].filter(Boolean).join("\n"));
}

export function createWebglGlobe(canvas) {
  let gl = null;
  let programs = [];
  let texture = null;
  let buffer = null;
  let uniforms = null;
  let sizeKey = "";

  // Each step does a little and returns the next one.
  function open() {
    gl = canvas.getContext("webgl2", { alpha: true, antialias: false, failIfMajorPerformanceCaveat: true });
    if (!gl || gl.isContextLost()) return null;
    if (!gl.getExtension("EXT_color_buffer_float") && !gl.getExtension("EXT_color_buffer_half_float")) return null;
    const parallel = gl.getExtension("KHR_parallel_shader_compile");
    programs = [startProgram(gl, BAKE), startProgram(gl, SURFACE)];
    return function wait() {
      if (parallel && !programs.every((p) => gl.getProgramParameter(p, parallel.COMPLETION_STATUS_KHR))) return wait;
      programs.forEach((p) => checkProgram(gl, p));
      return prepare;
    };
  }

  function prepare() {
    gl.bindVertexArray(gl.createVertexArray());
    texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, BAKE_WIDTH, BAKE_HEIGHT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    buffer = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) return null;
    gl.useProgram(programs[0]);
    gl.uniform2f(gl.getUniformLocation(programs[0], "sz"), BAKE_WIDTH, BAKE_HEIGHT);
    const continents = [CONTINENTS.ma, CONTINENTS.cj].flatMap((c) => [...c.v, c.r]);
    gl.uniform4fv(gl.getUniformLocation(programs[0], "con"), new Float32Array(continents));
    gl.viewport(0, 0, BAKE_WIDTH, BAKE_HEIGHT);
    gl.enable(gl.SCISSOR_TEST);
    return bake(0);
  }

  // a strip at a time, and the next one when the GPU has the last one: the whole terrain at once could block a weak
  // phone for seconds
  const bake = (y) => () => {
    gl.scissor(0, y, BAKE_WIDTH, STRIP);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    const done = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    return function wait() {
      if (gl.getSyncParameter(done, gl.SYNC_STATUS) !== gl.SIGNALED) return wait;
      gl.deleteSync(done);
      return y + STRIP < BAKE_HEIGHT ? bake(y + STRIP) : finish;
    };
  };

  function finish() {
    if (gl.getError() !== gl.NO_ERROR) return null;
    gl.disable(gl.SCISSOR_TEST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteFramebuffer(buffer);
    gl.deleteProgram(programs[0]);
    const surface = programs[1];
    gl.useProgram(surface);
    uniforms = Object.fromEntries(["lo2", "ctr", "R", "px"].map((name) => [name, gl.getUniformLocation(surface, name)]));
    gl.uniform2f(gl.getUniformLocation(surface, "la2"), Math.cos(TILT), Math.sin(TILT));
    sizeKey = "";
    return "ready";
  }

  let next = open;

  return {
    kind: "webgl",
    step() {
      if (next === "ready") return "ready";
      try {
        const before = next;
        next = next?.() ?? null;
        if (next === null || gl.isContextLost()) return "failed";
        if (next === "ready") return "ready";
        return next === before ? "wait" : "more";
      } catch (err) {
        console.warn("Planeta WebGL", err);
        next = null;
        return "failed";
      }
    },
    // Frees what it has on the GPU. The canvas cannot be used again.
    dispose() {
      next = null;
      if (!gl || gl.isContextLost()) return;
      if (texture) gl.deleteTexture(texture);
      if (buffer) gl.deleteFramebuffer(buffer);
      programs.forEach((p) => gl.deleteProgram(p));
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
    // scale: device pixels in one CSS pixel
    draw({ lon, layout: { cx, cy, r }, width, height, scale }) {
      const key = [cx, cy, r, width, height, scale].join();
      if (key !== sizeKey) {
        sizeKey = key;
        const [w, h] = [Math.round(width * scale), Math.round(height * scale)];
        if (canvas.width !== w) canvas.width = w;
        if (canvas.height !== h) canvas.height = h;
        gl.viewport(0, 0, w, h);
        gl.uniform2f(uniforms.ctr, cx * scale, h - cy * scale);
        gl.uniform1f(uniforms.R, r * scale);
        gl.uniform1f(uniforms.px, scale);
      }
      gl.uniform2f(uniforms.lo2, Math.cos(lon), Math.sin(lon));
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}
