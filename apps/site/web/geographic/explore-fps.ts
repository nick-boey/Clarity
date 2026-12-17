import { h } from "../dom.ts";

const preference = "clarity:map-fps";
let show = false;
try {
  const saved = localStorage.getItem(preference);
  if (saved !== null) show = saved === "1";
} catch {
  // A standalone file may have no storage. Keep the choice across views.
}

export function mapFps(root: HTMLElement): HTMLLabelElement {
  const toggle = h("input", { type: "checkbox", checked: show });
  const reading = document.createTextNode("—");
  const fill = h("span", { class: "fps-fill" });
  const meter = h(
    "div",
    { id: "map-fps", class: "island", hidden: !show, "aria-live": "off" },
    h("strong", {}, reading),
    h("span", {}, "/ 120 FPS"),
    h("span", { class: "fps-track" }, fill),
  );
  root.append(meter);
  toggle.addEventListener("change", () => {
    show = toggle.checked;
    meter.hidden = !show;
    try {
      localStorage.setItem(preference, show ? "1" : "0");
    } catch {
      // The current page still honours the setting.
    }
  });

  let request = 0;
  let start: number | undefined;
  let frames = 0;
  // Count animation frame intervals, including stalls. Limit DOM updates to four per second.
  function sample(now: number) {
    if (start === undefined) start = now;
    else {
      frames++;
      const elapsed = now - start;
      if (elapsed >= 250) {
        const fps = Math.round((1000 * frames) / elapsed);
        if (reading.data !== String(fps)) {
          reading.data = String(fps);
          fill.style.transform = `scaleX(${Math.min(1, fps / 120)})`;
        }
        start = now;
        frames = 0;
      }
    }
    request = requestAnimationFrame(sample);
  }
  function reset() {
    cancelAnimationFrame(request);
    start = undefined;
    frames = 0;
    reading.data = "—";
    fill.style.transform = "scaleX(0)";
    if (!document.hidden && meter.isConnected && !meter.hidden) request = requestAnimationFrame(sample);
  }
  // The map is built off screen. Only sample while the meter has a visible box.
  new ResizeObserver(([entry]) => {
    if (entry.contentRect.width) {
      document.addEventListener("visibilitychange", reset);
      reset();
    } else {
      document.removeEventListener("visibilitychange", reset);
      cancelAnimationFrame(request);
    }
  }).observe(meter);
  return h("label", {}, "Show FPS counter", toggle);
}
