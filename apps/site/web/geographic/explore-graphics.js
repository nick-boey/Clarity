import { h } from "../dom.ts";
import { webglMap } from "./explore-webgl.js";

const preference = "clarity:map-graphics";
let mode;
try {
  const saved = localStorage.getItem(preference);
  if (saved === "svg" || saved === "webgl") mode = saved;
} catch {
  // Standalone files may have no storage.
}

function softwareRendering(gl) {
  const debug = gl.getExtension("WEBGL_debug_renderer_info");
  const renderer = gl.getParameter(debug?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER);
  return /swiftshader|llvmpipe|softpipe|swrast|software (?:renderer|rasterizer)|basic render driver|\bwarp\b/i.test(
    renderer,
  );
}

// Enclose all camera keyframes, including the midpoint of a long journey. With uniform scale and translation,
// each intermediate viewport lies inside their union, even if the compositor
// advances the animation while the main thread is busy.
function region(view, frames, width, height) {
  const { x, y, scale } = view;
  let left = -x / scale,
    top = -y / scale;
  let right = (width - x) / scale,
    bottom = (height - y) / scale;
  for (const frame of frames ?? []) {
    const m = new DOMMatrix(frame.transform);
    left = Math.min(left, -m.e / m.a);
    top = Math.min(top, -m.f / m.a);
    right = Math.max(right, (width - m.e) / m.a);
    bottom = Math.max(bottom, (height - m.f) / m.a);
  }
  return [left, top, right - left, bottom - top];
}

