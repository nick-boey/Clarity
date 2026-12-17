// Every page of the Site, drawn in a real browser for Clarity's own model and for the example
// model. A page fails when it logs an error, when a request fails, or when a view cannot be drawn.

import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { chromium } from "playwright";
import type { Browser, BrowserContextOptions } from "playwright";
import { EXAMPLE, ROOT, contextHash, openPage, scrollsSideways, startSite, termHash } from "./harness.ts";
import type { RunningSite, Watched } from "./harness.ts";

let browser: Browser;
before(async () => {
  browser = await chromium.launch();
});
after(() => browser.close());

/** The pages that are the same for every model, and one context and one term of this model. */
async function eachKindOfPage(site: RunningSite, watched: Watched, each: (hash: string) => Promise<void>) {
  const term = site.model.terms.find((t) => t.relations.length > 0) ?? site.model.terms[0];
  const pages: [hash: string, selector: string][] = [
    ["#/", ".explore .map-heading"],
    ["#/overview", ".view.overview"],
    [contextHash(term.context), ".view.context"],
    [`${contextHash(term.context)}?view=sentences`, ".view.context"],
    [termHash(term.id), ".view.term"],
    [`${termHash(term.id)}?at=timeline`, ".view.term #timeline"],
    ["#/review", ".view.review"],
    [`#/search?q=${encodeURIComponent(term.name)}`, ".view.search-view .result"],
    ["#/verbs", ".view.verbs"],
    ["#/history", ".view.history"],
  ];
  for (const [hash, selector] of pages) {
    await watched.show(hash, selector);
    await each(hash);
  }
}

