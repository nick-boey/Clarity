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

// Distances beyond the plateau edge, in map units. Steps widen out on the plain.
const levels = [0, 14, 30, 48, 68, 90, 114, 140, 168, 198, 230, 264, 300, 338, 378];
const margin = 560;

// Sample all visible plots on one grid. The nearest slope wins where two meet,
// so the contours can wrap around several contexts without crossing each other.
function landscape(plots, mapWidth, mapHeight) {
  // Limit the sample count on larger maps, retaining several samples across even the smallest plot.
  const step = Math.min(32, Math.max(8, Math.ceil(Math.sqrt((mapWidth * mapHeight) / 800000))));
  const cols = Math.ceil((mapWidth + margin * 2) / step) + 1;
  const rows = Math.ceil((mapHeight + margin * 2) / step) + 1;
  const field = new Float32Array(cols * rows).fill(margin);
  for (const { x, y, width, height } of plots) {
    const radius = 28;
    const right = x + width,
      bottom = y + height;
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
  }
  // Keep the rim close to the plot. Allow much rougher ridges, islands and
  // inlets in the gaps, then run out of contour levels at the outer fringe.
  for (let i = 0; i < field.length; i++) {
    const distance = field[i];
    if (distance >= margin || distance < 0) continue;
    const x = (i % cols) * step - margin,
      y = Math.floor(i / cols) * step - margin;
    const rim = 22 + noise(x / 108, y / 108) * 21 + noise(x / 43, y / 43) * 10 + noise(x / 18, y / 18) * 6;
    const relief =
      noise(x / 154, y / 154) * 108 +
      noise(x / 66, y / 66) * 72 +
      noise(x / 31, y / 31) * 44 +
      noise(x / 14, y / 14) * 24;
    field[i] = distance - rim + relief * Math.min(1, Math.max(0, (distance - 32) / 149));
  }

  // Trace a closed contour with the uphill sample on the left of each
  // directed grid edge. Interpolate the crossing between the two samples.
  function trace(start, level, seen) {
    let a = start,
      b = a + 1;
    let path = "M";
    do {
      const edge = b - a;
      if (edge === 1 && seen) seen[a] = 1;
      const t = (level - field[a]) / (field[b] - field[a]);
      const x = mix(a % cols, b % cols, t) * step - margin;
      const y = mix(Math.floor(a / cols), Math.floor(b / cols), t) * step - margin;
      path += x.toFixed(1) + "," + y.toFixed(1) + " ";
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
    return path + "Z";
  }

  // Every closed loop crosses at least one horizontal edge from high to low.
  function contours(level) {
    const seen = new Uint8Array(field.length);
    const rings = [];
    for (let i = 0; i < field.length - 1; i++) {
      if (field[i] <= level && field[i + 1] > level && !seen[i]) rings.push(trace(i, level, seen));
    }
    return rings.join("");
  }
  function outline(plot) {
    const col = Math.round((plot.x + plot.width / 2 + margin) / step);
    const row = Math.round((plot.y + plot.height / 2 + margin) / step);
    let i = row * cols + col;
    while (field[i + 1] <= 0) i++;
    return trace(i, 0);
  }
  return { contours, outline };
}

export function drawPlateaus(terrain, plots, width, height) {
  terrain.replaceChildren();
  if (!plots.length) return;
  const { contours, outline } = landscape(plots, width, height);
  for (let i = levels.length - 1; i > 0; i--) {
    const path = s("path", { d: contours(levels[i]), class: i % 4 === 0 ? "major" : null });
    path.style.setProperty("--height", (100 * (1 - smooth(i / levels.length))).toFixed(1) + "%");
    terrain.append(path);
  }
  for (const plot of plots) {
    plot.outline = outline(plot);
    plot.plateau = s("path", { d: plot.outline, class: "plateau-edge" });
    terrain.append(plot.plateau);
  }
}

// Trace the inside of each group. At a junction each contour turns into
// the next side of its own group, so neighbouring ridges never cross.
export function ridge(plot, left, top, right, bottom) {
  const corners = [
    [left, top],
    [right, top],
    [right, bottom],
    [left, bottom],
  ];
  const rings = [[], [], []];
  const point = (x, y) => x.toFixed(1) + "," + y.toFixed(1);
  const spacing = (x, y) => {
    const edge = Math.min(x - plot.x, plot.x + plot.width - x, y - plot.y, plot.y + plot.height - y);
    const taper = smooth(Math.min(1, Math.max(0, (edge + 20) / 75)));
    return 2 + taper * (5 + noise(x / 65, y / 65) * 5 + noise(x / 21, y / 21) * 3);
  };
  for (const [side, [x, y]] of corners.entries()) {
    const [u, v] = corners[(side + 1) % 4];
    const dx = Math.sign(u - x),
      dy = Math.sign(v - y);
    const length = Math.hypot(u - x, v - y);
    const bend = 34;
    for (let i = bend; i <= length - bend; i += 7) {
      const px = x + i * dx,
        py = y + i * dy;
      const gap = spacing(px, py);
      for (let j = 0; j < rings.length; j++) {
        const offset = gap * (j + 1);
        rings[j].push((i === bend ? "" : "L") + point(px - dy * offset, py + dx * offset));
      }
    }
    for (let j = 0; j < rings.length; j++) {
      const offset = spacing(u, v) * (j + 1);
      rings[j].push("Q" + point(u - (dx + dy) * offset, v + (dx - dy) * offset));
    }
  }
  return rings.map((ring) => "M" + ring.join(" ") + " " + ring[0] + "Z").join("");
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
