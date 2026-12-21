// Run with npm run perf:map -- --headed on a high-refresh display.
// Frame intervals include the browser's refresh limit. TaskDuration measures
// renderer main-thread work, excluding idle time and GPU work. Neither metric
// guarantees that every frame was presented, so there is no CI timing threshold.
import { chromium } from "playwright";
import { openPage, ROOT, startSite } from "./harness.ts";

const browser = await chromium.launch({ headless: !process.argv.includes("--headed") });
try {
  const site = await startSite(ROOT);
  try {
    const watched = await openPage(browser, site, { viewport: { width: 1440, height: 900 } });
    const { page } = watched;
    const mode = process.argv.includes("--svg") ? "svg" : process.argv.includes("--webgl") ? "webgl" : undefined;
    if (mode) await page.addInitScript((choice) => localStorage.setItem("clarity:map-graphics", choice), mode);
    const term = site.model.terms.toSorted((a, b) => b.relations.length - a.relations.length)[0];
    await watched.show("#/explore?term=" + term.id, ".node.focus");
    // Keep every term visible at every scale for comparable work across runs.
    const level = page.locator('.picker[data-picker="Level of detail"]');
    await level.locator(".picker-button").click();
    await level.locator('[data-value="terms"]').click();
    await page.waitForFunction(() => !document.querySelector(".context-heading.central"));
    await page.evaluate(async () => {
      await Promise.allSettled(document.getAnimations().map((a) => a.finished));
    });
    const webgl = !!(await page.locator(".model-world.webgl").count());
    if (mode === "webgl" && !webgl) throw Error("WebGL 2 unavailable");
    const session = await page.context().newCDPSession(page);
    await session.send("Performance.enable");
    async function taskTime() {
      const { metrics } = await session.send("Performance.getMetrics");
      return metrics.find((m) => m.name === "TaskDuration")!.value * 1000;
    }
    console.log(
      `Chromium ${browser.version()} · ${webgl ? "WebGL 2" : "SVG"} · ${site.model.terms.length} terms · 1440 × 900 · 120 FPS budget 8.33 ms`,
    );
    const results = [];
    for (const action of ["idle", "pan", "zoom", "drag"]) {
      await page.mouse.move(730, 420);
      if (action === "drag") {
        await page.mouse.down();
        await page.mouse.move(735, 420);
        await page.locator(".explore-map.panning").waitFor();
      }
      const before = await taskTime();
      const intervals = await page.locator(".explore-map").evaluate(async (panel, input) => {
        const next = () => new Promise<number>((resolve) => requestAnimationFrame(resolve));
        let previous = await next();
        const times = [];
        for (let i = 0; i < 120; i++) {
          const sign = i % 40 < 20 ? 1 : -1;
          if (input === "drag") {
            // Four samples per frame simulate a high polling rate mouse.
            for (let j = 0; j < 4; j++) {
              panel.dispatchEvent(
                new PointerEvent("pointermove", {
                  pointerId: 1,
                  pointerType: "mouse",
                  buttons: 1,
                  bubbles: true,
                  clientX: 730 + Math.sin((4 * i + j) / 24) * 130,
                  clientY: 420,
                }),
              );
            }
          } else if (input !== "idle") {
            panel.dispatchEvent(
              new WheelEvent("wheel", {
                bubbles: true,
                cancelable: true,
                clientX: 730,
                clientY: 420,
                deltaX: input === "pan" ? sign * 17 : 0,
                deltaY: input === "zoom" ? sign * 35 : 0,
              }),
            );
          }
          const now = await next();
          times.push(now - previous);
          previous = now;
        }
        return times;
      }, action);
      const taskMs = (await taskTime()) - before;
      if (action === "drag") await page.mouse.up();
      await page.waitForFunction(() => !document.querySelector<HTMLElement>(".model-world")!.style.willChange);
      await watched.check(action);
      const total = intervals.reduce((sum, ms) => sum + ms, 0);
      intervals.sort((a, b) => a - b);
      const n = intervals.length;
      results.push({
        action,
        "rAF/s": Math.round((1000 * n) / total),
        "p95 interval (ms)": intervals[Math.ceil(0.95 * n) - 1].toFixed(1),
        "max interval (ms)": intervals[n - 1].toFixed(1),
        "mean main thread (ms/frame)": (taskMs / n).toFixed(2),
      });
    }
    console.table(results);
    await watched.close();
  } finally {
    await site.stop();
  }
} finally {
  await browser.close();
}