export function mapGraphics(root, panel) {
  const select = h("select", {}, h("option", { value: "webgl" }, "WebGL 2"), h("option", { value: "svg" }, "SVG"));
  select.value = mode ?? "webgl";
  const status = h("p", { role: "status", hidden: true });
  const setting = h("div", { class: "graphics-setting" }, h("label", {}, "Map graphics", select), status);
  const scheme = matchMedia("(prefers-color-scheme: dark)");
  let shell, grid, canvas, gl, draw, view, frames, cached;
  let folding = false,
    tracing;
  let dirty = true;
  let width = 0,
    height = 0;

  function release() {
    styles.disconnect();
    scheme.removeEventListener("change", refresh);
    shell?.classList.remove("webgl");
    canvas?.removeEventListener("webglcontextlost", contextLost);
    canvas?.remove();
    if (gl && !gl.isContextLost()) gl.getExtension("WEBGL_lose_context")?.loseContext();
    canvas = gl = draw = cached = undefined;
    dirty = true;
  }

  function fallback(message = "WebGL 2 unavailable. Using SVG.") {
    release();
    grid?.svg();
    select.value = "svg";
    status.textContent = message;
    status.hidden = false;
  }

  function contextLost() {
    fallback();
  }

  function refresh() {
    dirty = true;
    paint();
  }

  // Watch visual changes, excluding the camera transform and panning state.
  // No SVG geometry or computed styles are read on the gesture path.
  const styles = new MutationObserver((records) => {
    if (
      records.some(({ target, oldValue }) => {
        if (target === panel || target === root) {
          const before = (oldValue ?? "").split(" ");
          return ["edges-off", "edges-selected", "show-changes", "focused", "area-selected"].some(
            (name) => target.classList.contains(name) !== before.includes(name),
          );
        }
        return true;
      })
    )
      refresh();
  });

  function start() {
    canvas = h("canvas", { class: "map-surface", "aria-hidden": "true" });
    const options = { alpha: false, depth: false, antialias: false };
    gl = canvas.getContext("webgl2", { ...options, failIfMajorPerformanceCaveat: !mode });
    const caveat = !gl && !mode;
    // If the browser refused the faster context, distinguish a performance caveat from unavailable WebGL.
    if (caveat) gl = canvas.getContext("webgl2", options);
    if (!gl) return fallback();
    if (!mode && softwareRendering(gl)) return fallback("WebGL 2 uses software rendering. Using SVG.");
    if (caveat) return fallback("WebGL 2 reports reduced performance. Using SVG.");
    canvas.addEventListener("webglcontextlost", contextLost);
    draw = webglMap(gl, shell);
    shell.prepend(canvas);
    shell.classList.add("webgl");
    for (const el of [root, panel]) styles.observe(el, { attributeFilter: ["class"], attributeOldValue: true });
    styles.observe(shell, { attributeFilter: ["class"] });
    styles.observe(shell.querySelector(".model-drawing"), { attributeFilter: ["class"], subtree: true });
    styles.observe(document.documentElement, { attributeFilter: ["data-theme"] });
    scheme.addEventListener("change", refresh);
  }

  function paint() {
    if (select.value !== "webgl" || !view || !width || !height || !shell?.isConnected) return;
    if (!grid) return release();
    try {
      if (!draw) {
        start();
        if (!draw) return;
      }
      const [x, y, w, span] = region(view, frames, width, height);
      // Reuse the same surface for short pans and small zoom steps. Always
      // refine at rest. Its CSS transform inverts exactly the shader bounds,
      // so rebasing cannot change the position of a point relative to a node.
      const ratio = Math.min(devicePixelRatio, 2, Math.sqrt(4e6 / (width * height)), 3180 / Math.max(width, height));
      const unit = Math.min(5, 1 / view.scale);
      if (
        !dirty &&
        cached &&
        cached.ratio === ratio &&
        x >= cached.x &&
        y >= cached.y &&
        x + w <= cached.right &&
        y + span <= cached.bottom &&
        (cached.scale === view.scale || (view.moving && view.scale < 1.45 * cached.scale))
      )
        return;
      const pad = 0.14;
      const left = x - pad * w,
        top = y - pad * span;
      const sw = w * (1 + 2 * pad),
        sh = span * (1 + 2 * pad);
      const cols = Math.ceil(width * (1 + 2 * pad) * ratio),
        rows = Math.ceil(height * (1 + 2 * pad) * ratio);
      if (canvas.width !== cols) canvas.width = cols;
      if (canvas.height !== rows) canvas.height = rows;
      canvas.style.transform = "translate3d(" + left + "px," + top + "px,0) scale(" + sw / cols + "," + sh / rows + ")";
      if (dirty) styles.takeRecords();
      draw([left, top, sw, sh], unit, grid, dirty, !folding && !tracing && !panel.classList.contains("edges-off"));
      cached = { x: left, y: top, right: left + sw, bottom: top + sh, scale: view.scale, ratio };
      dirty = false;
    } catch (error) {
      console.warn("Map graphics fell back to SVG", error);
      fallback();
    }
  }

  select.addEventListener("change", () => {
    mode = select.value;
    status.hidden = true;
    if (mode === "svg") {
      release();
      grid?.svg();
    } else refresh();
    try {
      localStorage.setItem(preference, mode);
    } catch {
      // Keep the choice in memory.
    }
  });
  new ResizeObserver(([entry]) => {
    ({ width, height } = entry.contentRect);
    if (!panel.isConnected) release();
    else {
      cached = undefined;
      paint();
    }
  }).observe(panel);
  root.addEventListener("mapchange", ({ detail }) => {
    if (detail.view) view = { ...detail.view, moving: detail.moving };
    if (frames && !detail.flightFrames) cached = undefined;
    frames = detail.flightFrames;
    paint();
  });

  return {
    setting,
    scene(world, landscape) {
      shell = world;
      grid = landscape;
      if (select.value === "svg") grid?.svg();
      dirty = true;
    },
    // Changing edge visibility also draws lines, independently of a fold.
    async trace(effects) {
      if (!effects.length) return;
      tracing = effects;
      shell.classList.add("tracing");
      if (draw) refresh();
      await Promise.allSettled(effects.map((effect) => effect.finished));
      if (tracing !== effects) return;
      tracing = undefined;
      shell.classList.remove("tracing");
      if (draw) refresh();
    },
    // The strokes and their SVG hit areas share the nodes' timeline.
    // Keep them in SVG across both halves of a fold, including interruptions.
    fold(active) {
      if (folding === active) return;
      folding = active;
      shell.classList.toggle("folding", active);
      if (draw) refresh();
    },
  };
}
