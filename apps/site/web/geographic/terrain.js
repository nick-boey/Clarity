import { s } from "../dom.ts";

const mix = (a, b, t) => a + (b - a) * t;
const smooth = (t) => t * t * (3 - 2 * t);
function random(x, y) {
  const seed = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  const hash = Math.imul(seed ^ (seed >>> 13), 0x4bf19f61);
  return ((hash ^ (hash >>> 16)) >>> 0) / 4294967296 - 0.5;
}
function noise(x, y) {
  const i = Math.floor(x),
    j = Math.floor(y);
  const t = smooth(x - i);
  return mix(mix(random(i, j), random(i + 1, j), t), mix(random(i, j + 1), random(i + 1, j + 1), t), smooth(y - j));
}

// One height field measured downwards from the context rim (zero). Negative
// values are above it. Lower contours spread further apart on the plain.
const rise = 72;
const uplands = [-12, -21, -30];
const levels = [0, 14, 30, 48, 68, 90, 114, 140, 168, 198, 230, 264, 300, 338, 378];
const margin = 560;

// Sample all visible plots on one grid. The nearest slope wins where two meet,
// so the contours can wrap around several contexts without crossing each other.
function landscape(plots, mapWidth, mapHeight) {
  // Limit the sample count on larger maps, retaining several samples across even the smallest plot.
  const step = Math.min(20, Math.max(8, Math.ceil(Math.sqrt((mapWidth * mapHeight) / 800000))));
  const cols = Math.ceil((mapWidth + margin * 2) / step) + 1;
  const rows = Math.ceil((mapHeight + margin * 2) / step) + 1;
  const field = new Float32Array(cols * rows).fill(margin);
  const reach = 72;
  const channels = new Float32Array(field.length).fill(Infinity);
  const visible = new Set(plots.map((p) => p.id));
  for (const { x, y, width, height, divisions, parent } of plots) {
    const radius = 28;
    const right = x + width,
      bottom = y + height;
    if (!visible.has(parent))
      for (let row = Math.ceil(y / step); row * step <= bottom + margin * 2; row++) {
        const py = row * step - margin;
        const dy = Math.max(y + radius - py, py - bottom + radius, 0);
        for (let col = Math.ceil(x / step); col * step <= right + margin * 2; col++) {
          const px = col * step - margin;
          const dx = Math.max(x + radius - px, px - right + radius, 0);
          const i = row * cols + col;
          field[i] = Math.min(field[i], Math.sqrt(dx * dx + dy * dy) - radius);
        }
      }
    // The distance to the closest division controls erosion. At a junction
    // the branches share one floor.
    for (const line of divisions) {
      const left = line.x + margin,
        top = line.y + margin;
      const endX = left + line.dx,
        endY = top + line.dy;
      for (let row = Math.ceil((top - reach) / step); row * step <= endY + reach; row++) {
        const dy = Math.max(0, top - row * step, row * step - endY);
        for (let col = Math.ceil((left - reach) / step); col * step <= endX + reach; col++) {
          const dx = Math.max(0, left - col * step, col * step - endX);
          const i = row * cols + col;
          channels[i] = Math.min(channels[i], Math.sqrt(dx * dx + dy * dy));
        }
      }
    }
  }
  // Keep the rim close to the plot. Allow much rougher ridges, islands and
  // inlets in the gaps, then run out of contour levels at the outer fringe.
  for (let i = 0; i < field.length; i++) {
    const distance = field[i];
    if (distance >= margin) continue;
    const x = (i % cols) * step - margin,
      y = Math.floor(i / cols) * step - margin;
    const rim = 22 + noise(x / 108, y / 108) * 21 + noise(x / 43, y / 43) * 10 + noise(x / 18, y / 18) * 6;
    let slope = distance - rim;
    if (distance > 32) {
      const relief =
        noise(x / 154, y / 154) * 108 +
        noise(x / 66, y / 66) * 72 +
        noise(x / 31, y / 31) * 44 +
        noise(x / 14, y / 14) * 24;
      slope += relief * Math.min(1, (distance - 32) / 149);
    }
    if (distance < 0 || channels[i] < reach) {
      const broad = noise(x / 83, y / 83),
        fine = noise(x / 24, y / 24);
      // Even a coarse grid must sample the floor on both sides of the boundary.
      const halfWidth = Math.max(step * 3.6, 43 + broad * 29 + fine * 17);
      const valley = 1 - smooth(Math.min(1, channels[i] / halfWidth));
      // Keep the valley floor higher than the rim to keep each plateau connected.
      // The mouth also indents the rim and the first few downhill contours.
      const surface = mix(-40 + broad * 13 + fine * 9, -5 + fine * 3, valley);
      slope += valley * rim * 0.54 * (1 - smooth(Math.min(1, Math.max(0, distance / 108))));
      // Smooth maximum joins the valley to the outside slope without a seam.
      const blend = Math.max(0, 9 - Math.abs(slope - surface));
      slope = Math.max(slope, surface) + (blend * blend) / 36;
    }
    field[i] = slope;
  }

  // Raise each nested plateau on the same grid as its parent. The new
  // contour bands are above the highest natural relief of the previous
  // level. At the rim the field is exactly -depth * rise in both renderers.
  for (const { x, y, width, height, depth } of plots) {
    if (!depth) continue;
    const rim = -depth * rise;
    for (let row = Math.ceil((y + margin - 100) / step); row * step <= y + height + margin + 100; row++) {
      const py = row * step - margin;
      const dy = Math.max(y + 32 - py, py - y - height + 32, 0);
      for (let col = Math.ceil((x + margin - 100) / step); col * step <= x + width + margin + 100; col++) {
        const px = col * step - margin;
        const dx = Math.max(x + 32 - px, px - x - width + 32, 0);
        const relief = noise(px / 83, py / 83) * 17 + noise(px / 27, py / 27) * 9;
        const distance = Math.hypot(dx, dy) - 52 - relief;
        const i = row * cols + col;
        const valley = smooth(Math.min(1, channels[i] / reach));
        const top = rim - 6 - valley * (34 + relief);
        field[i] = Math.min(field[i], Math.max(rim + distance, top));
      }
    }
  }

  // Trace a closed contour with the uphill sample on the left of each
  // directed grid edge. Interpolate the crossing between the two samples.
  function trace(start, level, seen) {
    let a = start,
      b = a + 1;
    const ring = [];
    do {
      const edge = b - a;
      if (edge === 1 && seen) seen[a] = 1;
      // Keep the crossing on the open edge even when a sample lands exactly
      // on the slice. Adjacent cells then share one unambiguous intersection.
      const t = Math.max(0.001, Math.min(0.999, (level - field[a]) / (field[b] - field[a])));
      const x = mix(a % cols, b % cols, t) * step - margin;
      const y = mix(Math.floor(a / cols), Math.floor(b / cols), t) * step - margin;
      ring.push(x.toFixed(2) + "," + y.toFixed(2));
      const side = Math.abs(edge) === 1 ? edge * cols : -Math.sign(edge);
      const c = a + side,
        d = b + side;
      // At a saddle, split the cell according to the height at its centre.
      if (field[c] > level && (field[d] > level || field[a] + field[b] + field[c] + field[d] > 4 * level)) b = c;
      else if (field[d] <= level) a = d;
      else {
        a = c;
        b = d;
      }
    } while (a !== start || b !== start + 1);
    return ring;
  }

  // Every closed loop crosses at least one horizontal edge from high to low.
  function contours(level) {
    const seen = new Uint8Array(field.length);
    const rings = [];
    for (let i = 0; i < field.length - 1; i++) {
      if (field[i] <= level && field[i + 1] > level && !seen[i]) rings.push(trace(i, level, seen));
    }
    return rings;
  }
  function outline(plot) {
    const col = Math.round((plot.x + plot.width / 2 + margin) / step);
    const row = Math.round((plot.y + plot.height / 2 + margin) / step);
    let i = row * cols + col;
    const rim = -(plot.depth ?? 0) * rise;
    while (field[i + 1] <= rim) i++;
    return trace(i, rim);
  }
  return { contours, outline, grid: { field, cols, rows, step, margin } };
}

