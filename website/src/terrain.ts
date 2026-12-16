import { ridgeHeight } from "./ridge";

// A repeatable relief map. Sample elevation on a coarse grid, then interpolate it
// at display resolution so the narrow contour lines stay smooth on dense screens.
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (t: number) => t * t * (3 - 2 * t);

function random(x: number, y: number) {
  const seed = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  const hash = Math.imul(seed ^ (seed >>> 13), 1274126177);
  return ((hash ^ (hash >>> 16)) >>> 0) / 4294967296 - 0.5;
}

function noise(x: number, y: number) {
  const i = Math.floor(x),
    j = Math.floor(y);
  const t = smooth(x - i);
  return mix(mix(random(i, j), random(i + 1, j), t), mix(random(i, j + 1), random(i + 1, j + 1), t), smooth(y - j));
}

function plateau(element: Element, origin: DOMRect) {
  const box = element.getBoundingClientRect();
  const padding = Math.min(17, origin.width * 0.034);
  const radius = Math.min(85, box.height * 0.4);
  const cx = box.x - origin.x + box.width / 2;
  const cy = box.y - origin.y + box.height / 2;
  return (x: number, y: number) => {
    // Distance to a rounded rectangle. Inside it, only low relief remains.
    const dx = Math.max(0, Math.abs(x - cx) - box.width / 2 + radius);
    const dy = Math.max(0, Math.abs(y - cy) - box.height / 2 + radius);
    return Math.sqrt(dx * dx + dy * dy) - radius - padding;
  };
}

export function drawTerrain(screen: HTMLElement) {
  const canvas = screen.querySelector("canvas")!;
  const box = screen.getBoundingClientRect();
  const map = screen.querySelector(".routes")!.getBoundingClientRect();
  const flats = Array.from(screen.querySelectorAll(".plateau"), (element) => plateau(element, box));
  const mobile = box.width <= 880;
  const scale = Math.min(devicePixelRatio, 2, Math.sqrt(3200000 / (box.width * box.height)));
  const width = (canvas.width = Math.ceil(box.width * scale));
  const height = (canvas.height = Math.ceil(box.height * scale));
  const step = 3;
  const columns = Math.ceil(width / scale / step) + 2;
  const rows = Math.ceil(height / scale / step) + 2;
  const field = new Float32Array(columns * rows);
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < columns; col++) {
      const x = col * step,
        y = row * step;
      const u = (x + box.x - map.x) / map.width;
      const v = (y + box.y - map.y) / map.height;
      const ridge = ridgeHeight(u, v);
      const roughness =
        noise(x / 148, y / 148) * 13 +
        noise(x / 64, y / 64) * 5 +
        noise(x / 29, y / 29) * 2.8 +
        noise(x / 13, y / 13) * 1.1 +
        noise(x / 5, y / 5) * 0.65;
      let distance = Infinity;
      for (const flat of flats) distance = Math.min(distance, flat(x, y));
      const slope = smooth(Math.min(1, Math.max(0, (distance + roughness * 1.6) / (mobile ? 56 : 86))));
      // A few faint, irregular steps remain under the typography.
      const lowland = 2.6 + 0.22 * roughness + noise(x / 71, y / 71) * 1.8;
      const range = mobile ? 10 : 16;
      const hill = 8.5 + roughness + range * Math.exp(-((u - 0.5) ** 2 + (v - 0.5) ** 2) * 5);
      // Blend the noisy relief into the exact path elevation near the ridge.
      const contour = (mobile ? 12 : 17) + range * ridge;
      const relief = mix(contour, hill, smooth(Math.min(1, Math.abs(ridge) * 2.7)));
      field[row * columns + col] = mix(lowland, relief, slope);
    }
  }
  const brush = canvas.getContext("2d")!;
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
      const strength = mix(0.24, 1, smooth(Math.min(1, Math.max(0, (z - 4) / 5))));
      const line = Math.max(0, 1 - distance / (major ? 1.15 : 0.8)) * (major ? 0.52 : 0.3) * strength;
      const tint = Math.min(1, Math.max(0, (z - 2) / 30));
      const p = (py * width + px) * 4;
      image.data[p] = mix(252 - 80 * tint, 57, line);
      image.data[p + 1] = mix(248 - 44 * tint, 83, line);
      image.data[p + 2] = mix(237 - 53 * tint, 65, line);
      image.data[p + 3] = 255;
    }
  }
  brush.putImageData(image, 0, 0);
}