for (const [name, dir] of [
  ["Clarity's own model", ROOT],
  ["the example model", EXAMPLE],
] as const) {
  describe(`the Site, showing ${name}`, () => {
    let site: RunningSite;
    before(async () => {
      site = await startSite(dir);
    });
    after(() => site.stop());

    const withPage = async (options: BrowserContextOptions, run: (watched: Watched) => Promise<void>) => {
      const watched = await openPage(browser, site, options);
      try {
        await run(watched);
        await watched.check("at the end");
      } finally {
        await watched.close();
      }
    };

    test("the Geographic Map View opens on the whole model and follows a term without leaving the map", () =>
      withPage({}, async (watched) => {
        const { page } = watched;
        await watched.show("", ".explore .context-heading.central");
        assert.equal(await page.title(), `Geographic Map View · ${site.model.name} · Clarity`);
        assert.equal(await page.locator(".context-heading.central").count(), site.model.contexts.length);
        assert.equal(await page.locator(".info-panel").isVisible(), false);
        const term = site.model.terms[0];
        await page.locator(".explore-search").fill(term.name);
        await page.locator(".search-hits button").first().click();
        await page.locator(".explore-map .node.focus").waitFor();
        assert.equal(await page.locator(".info-body h1").first().textContent(), term.name);
        await page.locator('[title="Review"]').click();
        assert.ok(await page.locator(".review-queue").isVisible());
        await page.locator('[title="Details"]').click();
        assert.ok(await page.locator(".info-body .definition").isVisible());
      }));

    test("a context link opens Details and a small zoom preserves manual folds", () =>
      withPage({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" }, async (watched) => {
        const { page } = watched;
        const context = site.model.contexts[0];
        await watched.show("#/explore?context=" + context.id, ".info-body h1");
        assert.equal(await page.locator(".info-body h1").first().textContent(), context.name);
        await page.getByTitle("Collapse " + context.name + " context", { exact: true }).click();
        await page.getByRole("slider", { name: "Map zoom" }).press("ArrowRight");
        assert.ok(await page.getByTitle("Expand " + context.name + " context", { exact: true }).isVisible());
        await page.getByTitle("Hide panel", { exact: true }).click();
        await page.getByTitle("Map options", { exact: true }).click();
        await page.getByLabel("Level of detail").selectOption("domain");
        await page.getByTitle("Fit visible contexts", { exact: true }).click();
        await page.waitForFunction(
          (n) => document.querySelectorAll(".context-heading.central").length === n,
          site.model.contexts.length,
        );
        const labels = await page.locator(".context-heading.central").evaluateAll((nodes) =>
          nodes.map((n) => {
            const { left, right, top, bottom } = n.getBoundingClientRect();
            return { left, right, top, bottom };
          }),
        );
        for (const a of labels) {
          assert.ok(a.left >= 0 && a.right <= 390, "Context label fits the phone");
          for (const b of labels)
            if (a !== b)
              assert.ok(
                a.bottom <= b.top || b.bottom <= a.top || a.right <= b.left || b.right <= a.left,
                "Context labels do not overlap",
              );
        }
      }));

    if (dir === EXAMPLE) {
      test("the first paint keeps the reading navigation hidden until a reading page opens", () =>
        withPage({}, async (watched) => {
          const { page } = watched;
          let release!: () => void;
          const ready = new Promise<void>((resolve) => {
            release = resolve;
          });
          await page.route("**/api/model", async (route) => {
            await ready;
            await route.continue();
          });
          const header = page.locator(".top");
          const side = page.locator("#side");
          try {
            await page.goto(site.url, { waitUntil: "domcontentloaded" });
            await page.getByRole("status").filter({ hasText: "Loading the model" }).waitFor();
            assert.ok(await header.isHidden());
            assert.ok(await side.isHidden());
          } finally {
            release();
          }
          await page.locator(".context-border").first().waitFor();
          assert.ok(await header.isHidden());
          assert.ok(await side.isHidden());
          await watched.show("#/verbs", ".view.verbs");
          assert.ok(await header.isVisible());
          assert.ok(await side.isVisible());
        }));

      test("the view switch follows the live selection, including a Group on its Bounded Context page", () =>
        withPage({ reducedMotion: "reduce" }, async (watched) => {
          const { page } = watched;
          const toPage = page.getByRole("link", { name: "Page View", exact: true });
          const toMap = page.getByRole("link", { name: "Geographic Map View", exact: true });
          await watched.show("#/", ".map-heading");
          await toPage.click();
          await page.locator(".view.overview").waitFor();
          await toMap.click();
          await page.locator(".map-heading").first().waitFor();
          assert.equal(await page.locator(".info-panel").isVisible(), false);

          await page.locator(".explore-search").fill("Misdirection Alert");
          await page.locator(".search-hits button").first().click();
          await page.locator(".node.focus").waitFor();
          assert.equal(await toPage.getAttribute("href"), "#/term/tracking/misdirection-alert");
          await page.locator(".info-body .definition a", { hasText: "Misdirected" }).first().click();
          await page.locator('.node.focus[data-node="tracking/misdirected"]').waitFor();
          await toPage.click();
          await page.locator("#main > .term").waitFor();
          assert.equal(new URL(page.url()).hash, "#/term/tracking/misdirected");
          await toMap.click();
          await page.locator('.node.focus[data-node="tracking/misdirected"]').waitFor();
          assert.equal(await page.locator(".selection-heading h1").textContent(), "Misdirected");

          await page.locator(".explore-nav .group-name", { hasText: "Transport Status" }).click();
          await page.getByRole("link", { name: "Open Transport Status in Page View" }).click();
          const heading = page.locator(".view.context #at-transport-status");
          await heading.waitFor();
          const box = await heading.boundingBox();
          assert.ok(box && box.y >= 52 && box.y < 150);
          await toMap.click();
          await page.locator(".area-details .group-title").waitFor();
          assert.equal(await page.locator(".selection-heading h1").textContent(), "Transport Status");

          await page.locator(".info-body .locate-selected:visible").first().click();
          await page.getByRole("link", { name: "Open Tracking in Page View" }).click();
          await page.locator("#main > .context").waitFor();
          assert.equal(new URL(page.url()).hash, "#/context/tracking");
          await toMap.click();
          await page.locator(".area-details .context-title").waitFor();
          assert.equal(await page.locator(".selection-heading h1").textContent(), "Tracking");

          await page.keyboard.press("Escape");
          await toPage.click();
          await page.locator(".view.overview").waitFor();
          await toMap.click();
          await page.locator(".context-heading.central").first().waitFor();
          assert.ok(
            await page.locator(".info-panel").isHidden(),
            "A previous visit must not restore the cleared selection",
          );
        }));

      test("on a phone the Details shortcut and Browse switch open the selected page in one tap", () =>
        withPage(
          { viewport: { width: 375, height: 812 }, hasTouch: true, reducedMotion: "reduce" },
          async (watched) => {
            const { page } = watched;
            await watched.show("#/explore?term=tracking/misdirection-alert&panel=term", ".node.focus");
            await page.getByRole("link", { name: "Open Misdirection Alert in Page View" }).tap();
            await page.locator("#main > .term").waitFor();
            assert.equal(await scrollsSideways(page), false);
            await page.getByRole("link", { name: "Geographic Map View", exact: true }).tap();
            await page.locator('.node.focus[data-node="tracking/misdirection-alert"]').waitFor();
            await page.getByTitle("Browse model", { exact: true }).tap();
            await page.getByRole("link", { name: "Page View", exact: true }).tap();
            await page.locator("#main > .term").waitFor();
            assert.equal(new URL(page.url()).hash, "#/term/tracking/misdirection-alert");
          },
        ));

      const reviewHash = "#/explore?term=tracking/misdirection-alert&nav=terms";
      test("the terrain follows fixed plots and route arrows open connected terms", () =>
        withPage({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" }, async (watched) => {
          const { page } = watched;
          await watched.show(reviewHash, ".model-world svg.map-terrain");
          await page.locator(".node.focus").waitFor();
          assert.ok((await page.locator(".highway").count()) > 0);
          assert.notEqual(
            await page
              .locator(".division")
              .first()
              .evaluate((e) => getComputedStyle(e).stroke),
            await page
              .locator(".context-border")
              .first()
              .evaluate((e) => getComputedStyle(e).stroke),
          );
          const arrow = page.getByRole("button", { name: "Show connections to Cargo in Booking" });
          await arrow.click();
          const destination = page.locator('.exit-menu [data-term="booking/cargo"]');
          assert.ok(await destination.isVisible());

          await destination.click();
          await page.locator('.node.focus[data-node="booking/cargo"]').waitFor();
          assert.equal(await page.locator(".info-body h1").textContent(), "Cargo");
        }));
      test("the plateau contour, boundaries and labels stay aligned through zoom and manual folds", () =>
        withPage(
          { viewport: { width: 1440, height: 900 }, reducedMotion: "reduce", colorScheme: "dark" },
          async (watched) => {
            const { page } = watched;
            await watched.show(reviewHash, ".node.focus");
            const view = page.locator(".model-world");
            const original = await view.locator(".map-terrain").elementHandle();
            const plateau = await view.locator(".map-terrain").innerHTML();
            const checkContours = async () => {
              assert.ok(await original.evaluate((el) => el.isConnected));
              assert.ok((await view.locator(".map-terrain").innerHTML()) === plateau, "Contours stay fixed");
              const same = await view.evaluate((world) => {
                const contours = Array.from(world.querySelectorAll(".plateau-edge"), (el) => el.getAttribute("d"));
                return Array.from(world.querySelectorAll(".context-border")).every((el) =>
                  contours.includes(el.getAttribute("d")),
                );
              });
              assert.ok(same);
            };
            await checkContours();
            for (const [label, line] of [
              [".context-name", ".context-border"],
              [".group-name", ".division"],
            ]) {
              assert.equal(
                await view
                  .locator(label)
                  .first()
                  .evaluate((e) => getComputedStyle(e).color),
                await view
                  .locator(line)
                  .first()
                  .evaluate((e) => getComputedStyle(e).stroke),
              );
            }
            const mode = page.getByLabel("Level of detail");
            await mode.selectOption("groups");
            await view.locator(".group-heading.central").first().waitFor();
            assert.equal(await view.locator(".node").count(), 0);
            await page.getByRole("slider", { name: "Map zoom" }).press("End");
            await page.getByRole("button", { name: "Reset zoom to 100%" }).filter({ hasText: "400%" }).waitFor();
            assert.equal(await view.locator(".node").count(), 0);
            await checkContours();
            await mode.selectOption("domain");
            await page.waitForFunction(
              (n) => document.querySelectorAll(".context-heading.central").length === n,
              site.model.contexts.length,
            );
            await page.getByTitle("Expand Tracking context").dispatchEvent("click");
            await view.locator(".model-context.expanded").waitFor();
            const position = await view.evaluate((el) => el.style.transform);
            await page.getByTitle("Reset folds").click();
            await view.locator(".model-context.expanded").waitFor({ state: "detached" });
            assert.equal(await view.evaluate((el) => el.style.transform), position);
            await mode.selectOption("terms");
            await view.locator(".node.focus").waitFor();
            await page.getByRole("slider", { name: "Map zoom" }).press("Home");
            await page.locator(".percent").filter({ hasText: "4%" }).waitFor();
            assert.ok((await view.locator(".node").count()) > 0);
            await checkContours();
            await mode.selectOption("auto");
            await view.locator(".node").first().waitFor({ state: "detached" });
            await page.getByRole("button", { name: "Reset zoom to 100%" }).click();
            await view.locator(".node.focus").waitFor();
            await checkContours();
          },
        ));
      test("the slopes merge across gaps and recede when a context is hidden", () =>
        withPage({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" }, async (watched) => {
          const { page } = watched;
          await watched.show(reviewHash, ".node.focus");
          const terrain = page.locator(".map-terrain");
          const original = await terrain.innerHTML();
          const booking = page.locator('.context-border[data-border="booking"]');
          const relief = await terrain.evaluate((svg) => {
            const outlines = svg.querySelectorAll<SVGPathElement>(".plateau-edge");
            const slopes = Array.from(svg.querySelectorAll<SVGPathElement>("path:not(.plateau-edge)"));
            const a = outlines[0].getBBox(),
              b = outlines[1].getBBox();
            const gap = new DOMPoint((a.x + a.width + b.x) / 2, a.y + a.height / 2);
            return {
              centre: { x: a.x + a.width / 2, y: a.y + a.height / 2 },
              connected: slopes[0].isPointInFill(gap),
              islands: slopes.some((p) => p.getAttribute("d")!.split("M").length - 1 > outlines.length),
            };
          });
          assert.ok(relief.connected, "A low contour spans the gap between Booking and Routing");
          assert.ok(relief.islands, "Some levels have additional closed contours");
          const world = page.locator(".model-world");
          const originalCamera = await world.evaluate((el) => el.style.transform);
          const shape = await booking.getAttribute("d");
          await page.getByTitle("Hide Booking on map").click();
          await page.locator('.model-context[data-context="booking"][inert]').waitFor({ state: "attached" });
          assert.equal(await booking.getAttribute("d"), shape);
          assert.equal(await world.evaluate((el) => el.style.transform), originalCamera);
          assert.ok(await page.getByTitle("Show Booking on map").isVisible());
          await page.locator('.path-exit[aria-label*=" in Booking"]').first().waitFor({ state: "detached" });
          await page.getByTitle("Map preferences", { exact: true }).click();
          const style = page.getByLabel("Hidden contexts");
          assert.equal(await style.inputValue(), "ghosts");
          await style.selectOption("remove");
          await booking.waitFor({ state: "detached" });
          assert.ok(
            await terrain.evaluate(
              (svg, point) => Array.from(svg.querySelectorAll("path")).every((path) => !path.isPointInFill(point)),
              relief.centre,
            ),
          );
          await style.selectOption("ghosts");
          await booking.waitFor({ state: "attached" });
          assert.equal(await booking.getAttribute("d"), shape);
          await page.getByTitle("Show Booking on map").click();
          await page.locator('.model-context[data-context="booking"][inert]').waitFor({ state: "detached" });
          assert.ok((await terrain.innerHTML()) === original, "Restoring the context restores the same contours");
        }));
      test("closed contours wrap around both sides of a group valley", () =>
        withPage({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" }, async (watched) => {
          const { page } = watched;
          await watched.show(reviewHash, ".node.focus");
          const result = await page.locator(".model-world").evaluate((world) => {
            const contours = Array.from(world.querySelectorAll<SVGPathElement>(".map-terrain path"));
            const higher = contours.filter((path) => path.classList.contains("upland"));
            const division = world.querySelector<SVGPathElement>('[data-fold="tracking"] .division')!;
            // The horizontal boundary between Delivery and the two groups below it.
            const point = division.getPointAtLength(division.getTotalLength() / 4);
            const side = (dy: number) => new DOMPoint(point.x, point.y + dy);
            return {
              closed: contours.every(
                (path) =>
                  !path.closest("[clip-path]") &&
                  path
                    .getAttribute("d")!
                    .split("M")
                    .slice(1)
                    .every((loop) => loop.endsWith("Z")),
              ),
              valley:
                higher.length > 0 &&
                higher.every(
                  (path) => !path.isPointInFill(point) && path.isPointInFill(side(-65)) && path.isPointInFill(side(65)),
                ),
              connected: world.querySelector<SVGPathElement>('[data-border="tracking"]')!.isPointInFill(point),
            };
          });
          assert.deepEqual(result, { closed: true, valley: true, connected: true });
        }));
      test("ghosts retain group valleys but cannot be selected or connected", () =>
        withPage({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" }, async (watched) => {
          const { page } = watched;
          await watched.show(reviewHash + "&panel=term", ".node.focus");
          const term = page.locator('.node[data-node="tracking/misdirection-alert"]');
          const box = page.locator('.model-context[data-context="tracking"]');
          const valleys = page.locator(".map-terrain .upland");
          const shapes = () => valleys.evaluateAll((paths) => paths.map((p) => p.getAttribute("d")));
          const original = await shapes();
          assert.ok(original.length > 0);
          const routes = page.locator('.edges [data-from^="tracking"],.edges [data-to^="tracking"]');
          assert.ok((await routes.count()) > 0);
          // The focus outline changes stroke width. Compare the centre of the text.
          const centre = () =>
            term.locator("text.name").evaluate((el) => {
              const rect = el.getBoundingClientRect();
              return [rect.left + rect.width / 2, rect.top + rect.height / 2];
            });
          const position = await centre();
          await page.getByTitle("Hide Tracking on map").click();
          await page.locator(".info-panel").waitFor({ state: "hidden" });
          await routes.first().waitFor({ state: "detached" });
          assert.ok(await box.evaluate((el) => el.hasAttribute("inert")));
          assert.ok(await term.isVisible());
          assert.deepEqual(await centre(), position);
          assert.deepEqual(await shapes(), original);
          assert.ok(await term.evaluate((el) => !el.closest("a") && getComputedStyle(el).pointerEvents === "none"));
          assert.ok(await page.locator('[data-layer="tracking"] .tree-name').isDisabled());
          assert.equal(await page.locator(".node.focus,.active-plot,.context-border.selected").count(), 0);
          await page.getByTitle("Map preferences", { exact: true }).click();
          await page.getByLabel("Bundled Relations").uncheck();
          await page.getByLabel("Level of detail").selectOption("groups");
          await term.waitFor({ state: "detached" });
          assert.deepEqual(await shapes(), original);
          assert.equal(await routes.count(), 0);
          await page.getByLabel("Level of detail").selectOption("domain");
          await box.locator(".context-heading.central").waitFor();
          assert.equal(await routes.count(), 0);
          await page.getByTitle("Show Tracking on map").click();
          await routes.first().waitFor({ state: "attached" });
          assert.ok(await box.evaluate((el) => !el.hasAttribute("inert")));
        }));
      test("wheel zoom interpolates around the pointer and Escape clears the selection in place", () =>
        withPage({ viewport: { width: 1440, height: 900 }, reducedMotion: "no-preference" }, async (watched) => {
          const { page } = watched;
          await watched.show(reviewHash, ".node.focus");
          const view = page.locator(".model-world");
          const samples = await view.evaluate(async (world) => {
            function sample() {
              const box = world.getBoundingClientRect();
              const scale = box.width / world.clientWidth;
              return { scale, x: (670 - box.x) / scale, y: (400 - box.y) / scale };
            }
            const frames = [sample()];
            for (let i = 0; i < 4; i++)
              world.dispatchEvent(new WheelEvent("wheel", { bubbles: true, clientX: 670, clientY: 400, deltaY: -25 }));
            do {
              await new Promise(requestAnimationFrame);
              frames.push(sample());
            } while (world.style.willChange && frames.length < 60);
            return frames;
          });
          const first = samples[0],
            last = samples.at(-1)!;
          assert.ok(last.scale > first.scale * 1.04 && last.scale < first.scale * 1.12);
          assert.ok(samples.some((s) => s.scale > first.scale && s.scale < last.scale));
          for (const s of samples) {
            assert.ok(Math.abs(s.x - first.x) < 0.1 && Math.abs(s.y - first.y) < 0.1);
          }
          const position = await view.evaluate((el) => el.style.transform);
          await page.getByTitle("Expand panel to full screen", { exact: true }).click();
          await page.keyboard.press("Escape");
          await page.locator(".info-panel").waitFor({ state: "hidden" });
          await view.locator(".node.focus").waitFor({ state: "detached" });
          assert.equal(await view.evaluate((el) => el.style.transform), position);
          assert.equal(
            await page
              .locator(
                ".active-plot,.context-border.selected,.group-border.selected,.tree-row.selected,.nav-term[aria-current]",
              )
              .count(),
            0,
          );
          await page.getByTitle("View Expectations details").click();
          await page.locator(".area-details").waitFor();
          await page.keyboard.press("Escape");
          await page.locator(".info-panel").waitFor({ state: "hidden" });
          assert.equal(await view.locator(".terrace.selected").count(), 0);
        }));
      test("terms and their paths converge on the group or context centre and spread back out", () =>
        withPage({ viewport: { width: 1440, height: 900 }, reducedMotion: "no-preference" }, async (watched) => {
          const { page } = watched;
          await watched.show(reviewHash, ".node.focus");
          const border = page.locator('[data-border="tracking"]');
          const outline = await border.getAttribute("d");
          for (const [label, region] of [
            ["Expectations group", '[data-group="Expectations"].terrace'],
            ["Tracking context", '.model-context[data-context="tracking"]'],
          ]) {
            for (const action of ["Collapse", "Expand"]) {
              // Sample both ends of the actual browser animations, independent of frame rate.
              const result = await page.evaluate(
                async (input) => {
                  const plot = document.querySelector(input.region)!.getBoundingClientRect();
                  document
                    .querySelector<HTMLButtonElement>('.map-fold[title="' + input.action + " " + input.label + '"]')!
                    .click();
                  for (let frame = 0; frame < 100; frame++) {
                    await new Promise(requestAnimationFrame);
                    const node = document.querySelector(".node.focus");
                    const path = document.querySelector<SVGPathElement>(
                      '.edge[data-to="tracking/misdirection-alert"] path',
                    );
                    if (!node?.getAnimations().length || !path?.getAnimations().length) continue;
                    const animations = [...node.getAnimations(), ...path.getAnimations()];
                    const sample = (ratio: number) => {
                      for (const a of animations) {
                        a.pause();
                        a.currentTime = Number(a.effect!.getTiming().duration) * ratio;
                      }
                      const r = node.getBoundingClientRect();
                      return {
                        distance: Math.hypot(
                          r.x + r.width / 2 - plot.x - plot.width / 2,
                          r.y + r.height / 2 - plot.y - plot.height / 2,
                        ),
                        length: path.getTotalLength(),
                      };
                    };
                    const start = sample(0);
                    const end = sample(0.999);
                    for (const a of animations) a.finish();
                    return input.action === "Collapse" ? [start, end] : [end, start];
                  }
                  throw new Error("No simultaneous node and path animations");
                },
                { label, region, action },
              );
              const [open, closed] = result;
              assert.ok(closed.distance < 2 && open.distance > 10, JSON.stringify(result));
              assert.ok(closed.length < 2 && open.length > 10, JSON.stringify(result));
              await page
                .getByTitle((action === "Collapse" ? "Expand " : "Collapse ") + label, { exact: true })
                .waitFor();
              assert.equal(await border.getAttribute("d"), outline);
            }
          }
        }));
    }

    test("the Context Map, Review, Verbs and Search draw without an error", () =>
      withPage({}, async (watched) => {
        const { page } = watched;
        await watched.show("#/overview", ".view.overview");
        assert.equal(await page.title(), `Context Map · ${site.model.name} · Clarity`);
        // The Context Map is a diagram with one node for each context.
        await page.waitForFunction(
          (n) => document.querySelectorAll("#main svg.graph .node.context").length >= n,
          site.model.contexts.length,
        );
        await watched.show("#/review", ".view.review");
        await watched.show("#/verbs", ".view.verbs");
        const term = site.model.terms[0];
        await watched.show(`#/search?q=${encodeURIComponent(term.name)}`, ".view.search-view .result");
        assert.ok((await page.locator(".result").first().innerText()).includes(term.name));
        await watched.show("#/search?q=zzzz-no-such-word", ".view.search-view .empty");
        await watched.show("#/no-such-page", ".view");
        assert.match(await page.locator("#main h1").innerText(), /Nothing here/);
      }));

    test("every context draws, as a glossary and as sentences", () =>
      withPage({}, async (watched) => {
        for (const context of site.model.contexts) {
          await watched.show(contextHash(context.id), ".view.context");
          assert.equal(await watched.page.title(), `${context.name} · ${site.model.name} · Clarity`);
          await watched.show(`${contextHash(context.id)}?view=sentences`, ".view.context");
        }
      }));

    test("every term draws, with its Timeline", () =>
      withPage({}, async (watched) => {
        assert.ok(site.model.terms.length > 50);
        for (const term of site.model.terms) {
          await watched.show(termHash(term.id), ".view.term #timeline");
          // The heading is the name, and under it the kind of term.
          const [heading] = (await watched.page.locator("#main h1").first().innerText()).split("\n");
          assert.equal(heading, term.name);
        }
        // Following the link to a Timeline lands on it.
        const term = site.model.terms[0];
        await watched.show(`${termHash(term.id)}?at=timeline`, ".view.term #timeline");
        assert.match(await watched.page.locator("#timeline").innerText(), /^Timeline/);
      }));

    test("the History lists the Revisions read from Git", () =>
      withPage({}, async (watched) => {
        await watched.show("#/history", ".view.history");
        // Both models are in this repository, so there is a History, however little of it was fetched.
        assert.match(await watched.page.locator(".view.history .lede").innerText(), /^\d+ Revisions? on /);
        assert.ok(await watched.page.locator(".view.history h2", { hasText: "Revisions" }).count());
      }));

    test("every kind of page draws in the dark scheme", () =>
      withPage({ colorScheme: "dark" }, async (watched) => {
        const light = (colour: string): number => {
          const [r, g, b] = (colour.match(/\d+/g) ?? []).map(Number);
          return (r + g + b) / 3;
        };
        await eachKindOfPage(site, watched, async (hash) => {
          const { background, ink } = await watched.page.evaluate(() => ({
            background: getComputedStyle(document.body).backgroundColor,
            ink: getComputedStyle(document.body).color,
          }));
          assert.ok(light(background) < 60 && light(ink) > 180, `${hash}: ${ink} on ${background} is not dark`);
        });
      }));

    test("every kind of page fits a narrow window, 640 px wide", () =>
      withPage({ viewport: { width: 640, height: 900 } }, async (watched) => {
        await eachKindOfPage(site, watched, async (hash) => {
          assert.equal(await scrollsSideways(watched.page), false, `${hash} scrolls sideways at 640 px`);
        });
      }));
  });
}
