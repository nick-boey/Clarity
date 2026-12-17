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

// Sample the rounded plot once. Every level uses the same outward normals.
// Vary the spacing along each normal without changing the order of the rings.
// The last ring stops inside half the narrowest gap between adjacent plots.
export function plateau({ x: left, y: top, width, height }) {
  const group = s("g");
  const radius = Math.min(28, width / 2, height / 2);
  const samples = [];
  function sample(px, py, angle) {
    const dx = Math.cos(angle),
      dy = Math.sin(angle);
    const a = px + dx * radius,
      b = py + dy * radius;
    const edge = 22 + noise(a / 100, b / 100) * 19 + noise(a / 36, b / 36) * 8 + noise(a / 12, b / 12) * 3;
    const relief = noise(a / 72, b / 72) * 0.96 + noise(a / 26, b / 26) * 0.45 + noise(a / 10, b / 10) * 0.22;
    samples.push({ x: a, y: b, dx, dy, edge, relief });
  }
  const corners = [
    [left + radius, top + radius],
    [left + width - radius, top + radius],
    [left + width - radius, top + height - radius],
    [left + radius, top + height - radius],
  ];
  for (const [i, [cx, cy]] of corners.entries()) {
    const angle = ((i - 1) * Math.PI) / 2;
    const [nx, ny] = corners[(i + 1) % 4];
    for (let j = 0; j < 14; j++) sample(cx, cy, angle + ((j / 14 - 1) * Math.PI) / 2);
    const count = Math.ceil(Math.hypot(nx - cx, ny - cy) / 10);
    for (let j = 0; j < count; j++) sample(mix(cx, nx, j / count), mix(cy, ny, j / count), angle);
  }
  let outline;
  // A quadratic spline through the midpoints rounds the bends at every scale.
  for (let step = 12; step >= 0; step--) {
    const t = step / 12;
    const points = samples.map(({ x, y, dx, dy, edge, relief }) => {
      const distance = mix(edge, 126, t + relief * t * (1 - t));
      return [x + dx * distance, y + dy * distance];
    });
    const point = (x, y) => x.toFixed(1) + "," + y.toFixed(1);
    const mid = (i) => {
      const [x, y] = points[i],
        [u, v] = points[(i + 1) % points.length];
      return point((x + u) / 2, (y + v) / 2);
    };
    const d = "M" + mid(points.length - 1) + points.map(([x, y], i) => "Q" + point(x, y) + " " + mid(i)).join("") + "Z";
    if (step === 0) outline = d;
    const path = s("path", { d, class: step === 0 ? "plateau-edge" : step % 4 === 0 ? "major" : null });
    path.style.setProperty("--height", (100 * (1 - smooth(t))).toFixed(1) + "%");
    group.append(path);
  }
  return { group, outline };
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
