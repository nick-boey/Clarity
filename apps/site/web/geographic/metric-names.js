// The Context Relationship Metrics of a path name the Bounded Context at either end while that
// context is out of view, so the reader need not travel along the path to learn where it leads.

/** Keeps the names beside the metrics in step with what is in view. */
export function installMetricNames(root, map) {
  let frame;
  function update() {
    frame = undefined;
    if (!map.querySelector(".highway-count .metric-name")) return;
    // The panels at either side lie over the map, so what is under them is not in view.
    const box = map.getBoundingClientRect();
    const nav = root.querySelector(".explore-nav")?.getBoundingClientRect();
    const inspector = root.querySelector(".info-panel:not([hidden])") && root.querySelector(".inspector");
    const info = inspector?.getBoundingClientRect();
    const wide = !root.classList.contains("compact") && box.width > 700;
    const view = {
      left: wide && nav?.width ? Math.max(box.left, nav.right) : box.left,
      right: wide && info?.width ? Math.min(box.right, info.left) : box.right,
      top: box.top,
      bottom: box.bottom,
    };
    const margin = 32;
    const seen = new Map();
    const inView = (id) => {
      if (!seen.has(id)) {
        const plot = map.querySelector(`.context-border[data-border="${CSS.escape(id)}"]`)?.getBoundingClientRect();
        seen.set(
          id,
          !plot ||
            (plot.right > view.left + margin &&
              plot.left < view.right - margin &&
              plot.bottom > view.top + margin &&
              plot.top < view.bottom - margin),
        );
      }
      return seen.get(id);
    };
    for (const badge of map.querySelectorAll(".highway-count")) {
      let changed = !badge.dataset.fitted;
      for (const name of badge.querySelectorAll(".metric-name")) {
        const shown = !inView(name.dataset.context);
        if (name.classList.contains("shown") === shown) continue;
        name.classList.toggle("shown", shown);
        changed = true;
      }
      if (changed) outline(badge);
    }
  }
  /** Draws the one outline of the metrics round the counts and the names that are shown. */
  function outline(badge) {
    badge.dataset.fitted = "true";
    let [x, y, width, height] = badge.dataset.box.split(" ").map(Number);
    const shown = Array.from(badge.querySelectorAll(".metric-name.shown"));
    const rows = shown.filter((name) => name.dataset.side === "above" || name.dataset.side === "below");
    // A name in a row of its own may be wider than the counts are.
    const span = Math.max(width, ...rows.map((name) => Number(name.dataset.span)));
    x -= (span - width) / 2;
    width = span;
    for (const name of shown) {
      const size = Number(name.dataset.size);
      const { side } = name.dataset;
      if (side === "left") x -= size;
      if (side === "above") y -= size;
      if (side === "left" || side === "right") width += size;
      else height += size;
    }
    const rect = badge.querySelector(":scope > rect");
    for (const [key, value] of Object.entries({ x, y, width, height })) rect.setAttribute(key, String(value));
    for (const name of rows) {
      const divider = name.querySelector(".metric-divider");
      divider.setAttribute("x1", String(x + 6));
      divider.setAttribute("x2", String(x + width - 6));
    }
  }
  const schedule = () => {
    frame ??= requestAnimationFrame(update);
  };
  root.addEventListener("mapchange", schedule);
  root.addEventListener("metricsdrawn", schedule);
  new ResizeObserver(schedule).observe(root);
}
