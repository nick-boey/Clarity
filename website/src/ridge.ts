// The graph follows one contour of the relief. Use the same polar curve for
// SVG points at build time and the canvas elevation at each screen size.
const cx = 320,
  cy = 221,
  rx = 216,
  ry = 157;

function radius(angle: number) {
  return (
    1 +
    0.07 * Math.sin(3 * angle + 1) +
    0.045 * Math.sin(5 * angle) +
    0.026 * Math.cos(9 * angle + 2) +
    0.012 * Math.cos(14 * angle)
  );
}

export function contourPoint(degrees: number) {
  const angle = (degrees * Math.PI) / 180;
  const r = radius(angle);
  return { x: cx + rx * r * Math.cos(angle), y: cy + ry * r * Math.sin(angle) };
}

// Zero on the path, positive uphill, negative downhill.
export function ridgeHeight(u: number, v: number) {
  const x = (u * 640 - cx) / rx;
  const y = (v * 440 - cy) / ry;
  const r = Math.sqrt(x * x + y * y);
  return 1 - r / radius(Math.atan2(y, x));
}