const closed = (ring) => "M" + ring.join(" ") + " Z";

// A contour drawn as one path costs the same for every part of the screen
// that is repainted, however little of it is in view. Cut each one into
// lines that stay within a square of the map, so that only those nearby are drawn.
const square = 420;
function lines(rings) {
  const squares = new Map();
  for (const ring of rings) {
    let current;
    let from = ring.at(-1);
    let [x, y] = from.split(",").map(Number);
    for (const to of ring) {
      const [nextX, nextY] = to.split(",").map(Number);
      const key = Math.floor((x + nextX) / 2 / square) + "," + Math.floor((y + nextY) / 2 / square);
      if (key !== current?.key) {
        current = squares.get(key);
        if (!current) squares.set(key, (current = { key, d: [] }));
        current.d.push("M" + from);
      }
      current.d.push(to);
      from = to;
      x = nextX;
      y = nextY;
    }
  }
  return Array.from(squares.values(), ({ d }) => d.join(" "));
}

export function drawPlateaus(terrain, plots, width, height) {
  terrain.replaceChildren();
  if (!plots.length) return undefined;
  const { contours, outline, grid } = landscape(plots, width, height);
  const bands = new Map();
  // The filled slope is one closed shape. Its outline is drawn separately, in pieces.
  function slope(level, kind, shade) {
    // WebGL reads both styles. Only SVG needs the actual contour paths.
    const path = s("path", { class: kind });
    if (shade) path.style.setProperty("--height", shade);
    const nested = level <= -rise + 14;
    if (nested) path.classList.add("elevation");
    const stroke = s("path", { class: ["contour", kind === "upland" ? "high" : kind, nested && "elevation-line"] });
    terrain.append(path, stroke);
    bands.set(level, { path, stroke });
  }
  for (let i = levels.length - 1; i > 0; i--) {
    slope(
      levels[i],
      i === levels.length - 1 ? "fringe" : i % 4 === 0 ? "major" : null,
      (79 * (1 - smooth(i / levels.length))).toFixed(1) + "%",
    );
  }
  for (const plot of plots) {
    const ring = outline(plot);
    plot.outline = closed(ring);
    plot.outlinePoints = ring.map((point) => {
      const [x, y] = point.split(",").map(Number);
      return { x, y };
    });
    plot.plateau = s("path", { d: plot.outline, class: "plateau-edge" });
    terrain.append(plot.plateau);
  }
  const high = [...uplands];
  for (let depth = 1; depth <= Math.max(...plots.map((p) => p.depth ?? 0)); depth++) {
    const rim = -depth * rise;
    high.push(rim + 14, rim + 7, rim, ...uplands.map((level) => rim + level));
  }
  for (const level of high) slope(level, "upland");
  return {
    ...grid,
    plots,
    levels: levels.toReversed().concat(high),
    svg() {
      for (const [level, { path, stroke }] of bands) {
        const rings = contours(level);
        path.setAttribute("d", rings.map(closed).join(""));
        stroke.replaceWith(...lines(rings).map((d) => s("path", { d, class: stroke.getAttribute("class") })));
      }
      bands.clear();
    },
  };
}

