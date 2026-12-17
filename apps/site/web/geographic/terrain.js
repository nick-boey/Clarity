// Fixed backdrop from the documentation’s example maps (website/src/terrain.ts).
// The reading column stays flat. In Explore each context has its own plateau.
// A repeatable relief map. Sample elevation on a coarse grid, then interpolate it
// at display resolution so the narrow contour lines stay smooth on dense screens.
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
// Follow a fixed plot even when its contents collapse into a single label.
// Sample in world coordinates so the outline doesn't change shape when the camera moves.
export function mapBorder(box) {
  const { x, y, width, height } = box;
  const points = [];
  function side(left, top, dx, dy) {
    const length = Math.hypot(dx, dy);
    const count = Math.ceil(length / 48);
    for (let i = 0; i < count; i++) {
      const px = left + (dx * i) / count,
        py = top + (dy * i) / count;
      const variation = noise(px / 119, py / 119) * 29 + noise(px / 46, py / 46) * 13;
      const margin = 22 + variation;
      points.push({
        x: px + (margin * dy) / length,
        y: py - (margin * dx) / length,
      });
    }
  }
  side(x, y, width, 0);
  side(x + width, y, 0, height);
  side(x + width, y + height, -width, 0);
  side(x, y + height, 0, -height);
  const midpoint = (i) => {
    const a = points[i],
      b = points[(i + 1) % points.length];
    return [(a.x + b.x) / 2, (a.y + b.y) / 2].join(",");
  };
  return (
    "M" + midpoint(points.length - 1) + points.map((p, i) => "Q" + p.x + "," + p.y + " " + midpoint(i)).join("") + "Z"
  );
}
export function mountTerrain(main) {
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  canvas.className = "terrain";
  document.body.prepend(canvas);
  const scheme = matchMedia("(prefers-color-scheme: dark)");
  let pending = 0;
  let idle = 0;
  const redraw = () => {
    clearTimeout(idle);
    cancelAnimationFrame(pending);
    pending = requestAnimationFrame(() => {
      const theme = document.documentElement.dataset.theme;
      const dark = theme ? theme === "dark" : scheme.matches;
      const world = main.querySelector(".explore-map .model-world");
      if (world) return drawPlateaus(world, dark);
      const box = canvas.getBoundingClientRect();
      if (!box.width || !box.height) return;
      const { left, right } = (main.querySelector(".view") ?? main).getBoundingClientRect();
      drawTerrain(canvas, box, dark, {
        left,
        right,
      });
    });
  };
  // The canvas travels with the map. Resample after a gesture ends, never on every pointer move.
  main.addEventListener("mapchange", (event) => {
    if (event instanceof CustomEvent && event.detail.layout) return redraw();
    clearTimeout(idle);
    idle = window.setTimeout(redraw, 120);
  });
  new ResizeObserver(redraw).observe(canvas);
  scheme.addEventListener("change", redraw);
  new MutationObserver(redraw).observe(document.documentElement, { attributeFilter: ["data-theme"] });
}
function drawPlateaus(world, dark) {
  const frame = world.getBoundingClientRect();
  if (!frame.width) return;
  const zoom = frame.width / world.offsetWidth;
  const margin = 220;
  const size = {
    width: innerWidth + 2 * margin,
    height: innerHeight + 2 * margin,
  };
  const x = (frame.left + margin) / zoom,
    y = (frame.top + margin) / zoom;
  const boxes = [];
  for (const box of world.querySelectorAll(".model-context:not([hidden])")) {
    // Use the layout destination, independent of an in-progress expansion animation.
    const left = parseFloat(box.style.left),
      top = parseFloat(box.style.top);
    const right = left + parseFloat(box.style.width),
      bottom = top + parseFloat(box.style.height);
    if (
      right + x < -300 ||
      bottom + y < -300 ||
      left + x > size.width / zoom + 300 ||
      top + y > size.height / zoom + 300
    )
      continue;
    boxes.push({
      left,
      top,
      right,
      bottom,
    });
  }
  const canvas = world.querySelector(".map-terrain") ?? document.createElement("canvas");
  if (!canvas.isConnected) {
    canvas.className = "map-terrain";
    canvas.setAttribute("aria-hidden", "true");
    world.prepend(canvas);
  }
  Object.assign(canvas.style, {
    left: -x + "px",
    top: -y + "px",
    width: size.width / zoom + "px",
    height: size.height / zoom + "px",
  });
  drawTerrain(canvas, size, dark, {
    x,
    y,
    zoom,
    boxes,
  });
}
// Rounded distance to the nearest visible boundary. Combining distances before drawing
// the contour lines lets nearby slopes merge without lines crossing one another.
function distanceTo(boxes, x, y) {
  let nearest = 300 * 300;
  for (const b of boxes) {
    const dx = Math.max(0, b.left + 12 - x, x - b.right + 12);
    const dy = Math.max(0, b.top + 12 - y, y - b.bottom + 12);
    nearest = Math.min(nearest, dx * dx + dy * dy);
    if (nearest <= 144) break;
  }
  return Math.max(0, Math.sqrt(nearest) - 14);
}
function elevation(area, x, y, roughness) {
  const distance = distanceTo(area.boxes, x, y);
  const slope = 1 - Math.exp(-distance / (70 / Math.max(0.38, Math.min(1, area.zoom))));
  return 2.45 + slope * (8.7 + roughness * 0.7 * Math.min(1, area.zoom));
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
      const x = "boxes" in area ? (col * step) / area.zoom - area.x : col * step,
        y = "boxes" in area ? (row * step) / area.zoom - area.y : row * step;
      const roughness =
        noise(x / 148, y / 148) * 13 +
        noise(x / 64, y / 64) * 5 +
        noise(x / 29, y / 29) * 2.8 +
        noise(x / 13, y / 13) * 1.1 +
        noise(x / 5, y / 5) * 0.65;
      if ("boxes" in area) {
        field[row * columns + col] = elevation(area, x, y, roughness);
        continue;
      }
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
