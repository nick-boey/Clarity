// The Context Relationship Metrics of a path name the Bounded Context at either end while that
// context is out of view, so the reader need not travel along the path to learn where it leads.

/** Keeps the names beside the metrics in step with what is in view. */
export function installMetricNames(root, map) {
  let frame;
  function update() {
    frame = undefined;
    const names = map.querySelectorAll(".highway-count .metric-name");
    if (!names.length) return;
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
    for (const name of names) name.classList.toggle("shown", !inView(name.dataset.context));
  }
  const schedule = () => {
    frame ??= requestAnimationFrame(update);
  };
  root.addEventListener("mapchange", schedule);
  root.addEventListener("metricsdrawn", schedule);
  new ResizeObserver(schedule).observe(root);
}