// The reading pages outside the map use a flat column with textured margins.
export function mountTerrain(main) {
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  canvas.className = "terrain";
  document.body.prepend(canvas);
  const scheme = matchMedia("(prefers-color-scheme: dark)");
  let pending = 0;

  const redraw = () => {
    cancelAnimationFrame(pending);
    pending = requestAnimationFrame(() => {
      const theme = document.documentElement.dataset.theme;
      const dark = theme ? theme === "dark" : scheme.matches;
      const world = main.querySelector(".explore-map .model-world");
      if (world) return;
      const box = canvas.getBoundingClientRect();
      if (!box.width || !box.height) return;
      const { left, right } = (main.querySelector(".view") ?? main).getBoundingClientRect();
      drawTerrain(canvas, box, dark, {
        left,
        right,
      });
    });
  };
  new ResizeObserver(redraw).observe(canvas);
  scheme.addEventListener("change", redraw);
  new MutationObserver(redraw).observe(document.documentElement, { attributeFilter: ["data-theme"] });
}
function drawTerrain(canvas, box, dark, area) {
  const mobile = box.width <= 880;
  const scale = Math.min(devicePixelRatio, 2, Math.sqrt(32e5 / (box.width * box.height)));
  const width = (canvas.width = Math.ceil(box.width * scale));
  const height = (canvas.height = Math.ceil(box.height * scale));
  const transition = mobile ? 44 : 105;
  const step = 3;
  const columns = Math.ceil(width / scale / step) + 2;
  const rows = Math.ceil(height / scale / step) + 2;
  const field = new Float32Array(columns * rows);
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < columns; col++) {
      const x = col * step,
        y = row * step;
      const roughness =
        noise(x / 148, y / 148) * 13 +
        noise(x / 64, y / 64) * 5 +
        noise(x / 29, y / 29) * 2.8 +
        noise(x / 13, y / 13) * 1.1 +
        noise(x / 5, y / 5) * 0.65;
      const distance = Math.max(area.left - x, x - area.right);
      const slope = smooth(Math.min(1, Math.max(0, (distance + roughness * 3) / transition)));
      // A few faint, irregular steps remain under the typography.
      const lowland = 2.6 + 0.22 * roughness + noise(x / 71, y / 71) * 1.8;
      const relief = 11 + roughness;
      field[row * columns + col] = mix(lowland, relief, slope);
    }
  }
  const brush = canvas.getContext("2d");
  const image = brush.createImageData(width, height);
  for (let py = 0; py < height; py++) {
    const y = py / (step * scale),
      j = Math.floor(y),
      fy = y - j;
    for (let px = 0; px < width; px++) {
      const x = px / (step * scale),
        i = Math.floor(x),
        fx = x - i;
      const index = j * columns + i;
      const a = field[index],
        b = field[index + 1],
        c = field[index + columns],
        d = field[index + columns + 1];
      const z = mix(mix(a, b, fx), mix(c, d, fx), fy);
      const dx = mix(b - a, d - c, fy),
        dy = mix(c - a, d - b, fx);
      const major = Math.round(z) % 5 === 0;
      const distance = (Math.abs(z - Math.round(z)) * step) / Math.max(0.005, Math.sqrt(dx * dx + dy * dy));
      const strength = mix(0.27, 0.62, smooth(Math.min(1, Math.max(0, (z - 4) / 5))));
      const line = Math.max(0, 1 - distance / (major ? 1.15 : 0.8)) * (major ? 0.52 : 0.3) * strength;
      const tint = Math.min(1, Math.max(0, (z - 2) / 30));
      const p = (py * width + px) * 4;
      if (dark) {
        image.data[p] = mix(24 + 21 * tint, 138, line);
        image.data[p + 1] = mix(29 + 49 * tint, 177, line);
        image.data[p + 2] = mix(28 + 34 * tint, 146, line);
      } else {
        image.data[p] = mix(252 - 80 * tint, 57, line);
        image.data[p + 1] = mix(248 - 44 * tint, 83, line);
        image.data[p + 2] = mix(237 - 53 * tint, 65, line);
      }
      image.data[p + 3] = 255;
    }
  }
  brush.putImageData(image, 0, 0);
}
