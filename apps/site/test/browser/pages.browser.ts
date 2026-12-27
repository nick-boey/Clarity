// Every page of the Site, drawn in a real browser for Clarity's own model and for the example
// model. A page fails when it logs an error, when a request fails, or when a view cannot be drawn.

import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import axe from "axe-core";
import { chromium } from "playwright";
import type { Browser, BrowserContextOptions, Locator, Page } from "playwright";
import { EXAMPLE, ROOT, contextHash, openPage, scrollsSideways, startSite, termHash } from "./harness.ts";
import type { RunningSite, Watched } from "./harness.ts";

declare global {
  interface Window {
    axe: typeof axe;
  }
}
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
    [`${contextHash(term.context)}?panel=neighbours`, ".view.context #neighbours-panel"],
    [`${contextHash(term.context)}?view=sentences`, ".view.context"],
    [termHash(term.id), ".view.term"],
    [`${termHash(term.id)}?at=timeline`, ".view.term #timeline"],
    ["#/review", ".view.review"],
    ["#/findings", ".view.findings-panel"],
    [`#/search?q=${encodeURIComponent(term.name)}`, ".view.search-view .result"],
    ["#/verbs", ".view.verbs"],
    ["#/history", ".view.history"],
  ];
  for (const [hash, selector] of pages) {
    await watched.show(hash, selector);
    await each(hash);
  }
}

/** A control of the map, by the name it shows when pointed at. */
const tipped = (scope: Page | Locator, name: string, _options?: { exact: boolean }): Locator =>
  scope.locator(`[data-tip="${name}"]`);

/** Choose an option of one of the map's pickers, as a person does: open its list, then take the option. */
async function pick(page: Page, label: string, value: string): Promise<void> {
  const picker = page.locator(`.picker[data-picker="${label}"]`);
  await picker.locator(".picker-button").click();
  await picker.locator(`[role="option"][data-value="${value}"]`).click();
}

// Exercise Term Fold settings independently of the single-relationship layout.
async function includeSingleRelations(page: Page) {
  await tipped(page, "Map preferences").click();
  await page.getByRole("button", { name: "Advanced visibility rules" }).click();
  await page.getByLabel("Reclaim space for single-relationship Terms").uncheck();
  await page.getByRole("button", { name: "Apply rules" }).click();
  await page.locator(".single-relation-term:not(.focus)").first().waitFor({ state: "attached" });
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
        await watched.show("", ".explore .context-heading");
        assert.equal(await page.title(), `${site.model.name} · Clarity`);
        // One plot for each Bounded Context, and one for each External System that has Terms.
        const islands = site.model.externalSystems.filter((system) => system.groups.length).length;
        assert.equal(await page.locator(".context-heading").count(), site.model.contexts.length + islands);
        assert.equal(await page.locator(".info-panel").isVisible(), false);
        const term = site.model.terms[0];
        await page.keyboard.press("/");
        await page.locator(".explore-search").fill(term.name);
        await page.locator(".context-tree").getByRole("link", { name: term.name, exact: true }).first().click();
        await page.locator(".explore-map .node.focus").waitFor();
        assert.ok(await page.locator(".info-panel").isHidden());
        await tipped(page, "Details").click();
        assert.equal(await page.locator(".info-body h1").first().textContent(), term.name);
        await page.locator('[data-tip="Review"]').click();
        assert.ok(await page.locator(".review-queue").isVisible());
        await page.locator('[data-tip="Details"]').click();
        assert.ok(await page.locator(".info-body .definition.lede").isVisible());
      }));

    test("a context link opens Details and the Domain shortcut fits on a phone", () =>
      withPage({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" }, async (watched) => {
        const { page } = watched;
        const context = site.model.contexts[0];
        await watched.show("#/explore?context=" + context.id, ".info-body h1");
        assert.equal(await page.locator(".info-body h1").first().textContent(), context.name);
        await tipped(page, "Hide panel", { exact: true }).click();
        await tipped(page, "Map options", { exact: true }).click();
        await pick(page, "Zoom to", "domain");
        await page.locator(".model-world.overview-scale").waitFor();
        const labels = await page.locator(".context-heading").evaluateAll((nodes) =>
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

    if (dir === ROOT) {
      test("Page and Map keep the same parent when following a nested context", () =>
        withPage({ reducedMotion: "reduce" }, async ({ page, show }) => {
          await show(contextHash("viewing"), ".view.context");
          const child = '[data-layer="visibility"][data-parent="viewing"] .tree-name';
          assert.ok(await page.locator("#side " + child).isVisible());
          await page.locator('.view.context .proposed-links a[href="#/context/visibility"]').click();
          await page.locator('.view.context .selection-kind a[href="#/context/viewing"]').waitFor();
          await page.locator(".top .atlas-brand .view-switch a").click();
          await page.locator(".explore-nav " + child).waitFor();
          await page.locator('.model-context[data-context="visibility"].active-plot').waitFor();
        }));
      test("boundary and path cards share zoom levels, scale and visibility rules", () =>
        withPage({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" }, async ({ page, show }) => {
          await show("", ".rim-crossing");
          const marker = page.locator('.rim-crossing[data-to="visibility"]');
          const rim = page.locator('.rim-card[data-to="visibility"]');
          const path = page.locator('.highway-count[data-from="authoring"][data-to="model"]');
          const scale = (card: Locator) => card.evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).a);
          const zoom = page.getByRole("slider", { name: "Map zoom" });
          for (const percent of [10, 49, 50, 60, 100]) {
            await zoom.evaluate((el: HTMLInputElement, n) => {
              el.value = String(Math.round(100 * Math.log2(n / 100)));
              el.dispatchEvent(new Event("input", { bubbles: true }));
            }, percent);
            await page
              .locator(".percent")
              .filter({ hasText: new RegExp("^" + percent + "%$") })
              .waitFor();
            assert.equal(await path.isVisible(), percent >= 50);
            assert.equal(await rim.isVisible(), await path.isVisible());
            assert.equal(await scale(rim), await scale(path));
          }
          await tipped(page, "Map preferences").click();
          await page.getByRole("button", { name: "Advanced visibility rules" }).click();
          await page.getByLabel("Paths between BCs · ≥100%").selectOption("Hide");
          await page.getByRole("button", { name: "Apply rules" }).click();
          await path.waitFor({ state: "hidden" });
          assert.ok(await rim.isHidden());
          assert.ok(await marker.isHidden());
        }));
      test("a parent and child share one selectable card on the child's contour", () =>
        withPage({ reducedMotion: "reduce" }, async ({ page, show }) => {
          await show("#/explore?context=viewing", ".rim-crossing");
          const marker = page.locator('.rim-crossing[data-from="viewing"][data-to="visibility"]');
          const card = page.locator('.rim-card[data-from="viewing"][data-to="visibility"]');
          assert.equal(await card.count(), 1);
          assert.ok(await card.isHidden());
          // The card appears directly under the pointer, covering its marker.
          const dot = (await marker.boundingBox())!;
          await page.mouse.move(dot.x + dot.width / 2, dot.y + dot.height / 2);
          await card.waitFor();
          await page.mouse.move(2, 2);
          await card.waitFor({ state: "hidden" });
          await page.keyboard.press("Tab");
          await marker.focus();
          await card.waitFor();
          assert.equal(
            await page
              .locator(
                '.highway[data-from="viewing"][data-to="visibility"],.highway[data-from="visibility"][data-to="viewing"]',
              )
              .count(),
            0,
          );
          assert.equal(await page.locator('.junction[data-context="visibility"][data-to="viewing"]').count(), 0);
          const onRim = () =>
            card.locator(":scope > rect").evaluate((rect) => {
              const { x, y, width, height } = rect.getBoundingClientRect();
              const border = document.querySelector<SVGPathElement>('.context-border[data-border="visibility"]')!;
              const point = new DOMPoint(x + width / 2, y + height / 2).matrixTransform(
                border.getScreenCTM()!.inverse(),
              );
              const outline = new Path2D(border.getAttribute("d")!);
              const canvas = document.createElement("canvas").getContext("2d")!;
              return (
                !canvas.isPointInPath(outline, point.x, point.y - 1) &&
                canvas.isPointInPath(outline, point.x, point.y + 1)
              );
            });
          assert.ok(await onRim());
          await card.click();
          await page.locator(".crossing-details").waitFor();
          assert.ok(await onRim());
          await page.keyboard.press("m");
          await card.locator(".metric-mentions").first().waitFor({ state: "detached" });
          assert.ok(await card.locator(".metric-relationships").first().isVisible());
          await page.keyboard.press("o");
          await card.locator(".metric-relationships").first().waitFor({ state: "detached" });
          assert.ok(await onRim());
        }));
      test("the path from Checking to Stewardship stays outside Viewing, open or folded", () =>
        withPage({ viewport: { width: 1500, height: 960 }, reducedMotion: "reduce" }, async ({ page, show }) => {
          await show("", ".highway");
          const path = page.locator('.highway[data-from="checking"][data-to="stewardship"] > path').first();
          const outside = () =>
            path.evaluate((line: SVGPathElement) => {
              const border = document.querySelector<SVGPathElement>('.context-border[data-border="viewing"]')!;
              const outline = new Path2D(border.getAttribute("d")!);
              const transform = border.getScreenCTM()!.inverse().multiply(line.getScreenCTM()!);
              const canvas = document.createElement("canvas").getContext("2d")!;
              const length = line.getTotalLength();
              for (let i = 0; i <= length; i += 4) {
                const point = line.getPointAtLength(i).matrixTransform(transform);
                if (canvas.isPointInPath(outline, point.x, point.y)) return false;
              }
              return length > 0;
            });
          assert.ok(await outside());
          await path.dispatchEvent("click");
          const card = await page.locator(".highway-count.chosen > rect").boundingBox();
          const controls = await page.locator(".percent").boundingBox();
          assert.ok(card && controls && card.y + card.height < controls.y);
          await page.locator('.model-context[data-context="viewing"] .context-fold').click();
          await page.locator('.model-context.context-folded[data-context="viewing"]').waitFor();
          assert.ok(await outside());
        }));
      test("nested contexts keep their space and fold Crossings back to the parent", () =>
        withPage({ reducedMotion: "reduce" }, async ({ page, show }) => {
          await show("#/explore?context=viewing", ".highway");
          const parent = page.locator('.model-context[data-context="viewing"]');
          const child = page.locator('.model-context[data-context="visibility"]');
          const border = page.locator('.context-border[data-border="visibility"]');
          const originalBorder = await border.getAttribute("d");
          const inside = await child.evaluate((el) => {
            const outer = document.querySelector('.model-context[data-context="viewing"]')!.getBoundingClientRect();
            const inner = el.getBoundingClientRect();
            return (
              inner.left > outer.left &&
              inner.top > outer.top &&
              inner.right < outer.right &&
              inner.bottom < outer.bottom
            );
          });
          assert.ok(inside);
          const siblings = page.locator('.highway[data-from="geography"][data-to="visibility"]');
          const outer = page.locator('.highway[data-from="model"][data-to="viewing"]');
          assert.equal(await siblings.count(), 1);
          assert.equal(await outer.getAttribute("data-crossing"), "8");
          await parent.locator(".context-fold").click();
          await child.waitFor({ state: "hidden" });
          assert.equal(await siblings.count(), 0);
          assert.equal(await outer.getAttribute("data-crossing"), "11");
          await outer.dispatchEvent("click");
          assert.equal(await page.locator(".crossing-details").count(), 2);
          await parent.locator(".context-fold").click();
          await child.waitFor({ state: "visible" });
          assert.equal(await border.getAttribute("d"), originalBorder);
          assert.equal(await outer.getAttribute("data-crossing"), "8");
          await child.locator(".context-fold").click();
          await page.locator('.model-context.context-folded[data-context="visibility"]').waitFor();
          assert.equal(await siblings.count(), 1);
          await page.locator('[data-layer="visibility"] .tree-name').click();
          await page.locator('.node[data-node="visibility/item"]').waitFor();
        }));
      test("zoom keeps Term positions and paths fixed and selecting a heading frames its contents", () =>
        withPage({ viewport: { width: 1180, height: 756 }, reducedMotion: "reduce" }, async (watched) => {
          const { page } = watched;
          await watched.show("", ".context-heading");
          const plot = page.locator('.model-context[data-context="model"]');
          const authoring = page.locator('.model-context[data-context="authoring"]');
          const summary = site.model.contexts.find((c) => c.id === "model")!.summary;
          assert.equal(await plot.locator(".context-summary").textContent(), summary);
          const world = page.locator(".model-world");
          const camera = () => world.evaluate((el) => el.style.transform);
          const start = await camera();
          const width = () =>
            page
              .locator(".edge:not(.direct) path:not(.edge-reach,.edge-way,.path-casing)")
              .first()
              .evaluate((el) => {
                if (!(el instanceof SVGPathElement)) throw new Error("Expected a Term Relationship path");
                return parseFloat(getComputedStyle(el).strokeWidth) * el.getScreenCTM()!.a;
              });
          const introductions = await page.locator(".context-summary").evaluateAll((elements) =>
            elements.map((el) => {
              const style = getComputedStyle(el);
              return [style.fontSize, style.textAlign];
            }),
          );
          assert.equal(new Set(introductions.map(([size]) => size)).size, 1);
          assert.ok(introductions.every(([, align]) => align === "left"));
          const stroke = await width();
          const geometry = () =>
            world
              .locator(".node[data-node],.edge path.path-casing")
              .evaluateAll((els) => els.map((el) => el.getAttribute("d") ?? el.getAttribute("transform")));
          const initialGeometry = await geometry();
          assert.ok(initialGeometry.length > site.model.terms.length);
          assert.equal(await page.locator(".map-fold").count(), 0);
          for (const level of ["domain", "groups", "terms", "domain"]) {
            await pick(page, "Zoom to", level);
            await page
              .locator(".percent")
              .filter({ hasText: level === "domain" ? /^10%$/ : level === "groups" ? /^28%$/ : /^100%$/ })
              .waitFor();
            assert.deepEqual(await geometry(), initialGeometry);
            assert.ok(Math.abs(stroke - (await width())) < 0.02);
            assert.equal(await plot.locator(".group-heading").count(), 0);
            assert.equal(await authoring.locator(".group-heading").first().isVisible(), level !== "domain");
            await page.mouse.move(1, 1);
            await page.waitForFunction((terms) => {
              const node = document.querySelector(".model-world .node[data-node]")!;
              return (Number(getComputedStyle(node).opacity) === 1) === terms;
            }, level === "terms");
          }
          await authoring.locator(".context-name").hover();
          assert.ok(await page.locator(".atlas-tip").isHidden());
          await authoring.locator(".context-name").click();
          assert.ok(await page.locator(".info-panel").isHidden());
          await page.locator(".active-plot").first().waitFor();
          assert.notEqual(await camera(), start);
          const contextView = await camera();
          await authoring.locator(".group-name").first().click();
          assert.ok(await page.locator(".info-panel").isHidden());
          await page.locator(".terrace.selected").first().waitFor();
          assert.notEqual(await camera(), contextView);
          await tipped(page, "Previous map view").click();
          assert.equal(await camera(), contextView);
        }));
      test("the path between two contexts says what crosses and is chosen as a whole", () =>
        withPage({ viewport: { width: 1180, height: 756 }, reducedMotion: "reduce" }, async (watched) => {
          const { page } = watched;
          await watched.show("", ".highway.selectable");
          // No Term Relationship is drawn across a boundary: one path joins each pair of contexts.
          const contexts = new Map(site.model.terms.map((term) => [term.id, term.context]));
          const drawn = await page
            .locator(".edge")
            .evaluateAll((edges) =>
              edges.map((edge) => [edge.getAttribute("data-from"), edge.getAttribute("data-to")]),
            );
          assert.ok(drawn.length > 0);
          for (const [from, to] of drawn) assert.equal(contexts.get(from!), contexts.get(to!), `${from} to ${to}`);
          const path = page.locator('.highway.selectable[data-from="authoring"][data-to="model"]');
          assert.equal(
            await path.getAttribute("aria-label"),
            "Context Relationship: Authoring needs Domain Modelling. Authoring to Domain Modelling: 6 relationships, 34 mentions. Domain Modelling to Authoring: 0 relationships, 0 mentions.",
          );
          // The path carries the Context Relationship Metrics: for each direction an arrow and a count of
          // the Crossing Relationships, then a dashed arrow and a count of the Crossing Mentions.
          const metrics = page.locator('.highway-count[data-from="authoring"][data-to="model"]');
          const ways = await metrics.locator(".metric-way").evaluateAll((rows) =>
            rows.map((row) => ({
              from: row.getAttribute("data-from"),
              to: row.getAttribute("data-to"),
              counts: Array.from(row.querySelectorAll(".metric"), (metric) => metric.textContent),
              turns: Array.from(row.querySelectorAll(".metric-arrow"), (arrow) =>
                Number(/rotate\((-?[\d.]+)/.exec(arrow.getAttribute("transform") ?? "")?.[1]),
              ),
            })),
          );
          assert.deepEqual(
            ways.map(({ from, to, counts }) => [from, to, ...counts]),
            [["authoring", "model", "6", "34"]],
          );
          assert.equal(ways[0].turns[0], ways[0].turns[1]);
          const angles = await page
            .locator('.highway-count[data-from="authoring"][data-to="checking"] .metric-way .metric-arrow')
            .evaluateAll((arrows) =>
              arrows.map((arrow) => Number(/rotate\((-?[\d.]+)/.exec(arrow.getAttribute("transform") ?? "")?.[1])),
            );
          assert.equal(Math.abs(angles[2] - angles[0]), 180, "Arrows for both directions point opposite ways");
          assert.deepEqual(await metrics.locator(".metric-name text").allTextContents(), [
            "Authoring",
            "Domain Modelling",
          ]);
          // A direction that nothing crosses in has no row.
          const oneWay = page.locator('.highway-count[data-from="history"][data-to="viewing"] .metric-way');
          assert.equal(await oneWay.count(), 1);
          assert.equal(await oneWay.getAttribute("data-from"), "viewing");
          // The path is wider the more Crossing Relationships cross between its two contexts.
          const drawnWidth = (from: string, to: string) =>
            page
              .locator(`.highway[data-from="${from}"][data-to="${to}"] > path`)
              .first()
              .evaluate((line) => parseFloat(getComputedStyle(line).strokeWidth));
          assert.equal(await path.getAttribute("data-crossing"), "6");
          assert.ok((await drawnWidth("authoring", "model")) > (await drawnWidth("history", "viewing")));
          assert.ok((await drawnWidth("history", "viewing")) > (await drawnWidth("authoring", "history")));
          // The metrics are part of the map. With the whole map in view they are too small to read and are
          // not drawn, until the path is pointed at: then they come up at a size that can be read.
          assert.ok(await page.locator(".model-world:not(.term-scale)").isVisible());
          assert.ok(await metrics.isHidden());
          const points = await path.locator(".edge-reach").evaluate((reach) => {
            if (!(reach instanceof SVGPathElement)) throw new Error("The path has nothing to point at");
            return Array.from({ length: 19 }, (_, i) =>
              reach.getPointAtLength((reach.getTotalLength() * (i + 1)) / 20).matrixTransform(reach.getScreenCTM()!),
            )
              .filter(({ x, y }) => document.elementFromPoint(x, y) === reach)
              .map(({ x, y }) => ({ x, y }));
          });
          assert.ok(points.length >= 2, "The connection has two points to hover over");
          const first = points[0];
          const last = points.at(-1)!;
          await page.mouse.move(first.x, first.y + 4);
          await page.locator(".highway-count.following").waitFor();
          assert.deepEqual(await metrics.locator(".metric-description text").allTextContents(), [
            "Authoring → Domain Modelling",
            "6 relationships · 34 mentions",
          ]);
          const card = (await metrics.locator("> rect").boundingBox())!;
          assert.ok(card.height > 30, "Metrics that are pointed at can be read");
          assert.ok(Math.abs(card.y - first.y) < 2, "The card touches the connection even with the pointer off centre");
          await page.mouse.move(last.x, last.y + 4);
          const moved = (await metrics.locator("> rect").boundingBox())!;
          assert.ok(Math.abs(moved.x - card.x - (last.x - first.x)) < 2, "The card slides along the connection");
          assert.ok(Math.abs(moved.y - last.y) < 2, "The card stays on the connection");
          assert.ok(await page.locator(".atlas-tip").isHidden());
          assert.equal(await path.locator(".crossing-flow").count(), 0, "Chevrons respect reduced motion");
          await path.focus();
          await page.keyboard.press("Enter");
          await page.locator(".highway.chosen").waitFor();
          assert.equal(await page.locator(".highway.chosen").count(), 1);
          // The metrics of the chosen path stay in view.
          await page.mouse.move(2, 2);
          assert.equal(await page.locator(".highway-count.chosen").count(), 1);
          assert.ok(await metrics.isVisible());
          assert.ok(await oneWay.isHidden());
          assert.ok(await page.locator(".info-panel").isHidden());
          await tipped(page, "Details").click();
          const details = page.locator(".crossing-details");
          await details.waitFor();
          assert.equal(await page.locator(".selection-kind > span").textContent(), "Context Relationship");
          assert.equal(await page.locator(".info-body h1").textContent(), "Authoring → Domain Modelling");
          assert.equal(await page.locator(".selection-facts").textContent(), "6 relationships · 34 mentions");
          assert.deepEqual(await details.locator("h2").allInnerTexts(), [
            "Authoring to Domain Modelling",
            "Domain Modelling to Authoring",
          ]);
          assert.deepEqual(await details.locator("summary").allInnerTexts(), [
            "6 Crossing Relationships",
            "34 Crossing Mentions",
          ]);
          assert.match(await details.innerText(), /A Translator produces a Domain Model/);
          await page.keyboard.press("Escape");
          await page.locator(".highway.chosen").waitFor({ state: "detached" });
          assert.ok(await metrics.isHidden());
          // From half size up, every path shows its metrics, and they choose the path as the path itself does.
          await page.getByRole("button", { name: "Reset zoom to 100%" }).click();
          await page.locator(".model-world.term-scale").waitFor();
          assert.equal(
            await page
              .locator(".highway-count")
              .evaluateAll((all) => all.filter((el) => getComputedStyle(el).display === "none").length),
            0,
          );
          const namesFit = await page.locator(".highway-count").evaluateAll((cards) =>
            cards.every((badge) => {
              const names = Array.from(badge.querySelectorAll(".metric-name text"));
              const box = badge.querySelector(":scope > rect")!.getBoundingClientRect();
              return (
                names.length === 2 &&
                names.every((label) => {
                  const text = label.getBoundingClientRect();
                  return (
                    text.width > 0 &&
                    text.left >= box.left &&
                    text.right <= box.right &&
                    text.top >= box.top - 1 &&
                    text.bottom <= box.bottom + 1
                  );
                })
              );
            }),
          );
          assert.ok(namesFit, "Both names fit inside the card at reading zoom");
          await metrics.dispatchEvent("click");
          await page.locator('.highway.chosen[data-from="authoring"][data-to="model"]').waitFor();
        }));
      test("a selected context shows Outside Terms only when a Crossing is opened", () =>
        withPage({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" }, async ({ page, show }) => {
          await show("#/explore?context=authoring", ".crossing-marker");
          assert.equal(await page.locator(".edge.crossing-path").count(), 0);
          const bubble = page.locator('.crossing-marker.relationship[data-out="model"]');
          const mentions = page.locator('.crossing-marker.mention[data-out="model"]');
          const arcs = page.locator(".crossing-arc");
          assert.equal(await arcs.count(), 0);
          assert.equal(await mentions.locator(":scope > text").textContent(), "25");
          assert.match(
            (await bubble.getAttribute("aria-label")) ?? "",
            /Domain Modelling, 5 relationships, 4 outside terms/,
          );
          assert.equal(await page.locator(".crossing-list").isVisible(), false);
          assert.equal(await bubble.locator(":scope > text").textContent(), "5");
          const match = page.locator('.node.crossing-match[data-node="authoring/neighbouring-context"]');
          const inner = await bubble.locator("circle").boundingBox();
          const outer = await mentions.locator("circle").boundingBox();
          assert.ok(inner && outer && outer.x + outer.width < inner.x);
          await bubble.locator("circle").hover();
          assert.ok((await arcs.count()) > 1);
          const overlay = page.locator(".graph > .nodes ~ .crossing-arcs");
          assert.equal(await overlay.evaluate((el) => getComputedStyle(el).pointerEvents), "none");
          assert.equal(await page.locator(".crossing-arcs + .crossing-markers").count(), 1);
          await match.waitFor();
          assert.equal(await page.locator(".crossing-item").count(), 0);
          await page.mouse.move(2, 2);
          assert.equal(await match.count(), 0);
          assert.equal(await arcs.count(), 0);
          await mentions.locator("circle").click();
          await page.mouse.move(2, 2);
          assert.ok((await page.locator(".crossing-arc.mention").count()) > 1);
          assert.equal(await page.locator(".crossing-arc.relationship").count(), 0);
          // A single parabola from the left boundary has linear horizontal
          // travel and reaches above the straight line at its midpoint.
          for (const path of await arcs.locator(".arc-line").all()) {
            const d = (await path.getAttribute("d"))!;
            assert.match(d, /^M[^A-Za-z]+Q[^A-Za-z]+$/);
            const [x, y, controlX, controlY, endX, endY] = d.slice(1).split(/[ Q]+/).map(Number);
            assert.ok(Math.abs(controlX - (x + endX) / 2) < 0.001);
            assert.ok(controlY < (y + endY) / 2);
          }
          const start = await arcs
            .first()
            .locator(".arc-line")
            .evaluate((el) => {
              if (!(el instanceof SVGPathElement)) throw new Error("Expected an arc");
              const p = el.getPointAtLength(0).matrixTransform(el.getScreenCTM()!);
              return { x: p.x, y: p.y };
            });
          const origin = await mentions.locator("circle").boundingBox();
          assert.ok(
            origin &&
              Math.abs(start.x - origin.x - origin.width / 2) < 1 &&
              Math.abs(start.y - origin.y - origin.height / 2) < 1,
          );
          assert.equal(await page.locator(".crossing-item.mention-only").count(), 9);
          await bubble.locator(".crossing-name").click();
          assert.equal(await page.locator(".crossing-item.mention-only").count(), 0);
          await page.locator(".crossing-list").getByRole("button", { name: "Bounded Context", exact: true }).click();
          await page.mouse.move(2, 2);
          await match.waitFor();
          assert.match(await page.locator(".crossing-caption").innerText(), /Neighbouring Context/);
          assert.equal(await arcs.count(), 1);
          assert.equal(await arcs.first().getAttribute("data-local"), "authoring/neighbouring-context");
          assert.match(page.url(), /context=authoring/);
          await page.keyboard.press("Escape");
          assert.equal(await bubble.getAttribute("aria-expanded"), "false");
          assert.equal(await page.locator(".crossing-list").isVisible(), false);
          await bubble.press("Enter");
          await page.getByRole("button", { name: "Full details" }).click();
          await page.locator(".crossing-details").waitFor();
        }));
      test("phone Crossing bubbles open and close the Outside Terms row", () =>
        withPage({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" }, async ({ page, show }) => {
          await show("#/explore?context=viewing", ".crossing-marker");
          const first = page.locator('.crossing-marker.relationship[data-out="model"]');
          assert.equal(await page.locator(".crossing-list").isVisible(), false);
          assert.equal(await first.locator(":scope > text").textContent(), "8");
          assert.equal(await page.locator('.crossing-marker.mention[data-out="authoring"] > text').textContent(), "1");
          assert.equal(await page.locator('.crossing-marker.relationship[data-out="authoring"]').count(), 0);
          await page.keyboard.press("m");
          assert.equal(await first.locator(":scope > text").textContent(), "8");
          assert.equal(await page.locator('.crossing-marker[data-out="authoring"]').count(), 0);
          await page.keyboard.press("m");
          await page.locator('.crossing-marker[data-out="authoring"]').waitFor({ state: "attached" });
          await first.locator("circle").click();
          await page.locator(".crossing-item").first().waitFor();
          assert.ok(await page.locator(".phone-zoom .map-filters").isVisible());
          const tray = await page.locator(".crossing-list").boundingBox();
          const marker = await page.locator(".crossing-marker").first().boundingBox();
          assert.ok(tray && marker && tray.y + tray.height < marker.y);
          await page.getByRole("button", { name: "More outside terms" }).click();
          await page.waitForFunction(() => (document.querySelector(".crossing-items")?.scrollLeft ?? 0) > 0);
          await page.getByRole("button", { name: "Close Outside Terms" }).click();
          assert.equal(await page.locator(".crossing-list").isVisible(), false);
          await first.locator("circle").click();
          await first.locator("circle").click();
          assert.equal(await page.locator(".crossing-list").isVisible(), false);
        }));
      test("Crossing markers sit on their boundaries and directional chevrons move on hover and selection", () =>
        withPage({ viewport: { width: 1180, height: 756 }, reducedMotion: "no-preference" }, async ({ page, show }) => {
          await show("", ".highway.selectable");
          const route = page.locator('.highway.selectable[data-from="authoring"][data-to="model"]');
          const ends = await route.evaluate((el) => {
            if (!(el instanceof SVGGElement)) throw new Error("Expected a Context Relationship group");
            const path = el.querySelector<SVGPathElement>(".edge-reach")!;
            const length = path.getTotalLength();
            const from = el.dataset.from!;
            const to = el.dataset.to!;
            const canvas = document.createElement("canvas").getContext("2d")!;
            return [
              [from, to, 0, 1],
              [to, from, length, length - 1],
            ].map(([home, other, at, next]) => {
              const point = path.getPointAtLength(Number(at));
              const outside = path.getPointAtLength(Number(next));
              const inside = new DOMPoint(2 * point.x - outside.x, 2 * point.y - outside.y);
              const marker = document.querySelector<SVGCircleElement>(
                `.junction[data-context="${home}"][data-to="${other}"]`,
              )!;
              const border = document.querySelector<SVGPathElement>(`.context-border[data-border="${home}"]`)!;
              const outline = new Path2D(border.getAttribute("d")!);
              return (
                Math.hypot(point.x - marker.cx.baseVal.value, point.y - marker.cy.baseVal.value) < 0.02 &&
                canvas.isPointInPath(outline, inside.x, inside.y) &&
                !canvas.isPointInPath(outline, outside.x, outside.y)
              );
            });
          });
          assert.deepEqual(ends, [true, true]);
          const pointer = await route.locator(".edge-reach").evaluate((path) => {
            if (!(path instanceof SVGPathElement)) throw new Error("Expected a Context Relationship path");
            for (const part of [0.3, 0.7, 0.5]) {
              const { x, y } = path
                .getPointAtLength(part * path.getTotalLength())
                .matrixTransform(path.getScreenCTM()!);
              if (document.elementFromPoint(x, y) === path) return { x, y };
            }
            throw new Error("Expected a visible point on the connection");
          });
          await page.mouse.move(pointer.x, pointer.y);
          const moving = route.locator(".crossing-chevron").first();
          const position = () =>
            moving.evaluate((el) => {
              if (!(el instanceof SVGGraphicsElement)) throw new Error("Expected an SVG chevron");
              const { e, f } = el.getCTM()!;
              return [e, f];
            });
          const moves = async () => {
            const initialPosition = await position();
            await page.waitForFunction(([x, y]) => {
              const arrow = document.querySelector<SVGGraphicsElement>(".crossing-chevron");
              const at = arrow?.getCTM();
              return !!at && Math.hypot(at.e - x, at.f - y) > 5;
            }, initialPosition);
          };
          await moves();
          await page.mouse.move(1, 1);
          await moving.waitFor({ state: "detached" });
          await page.mouse.click(pointer.x, pointer.y);
          await page.mouse.move(1, 1);
          await page.locator(".highway.chosen").waitFor();
          await moves();
          await page.waitForFunction(() => {
            const path = document.querySelector<SVGPathElement>(".highway.chosen .edge-reach");
            const card = document.querySelector(".highway-count.chosen > rect")?.getBoundingClientRect();
            if (!path || !card) return false;
            const middle = path.getPointAtLength(path.getTotalLength() / 2).matrixTransform(path.getScreenCTM()!);
            return Math.abs(card.top - middle.y) < 2;
          });
          const middle = await route.locator(".edge-reach").evaluate((path) => {
            if (!(path instanceof SVGPathElement)) throw new Error("Expected a Context Relationship path");
            const { x, y } = path.getPointAtLength(path.getTotalLength() / 2).matrixTransform(path.getScreenCTM()!);
            return { x, y };
          });
          await page.mouse.move(middle.x, middle.y);
          await page.locator(".highway-count.chosen.following").waitFor();
        }));
      test("a Crossing opens to show the Outside Terms a Term uses, with each Definition in reach", () =>
        withPage({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" }, async ({ page, show }) => {
          const term = "authoring/neighbouring-context";
          await show(`#/explore?term=${term}&panel=term`, ".node.focus");
          const card = page.locator('.node.outside-term[data-node="outside:authoring:model/bounded-context"]');
          await card.waitFor();
          const heading = page.locator('.node.crossing-heading[data-node="crossing:authoring:model"]');
          assert.equal(await heading.locator(".name").textContent(), "Domain Modelling");
          // The path stops at the card, and the Term of the other context is not lit from here.
          const path = page.locator(
            `.edge.crossing-path[data-from="${term}"][data-to="outside:authoring:model/bounded-context"]`,
          );
          await path.waitFor();
          assert.equal(await page.locator(`.edge[data-from="${term}"][data-to="model/bounded-context"]`).count(), 0);
          assert.equal(await page.locator('.node.adjacent[data-node="model/bounded-context"]').count(), 0);
          const more = page.locator(".node.crossing-more");
          assert.equal(await more.textContent(), "+ 5 mentions");
          assert.equal(await page.locator(".edge.crossing-path.mention").count(), 0);
          await page.keyboard.press("o");
          await card.waitFor({ state: "detached" });
          assert.equal(await page.locator(".edge.crossing-path").count(), 0);
          await page.keyboard.press("o");
          await more.click();
          // A Term the Definition only mentions has a card too, on a dotted path.
          await page
            .locator(`.edge.crossing-path.mention[data-from="${term}"][data-to="outside:authoring:model/domain-model"]`)
            .waitFor();
          await page
            .locator('.node.outside-term.mention-only[data-node="outside:authoring:model/domain-model"]')
            .waitFor();
          assert.equal(await more.textContent(), "Hide 5 mentions");
          await page.mouse.move(2, 2);
          assert.equal(await page.locator(".edge-label.repeated-mention:visible").count(), 0);
          const link = page.locator("a.outside-tip").filter({ has: card });
          assert.match(
            (await link.getAttribute("data-tip"))!,
            /^Bounded Context · Domain Modelling\nA part of a domain inside which every Term has exactly one meaning/,
          );
          await link.hover();
          await page.locator(".atlas-tip.wide").waitFor();
          const panel = page.locator(".info-body .outside-terms");
          assert.equal(await panel.locator("h2").textContent(), "From other contexts");
          assert.match(await panel.locator(".outside-card").first().innerText(), /Domain Modelling/);
          // The whole path is chosen from the heading of the Crossing.
          await more.click();
          await page.locator(".edge.crossing-path.mention").first().waitFor({ state: "detached" });
          await heading.click();
          const chosen = page.locator('.highway.chosen[data-from="authoring"][data-to="model"]');
          await chosen.waitFor();
          await page.locator(".crossing-details").waitFor();
          // Going back returns to the Term, and coming forward chooses the path again.
          await tipped(page.locator(".info-heading"), "Previous selection").click();
          await chosen.waitFor({ state: "detached" });
          await page.locator(`.node.focus[data-node="${term}"]`).waitFor();
          await tipped(page.locator(".info-heading"), "Next selection").click();
          await chosen.waitFor();
          // Following the card takes the reader to the Term in its own context.
          await tipped(page.locator(".info-heading"), "Previous selection").click();
          await card.click();
          await page.locator('.node.focus[data-node="model/bounded-context"]').waitFor();
        }));
      test("G lays out each context as a whole and restores the grouped layout", () =>
        withPage({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" }, async ({ page, show }) => {
          await show("#/explore?context=authoring", ".group-border");
          const positions = () =>
            page.locator('.node[data-node^="authoring/"]').evaluateAll((nodes) =>
              nodes
                .map((n) => {
                  if (!(n instanceof SVGGraphicsElement)) throw new Error("Expected a Term card");
                  const { e: x, f: y } = n.transform.baseVal.getItem(0).matrix;
                  return { id: n.dataset.node, x, y };
                })
                .toSorted((a, b) => a.id!.localeCompare(b.id!)),
            );
          const grouped = await positions();
          const toggle = page.getByLabel("Show group boundaries", { exact: true });
          assert.ok(await toggle.isChecked());
          await page.keyboard.press("g");
          await page.locator(".group-border").first().waitFor({ state: "detached" });
          assert.equal(await page.locator(".division,.group-heading").count(), 0);
          assert.ok(await page.locator('.context-border[data-border="authoring"]').isVisible());
          const flat = await positions();
          assert.deepEqual(
            flat.map((n) => n.id),
            grouped.map((n) => n.id),
          );
          const offsets = flat.map((n, i) => [n.x - grouped[i].x, n.y - grouped[i].y].join(","));
          assert.ok(new Set(offsets).size > 1, "The internal positions changed");
          await page.reload();
          await page.locator('.node[data-node="authoring/glossary-map"]').waitFor();
          assert.ok(!(await toggle.isChecked()));
          assert.equal(await page.locator(".group-border").count(), 0);
          await page.keyboard.press("g");
          await page.locator(".group-border").first().waitFor({ state: "attached" });
          assert.deepEqual(await positions(), grouped);
        }));
      test("visibility shortcuts independently toggle Mentions and relationships to Outside Terms", () =>
        withPage({ reducedMotion: "reduce" }, async ({ page, show }) => {
          await show("#/explore?term=authoring/neighbouring-context", ".node.focus");
          assert.equal(await page.locator(".crossing-arc").count(), 2);
          await page.locator(".crossing-marker.mention circle").click();
          await page.mouse.move(2, 2);
          assert.equal(await page.locator(".crossing-arc").count(), 1);
          assert.equal(await page.locator(".crossing-item.mention-only").count(), 5);
          await page.keyboard.press("Escape");
          assert.equal(await page.locator(".crossing-arc").count(), 2);
          await page.locator(".crossing-more").click();
          const mentions = page.locator(".edge.crossing-path.mention").first();
          const relationships = page.locator(".edge.crossing-path:not(.mention)").first();
          await mentions.waitFor();
          await relationships.waitFor();
          const filters = page.locator(".map-filters");
          assert.equal(await filters.locator("button svg").count(), 3);
          assert.equal(await filters.textContent(), "");
          assert.equal(await filters.locator('[aria-pressed="true"]').count(), 3);
          await page.keyboard.press("m");
          await mentions.waitFor({ state: "detached" });
          assert.equal(await page.locator(".crossing-arc.mention,.crossing-marker.mention").count(), 0);
          assert.equal(await filters.locator('[data-filter="mentions"]').getAttribute("aria-pressed"), "false");
          assert.ok(await relationships.isVisible());
          await page.keyboard.press("m");
          await mentions.waitFor();
          await page.keyboard.press("o");
          await relationships.waitFor({ state: "detached" });
          assert.equal(await page.locator(".crossing-arc.relationship,.crossing-marker.relationship").count(), 0);
          assert.equal(await page.locator(".crossing-arc.mention").count(), 1);
          assert.ok(await mentions.isVisible());
          await tipped(page, "Map preferences").click();
          const toggle = page.getByLabel("Show Outside Term Relationships", { exact: true });
          assert.equal(await toggle.isChecked(), false);
          await toggle.check();
          await relationships.waitFor();
        }));
      test("deprecated Terms are hidden by default and arrows step in Narrative Order", () =>
        withPage({ reducedMotion: "reduce" }, async ({ page, show }) => {
          await page.addInitScript(() => localStorage.setItem("clarity-order", "dependency"));
          await show("#/explore?term=model/verb&nav=terms", '.node.focus[data-node="model/verb"]');
          const deprecated = page.locator('.node[data-node="model/relation-type"]');
          assert.equal(await deprecated.count(), 0);
          assert.equal(
            await page.locator(".context-tree").getByRole("link", { name: "Relation Type", exact: true }).count(),
            0,
          );
          await page.locator(".explore-map").focus();
          await page.keyboard.press("ArrowRight");
          await page.locator('.node.focus[data-node="model/quantity"]').waitFor();
          await page.keyboard.press("ArrowLeft");
          await page.locator('.node.focus[data-node="model/verb"]').waitFor();
          await tipped(page, "Map preferences").click();
          const toggle = page.getByLabel("Show deprecated Terms", { exact: true });
          assert.equal(await toggle.isChecked(), false);
          await toggle.check();
          await deprecated.waitFor({ state: "attached" });
          await page.locator(".context-tree").getByRole("link", { name: "Relation Type", exact: true }).waitFor();
          await tipped(page, "Map preferences").click();
          await page.locator(".explore-map").focus();
          await page.keyboard.press("ArrowRight");
          await page.locator('.node.focus[data-node="model/relation-type"]').waitFor();
          await show(termHash("model/verb"), ".view.term");
          await page.keyboard.press("ArrowRight");
          await page.waitForURL("**/#/term/model/relation-type");
          await page.keyboard.press("ArrowLeft");
          await page.waitForURL("**/#/term/model/verb");
        }));
      test("Visibility rules return control to the map on a phone", () =>
        withPage({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" }, async ({ page, show }) => {
          await show("", ".context-heading");
          await tipped(page, "Map options", { exact: true }).click();
          await page.getByRole("button", { name: "Advanced visibility rules" }).click();
          await page.getByLabel("Visibility preset").selectOption("detail");
          await page.getByRole("button", { name: "Apply rules" }).click();
          assert.equal(await page.locator(".explore-map").getAttribute("inert"), null);
          assert.ok(await page.locator(".atlas-settings").isHidden());
        }));
      test("Visibility rules apply by zoom, persist and reset without moving the map", () =>
        withPage({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" }, async ({ page, show }) => {
          await show("", ".context-heading");
          const open = async () => {
            await tipped(page, "Map preferences").click();
            await page.getByRole("button", { name: "Advanced visibility rules" }).click();
          };
          const cell = page.getByLabel("Group titles · ≤10%");
          const apply = () => page.getByRole("button", { name: "Apply rules" }).click();
          await pick(page, "Zoom to", "domain");
          const title = page.locator(".group-heading").first();
          await title.waitFor({ state: "hidden" });
          const geometry = () =>
            page.locator(".node[data-node]").evaluateAll((nodes) => nodes.map((n) => n.getAttribute("transform")));
          const initialGeometry = await geometry();
          await open();
          await cell.selectOption("Show");
          await page.getByRole("button", { name: "Cancel" }).click();
          assert.ok(await title.isHidden());
          await open();
          assert.equal(await cell.inputValue(), "Hide");
          await cell.selectOption("Show");
          await page.getByLabel("BC boundaries · ≤10%").selectOption("Hide");
          await apply();
          await title.waitFor();
          assert.ok(await page.locator(".context-border").first().isHidden());
          assert.deepEqual(await geometry(), initialGeometry);
          await page.reload();
          await page.locator(".context-heading").first().waitFor();
          await open();
          assert.equal(await cell.inputValue(), "Show");
          await page.getByLabel("Visibility preset").selectOption("quiet");
          assert.equal(
            await page.getByLabel("Term Relationships · Outside Focus", { exact: true }).inputValue(),
            "Hide",
          );
          await page.getByRole("button", { name: "Restore defaults" }).click();
          assert.equal(await cell.inputValue(), "Hide");
          await apply();
          await pick(page, "Zoom to", "domain");
          await title.waitFor({ state: "hidden" });
          await page.locator(".context-border").first().waitFor();
        }));
      test("Visibility rules distinguish a selected Term from a selected Term Relationship", () =>
        withPage({ reducedMotion: "reduce" }, async ({ page, show }) => {
          await show("#/explore?term=model/term", ".node.focus");
          await tipped(page, "Map preferences").click();
          await page.getByRole("button", { name: "Advanced visibility rules" }).click();
          await page.getByLabel("Term Relationship labels · Term", { exact: true }).selectOption("Hide");
          await page.getByLabel("Terms · Outside Focus", { exact: true }).selectOption("Hide");
          await page.getByRole("button", { name: "Apply rules" }).click();
          await page.mouse.move(1, 1);
          await page.locator(".node.outside").first().waitFor({ state: "detached" });
          await page.locator(".edge.outside").first().waitFor();
          await page.locator(".edge-label.direct").first().waitFor({ state: "hidden" });
          await page.locator(".edge.direct.selectable").first().dispatchEvent("click");
          await page.locator(".edge-label.chosen").first().waitFor();
        }));
      test("Auto labels follow Focus, hover, selection and the 100% threshold", () =>
        withPage({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" }, async ({ page, show }) => {
          await show("#/explore?term=model/term&panel=term&focus=0", ".node.focus");
          await page.mouse.move(1, 1);
          const world = page.locator(".model-world");
          const zoom = async (value: number) => {
            await page.getByRole("slider", { name: "Map zoom" }).evaluate((el: HTMLInputElement, n) => {
              el.value = String(n);
              el.dispatchEvent(new Event("input", { bubbles: true }));
            }, value);
            await page
              .locator(".percent")
              .filter({ hasText: new RegExp("^" + Math.round(100 * 2 ** (value / 100)) + "%$") })
              .waitFor();
          };
          const heading = world.locator(".group-heading").first();
          const centred = () =>
            heading.evaluate((el) => {
              const h = el.getBoundingClientRect(),
                p = el.parentElement!.getBoundingClientRect();
              return (
                Math.abs(h.left + h.width / 2 - p.left - p.width / 2) < 1 &&
                Math.abs(h.top + h.height / 2 - p.top - p.height / 2) < 1
              );
            });
          // The heading moves in the frame after the zoom, so wait for it.
          const settles = async (wanted: boolean) => {
            for (let tries = 0; tries < 40 && (await centred()) !== wanted; tries++) await page.waitForTimeout(50);
            assert.equal(await centred(), wanted);
          };
          await zoom(-115);
          await settles(true);
          await zoom(-101);
          await settles(true);
          await zoom(-100);
          await settles(false);
          await zoom(-10);
          const others = world.locator(".edge-label:not(.direct)");
          assert.ok(await others.count());
          assert.equal(await world.locator(".edge-label:not(.direct):visible").count(), 0);
          assert.ok((await world.locator(".edge.direct").count()) > 0);
          assert.equal(
            await world.locator(".edge-label.direct:visible").count(),
            await world.locator(".edge.direct").count(),
          );
          await zoom(0);
          assert.equal(await world.locator(".edge-label:visible").count(), await world.locator(".edge").count());
          await tipped(page, "Focus").click();
          await world.locator(".edge.ghost").first().waitFor();
          assert.equal(await world.locator(".edge-label:not(.direct):visible").count(), 0);
          await page.keyboard.press("Escape");
          await world.locator(".node.focus").waitFor({ state: "detached" });
          assert.equal(await world.locator(".edge-label:visible").count(), 0);
          // The card may lie under a panel at this scale, so it is pointed at without moving the mouse there.
          await world
            .locator("a")
            .filter({ has: page.locator('.node[data-node="model/term"]') })
            .dispatchEvent("pointerenter");
          assert.ok(await page.locator("#term-preview").isHidden());
          assert.ok((await world.locator(".edge-label.hot:visible").count()) > 0);
        }));
      test("a double-click opens Details once even when the selection moves", () =>
        withPage({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" }, async ({ page, show }) => {
          await show("", ".context-heading");
          const info = page.locator(".info-panel");
          const bc = page.locator('.model-context[data-context="authoring"]');
          await bc.locator(".context-name").dblclick();
          await info.locator(".context-title").waitFor();
          await bc.locator(".group-name").first().dblclick();
          await info.locator(".group-title").waitFor();
          await tipped(page, "Hide panel").click();
          await bc.locator(".terrace.selected").waitFor();
          const first = page.locator(".node[data-node]:not(.ghost)").first();
          await first.dispatchEvent("click");
          await page.locator(".node.focus").waitFor();
          await page.locator(".node.focus").dblclick();
          await info.locator("h1").waitFor();
          await tipped(page, "Hide panel").click();
          await page.locator(".edge-label.direct").first().dblclick();
          await info.locator(".relation-details").waitFor();
        }));
      test("Focus follows one Term Relationship and background clicks clear it without clearing on pan", () =>
        withPage({ reducedMotion: "reduce" }, async (watched) => {
          const { page } = watched;
          await watched.show("", ".edge.selectable");
          await page
            .locator('.edge.selectable[data-from="model/term"][data-to="model/definition"]')
            .dispatchEvent("click");
          assert.ok(await page.locator(".info-panel").isHidden());
          await tipped(page, "Details").click();
          await page.locator(".relation-details .relation-sentence").waitFor();
          await page.locator(".single-relation .edge.chosen").waitFor();
          assert.equal(await page.locator(".node[data-node]:not(.ghost)").count(), 2);
          assert.equal(await page.locator(".edge:not(.ghost)").count(), 1);
          await page.locator(".node.ghost").first().waitFor();
          await page.locator(".edge.ghost").first().waitFor();
          assert.ok(await page.locator(".edge-label.direct").isVisible());
          await tipped(page, "Map preferences").click();
          await pick(page, "Outside Focus", "relations");
          await page.locator(".edge.ghost").first().waitFor({ state: "detached" });
          assert.ok(await page.locator(".node.ghost").count());
          await pick(page, "Outside Focus", "hide");
          await page.locator(".node.ghost").first().waitFor({ state: "detached" });
          assert.equal(await page.locator(".node").count(), 2);
          assert.equal(await page.locator(".edge").count(), 1);
          await pick(page, "Outside Focus", "ghost");
          await page.locator(".edge.ghost").first().waitFor();
          await tipped(page, "Map preferences").click();
          await page.mouse.move(310, 80);
          await page.mouse.down();
          await page.mouse.move(340, 85, { steps: 4 });
          await page.mouse.up();
          assert.ok(await page.locator(".relation-details").isVisible());
          await page.mouse.click(340, 85);
          await page.locator(".single-relation").waitFor({ state: "detached" });
          assert.ok(await page.locator(".info-panel").isVisible());
          assert.equal(await page.locator(".edge.chosen,.node.focus,.terrace.selected").count(), 0);
        }));
      test("a proposal keeps its place and feedback while the reader follows a Term", () =>
        withPage({ reducedMotion: "reduce" }, async (watched) => {
          const { page } = watched;
          await watched.show("", ".context-heading");
          await tipped(page, "Review", { exact: true }).click();
          const progress = page.locator(".review-progress strong");
          const first = await progress.innerText();
          await page.getByText("Feedback for an agent", { exact: true }).click();
          await page.locator(".review-tools textarea").fill("Please clarify the definition.");
          await page.locator(".queue-row.current .definition a").first().click();
          await page.getByText("Return to proposal").click();
          assert.equal(await progress.innerText(), first);
          assert.equal(await page.locator(".review-tools textarea").inputValue(), "Please clarify the definition.");
          await page.getByText("Next proposal").click();
          assert.notEqual(await progress.innerText(), first);
          await page.getByRole("button", { name: "Previous", exact: true }).click();
          assert.equal(await progress.innerText(), first);
          await page.getByRole("button", { name: "Skip", exact: true }).click();
          assert.notEqual(await progress.innerText(), first);
          assert.ok(first.endsWith(await page.locator(".queue-row:last-child strong").first().innerText()));
          await page.mouse.click(310, 80);
          await page.locator(".node.focus").waitFor({ state: "detached" });
          assert.ok(await page.locator(".info-panel").isVisible());
        }));
      test("Term selection frames the local Neighbourhood with its open Crossings", () =>
        withPage({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" }, async ({ page, show }) => {
          await show("#/explore?term=model/term&panel=term", ".node.focus");
          const local = page.locator('.node:is(.focus,.adjacent)[data-node^="model/"]:not(.ghost)');
          const outside = page.locator(".node.adjacent.outside-term:not(.ghost)");
          assert.ok((await local.count()) > 2);
          assert.ok((await outside.count()) > 0);
          assert.equal(await page.locator('.node.adjacent:not([data-node^="model/"], .outside-term)').count(), 0);
          for (const width of [1440, 1180]) {
            await page.setViewportSize({ width, height: 900 });
            await page.waitForFunction(() => {
              const left = document.querySelector(".explore-nav")!.getBoundingClientRect().right;
              const right = document.querySelector(".inspector")!.getBoundingClientRect().left;
              const bottom = document.querySelector(".map-tools")!.getBoundingClientRect().top;
              const cards = Array.from(document.querySelectorAll(".node:is(.focus,.adjacent):not(.ghost)"), (el) =>
                el.getBoundingClientRect(),
              );
              return (
                cards.every((r) => r.left >= left && r.right <= right && r.top >= 0 && r.bottom <= bottom) &&
                Math.abs(
                  Math.min(...cards.map((r) => r.left)) + Math.max(...cards.map((r) => r.right)) - left - right,
                ) < 3
              );
            });
          }
        }));
      test("Single-relationship Terms take no space until selected or restored in the matrix", () =>
        withPage({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" }, async ({ page, show }) => {
          await show("", ".context-heading");
          const group = page.locator('.terrace[data-group="Changes to a Term"]');
          const term = page.locator('[data-node="history/term-added"]');
          const placeholder = page.locator('[data-term="history/term-added"].folded-term');
          const eventEdges = page.locator('.edge[data-from="history/term-added"]:not(.crossing-path)');
          const height = () =>
            page.locator('.model-context[data-context="history"]').evaluate((el) => parseFloat(el.style.height));
          const compactHeight = await height();
          assert.equal(await group.count(), 0);
          assert.equal(await term.count(), 0);
          assert.equal(await placeholder.count(), 0);
          assert.equal(await eventEdges.count(), 0);
          assert.equal(await page.locator('[aria-label="Types of Model Change"]').count(), 0);
          await page.keyboard.press("/");
          await page.locator(".explore-search").fill("Term Added");
          await page.locator(".context-tree").getByRole("link", { name: "Term Added", exact: true }).click();
          await term.waitFor();
          await eventEdges.waitFor();
          assert.equal(await page.locator('.node[data-node="history/term-removed"]').count(), 0);
          await page.keyboard.press("Escape");
          await term.waitFor({ state: "detached" });
          assert.equal(await height(), compactHeight);
          await includeSingleRelations(page);
          await tipped(page, "Map preferences").click();
          await page.getByText("Term cards", { exact: true }).click();
          await page.getByLabel("Fold types").check();
          await tipped(page, "Map preferences").click();
          await placeholder.waitFor({ state: "attached" });
          assert.ok((await height()) > compactHeight);
          await page.reload();
          await placeholder.waitFor({ state: "attached" });
          await tipped(page, "Map preferences").click();
          await page.getByRole("button", { name: "Advanced visibility rules" }).click();
          assert.ok(!(await page.getByLabel("Reclaim space for single-relationship Terms").isChecked()));
          await page.getByLabel("Single-relationship Terms · ≥100%").selectOption("Hide");
          await page.getByRole("button", { name: "Apply rules" }).click();
          await pick(page, "Zoom to", "terms");
          await page.locator(".full-scale").waitFor();
          await page.locator('.node[data-node="model/quantity"]').waitFor({ state: "hidden" });
          assert.ok(await page.locator('.node[data-node="model/term"]').isVisible());
          await pick(page, "Zoom to", "groups");
          await page.locator('.node[data-node="model/quantity"]').waitFor();
        }));
      test("Term fold controls fade and hide with their card at overview scale", () =>
        withPage({ reducedMotion: "reduce" }, async ({ page, show }) => {
          await show("", ".context-heading");
          await includeSingleRelations(page);
          await tipped(page, "Map preferences").click();
          await page.getByText("Term cards", { exact: true }).click();
          await page.getByLabel("Fold types").check();
          await tipped(page, "Map preferences").click();
          await pick(page, "Zoom to", "domain");
          await page.locator(".overview-scale").waitFor();
          const control = page.getByRole("button", { name: "Types of Model Change" });
          const opacity = await control.evaluate((el) => {
            const card = el.closest(".node");
            return card ? Number(getComputedStyle(card).opacity) : 1;
          });
          assert.ok(opacity > 0 && opacity < 0.2);
          await tipped(page, "Map preferences").click();
          await page.getByRole("button", { name: "Advanced visibility rules" }).click();
          await page.getByLabel("Terms · ≤10%", { exact: true }).selectOption("Hide");
          await page.getByRole("button", { name: "Apply rules" }).click();
          await page.locator('[aria-label="Types of Model Change"]').waitFor({ state: "hidden" });
        }));
      test("Term cards fly between their row and their places in both layouts", () =>
        withPage({ viewport: { width: 1550, height: 960 }, reducedMotion: "no-preference" }, async (watched) => {
          const { page } = watched;
          await watched.show("#/explore?term=history/model-change&focus=1&panel=term", ".node.focus");
          await includeSingleRelations(page);
          const control = page.getByRole("button", { name: "Types of Model Change" });
          for (const option of ["Fold types", "Reclaim space for folded Terms"]) {
            await tipped(page, "Map preferences").click();
            if (!(await page.getByLabel(option).isVisible()))
              await page.getByText("Term cards", { exact: true }).click();
            await page.getByLabel(option).check();
            await tipped(page, "Map preferences").click();
            for (const opening of [true, false]) {
              await control.dispatchEvent("click");
              const selector = opening
                ? '.node[data-node="history/term-added"]'
                : '.node[aria-hidden="true"]:not([data-node])';
              // Sample both positions in one frame, before the animation can finish.
              const sample = await page.waitForFunction((query) => {
                const node = document.querySelector(query);
                const effect = node?.getAnimations().find((animation) => animation.id === "term-fold");
                if (!node || !effect) return undefined;
                const row = document.querySelector('[aria-label="Types of Model Change"]')!.getBoundingClientRect();
                const distance = (ratio: number) => {
                  effect.currentTime = Number(effect.effect!.getTiming().duration) * ratio;
                  const box = node.getBoundingClientRect();
                  return Math.hypot(
                    box.x + box.width / 2 - row.x - row.width / 2,
                    box.y + box.height / 2 - row.y - row.height / 2,
                  );
                };
                return [distance(0), distance(0.99)];
              }, selector);
              const distances = (await sample.jsonValue())!;
              if (!opening) distances.reverse();
              assert.ok(distances[0] < 2 && distances[1] > 20, String(distances));
              await page.waitForFunction(() => !document.getAnimations().some((a) => a.id === "term-fold"));
              assert.equal(await page.locator(".nodes .node:not([data-node])").count(), 0);
            }
          }
        }));

      test("Term cards can reclaim empty Groups and keep the fold control in place", () =>
        withPage({ viewport: { width: 1550, height: 960 }, reducedMotion: "reduce" }, async (watched) => {
          const { page } = watched;
          await watched.show("#/explore?term=history/model-change&focus=1&panel=term", ".node.focus");
          await includeSingleRelations(page);
          const group = page.locator('.terrace[data-group="Changes to a Term"]');
          const height = () =>
            page.locator('.model-context[data-context="history"]').evaluate((el) => Number.parseFloat(el.style.height));
          const control = page.getByRole("button", { name: "Types of Model Change" });
          const placeholder = page.locator('.folded-term[data-term="history/term-added"]');
          await tipped(page, "Map preferences").click();
          await page.getByText("Term cards", { exact: true }).click();
          await page.getByLabel("Fold types").check();
          await placeholder.waitFor();
          const original = await height();
          const compact = page.getByLabel("Reclaim space for folded Terms");
          await compact.check();
          await group.waitFor({ state: "detached" });
          await tipped(page, "Map preferences").click();
          assert.equal(await page.locator(".folded-term").count(), 0);
          const reclaimed = await height();
          assert.ok(reclaimed < original);
          const position = (await control.boundingBox())!;
          await control.click();
          await group.locator(".group-heading").waitFor();
          // Other folded rows still reclaim space when this one opens.
          assert.ok((await height()) > reclaimed);
          const moved = (await control.boundingBox())!;
          assert.ok(Math.abs(moved.y - position.y) < 1 && Math.abs(moved.x - position.x) < 1);
          await control.click();
          await group.waitFor({ state: "detached" });
          await tipped(page, "Map preferences").click();
          await compact.uncheck();
          await placeholder.waitFor();
          assert.equal(await height(), original);
        }));

      test("Term cards fold types in place and reveal a selected child", () =>
        withPage({ viewport: { width: 1550, height: 960 }, reducedMotion: "reduce" }, async (watched) => {
          const { page } = watched;
          await watched.show("#/explore?term=history/model-change&focus=1&panel=term", ".node.focus");
          await includeSingleRelations(page);
          const child = page.locator('.node[data-node="history/term-added"]');
          await tipped(page, "Map preferences").click();
          await page.getByText("Term cards", { exact: true }).click();
          await page.getByLabel("Fold types").uncheck();
          await child.waitFor();
          await page.getByLabel("Fold types").check();
          const control = page.getByRole("button", { name: "Types of Model Change" });
          await control.waitFor();
          await tipped(page, "Map preferences").click();
          assert.equal(await child.count(), 0);
          const parent = page.locator(".node.focus");
          const position = await parent.getAttribute("transform");
          const placeholder = page.locator('.folded-term[data-term="history/term-added"]');
          const original = await placeholder.getAttribute("transform");
          assert.ok(original);
          assert.equal(
            await page.locator('.edge:is([data-from="history/term-added"],[data-to="history/term-added"])').count(),
            0,
          );
          // At this scale distant Terms are ghosted and cannot intercept the pointer.
          const termScale = page.locator(".model-world.term-scale");
          for (let step = 0; step < 20 && (await termScale.count()); step++) await page.keyboard.press("-");
          assert.equal(await termScale.count(), 0);
          await placeholder.hover();
          await page.locator(".node.focus.fold-parent").waitFor();
          assert.ok(await page.locator("#term-preview").isHidden());
          await page.mouse.move(1, 1);
          await page.locator(".fold-parent").waitFor({ state: "detached" });
          await placeholder.focus();
          assert.ok(await parent.evaluate((el) => el.classList.contains("fold-parent")));
          await control.press("Enter");
          await child.waitFor();
          assert.equal(await child.evaluate((el) => el.getAnimations().some((a) => a.id === "term-fold")), false);
          assert.equal(await parent.getAttribute("transform"), position);
          assert.equal(await child.getAttribute("transform"), original);
          assert.equal(await placeholder.count(), 0);
          await control.click();
          await child.waitFor({ state: "detached" });
          await placeholder.press("Enter");
          await page.locator('.node.focus[data-node="history/term-added"]').waitFor();
          await watched.show(
            "#/explore?term=history/term-added&focus=1&panel=term",
            '.node.focus[data-node="history/term-added"]',
          );
          assert.equal(await control.getAttribute("aria-expanded"), "true");
        }));
    }

    if (dir === EXAMPLE) {
      test("Only identifiers with no other Term Relationship are reclaimed", () =>
        withPage({ reducedMotion: "reduce" }, async ({ page, show }) => {
          await show("", ".context-heading");
          const shared = page.locator('.node[data-node="booking/tracking-id"].inline-value');
          await shared.waitFor();
          const single = page.locator('.node[data-node="voyages/voyage-number"]');
          assert.equal(await single.count(), 0);
          await show(
            "#/explore?term=voyages/voyage-number&panel=term",
            '.node.focus[data-node="voyages/voyage-number"]',
          );
          assert.ok(await single.isVisible());
          await page.locator(".edge.direct").first().waitFor();
          await page.keyboard.press("Escape");
          await single.waitFor({ state: "detached" });
          await shared.waitFor();
        }));
      test("Term cards keep the identifier selectable, with its own path and independent state and Value options", () =>
        withPage({ viewport: { width: 1550, height: 960 }, reducedMotion: "reduce" }, async (watched) => {
          const { page } = watched;
          await watched.show("#/explore?term=booking/cargo&focus=1&panel=term", ".node.focus");
          await includeSingleRelations(page);
          assert.equal(await page.locator(".term-settings input:checked").count(), 4);
          assert.ok(!(await page.getByLabel("Fold types").isChecked()));
          assert.ok(!(await page.getByLabel("Fold states").isChecked()));
          assert.ok(!(await page.getByLabel("Reclaim space for folded Terms").isChecked()));
          await tipped(page, "Map preferences").click();
          await page.getByText("Term cards", { exact: true }).click();
          await page.getByLabel("Preview single Values", { exact: false }).uncheck();
          await page.getByLabel("Show Term Kinds").check();
          await page.locator('.node.focus[data-kind="entity"]').waitFor();
          await page.getByLabel("Show identifiers on Entities").check();
          const id = page.locator('.node[data-node="booking/tracking-id"].inline-value');
          await id.waitFor();
          await page.getByLabel("Fold states").check();
          // A state folds under the Term it is a state of only inside one context:
          // the states of Cargo that Routing and Tracking define stay Terms there.
          const states = page.getByRole("button", { name: "States of Booking" });
          await states.waitFor();
          assert.equal(await page.getByRole("button", { name: "States of Cargo" }).count(), 0);
          await page.getByLabel("Show component Values").check();
          const specification = page.locator('.node[data-node="booking/route-specification"].inline-value');
          await specification.waitFor({ state: "detached" });
          await page.getByLabel("Preview single Values", { exact: false }).check();
          await specification.waitFor();
          await tipped(page, "Map preferences").click();
          await states.click();
          await page.locator('.node[data-node="booking/cancelled"]').waitFor();
          await states.click();
          await page.locator('.node[data-node="booking/cancelled"]').waitFor({ state: "detached" });
          await pick(page, "Zoom to", "terms");
          const path = page.locator(
            '.edge.direct[data-from="outside:booking:tracking/tracking-query"][data-to="booking/tracking-id"] .arrow',
          );
          await path.waitFor();
          const tip = await path.evaluate((node) => {
            if (!(node instanceof SVGPolygonElement)) throw new Error("Missing arrowhead");
            const arrow = node;
            const point = arrow.points.getItem(0).matrixTransform(arrow.getScreenCTM()!);
            return { x: point.x, y: point.y };
          });
          const box = (await id.boundingBox())!;
          assert.ok(
            tip.x >= box.x - 1 &&
              tip.x <= box.x + box.width + 1 &&
              tip.y >= box.y - 1 &&
              tip.y <= box.y + box.height + 1,
          );
          await id.click();
          await page.locator('.node.focus[data-node="booking/tracking-id"]').waitFor();
          assert.equal(await page.locator(".info-body h1").textContent(), "Tracking ID");
          await tipped(page, "Map preferences").click();
          await page.getByLabel("Show identifiers on Entities").uncheck();
          await id.waitFor({ state: "detached" });
          await page.locator('.edge[data-from="booking/cargo"][data-to="booking/tracking-id"]').waitFor();
        }));
    }
    if (dir === ROOT) {
      test("Focus gives Term Relationships separate paths and clear labels for a Term, Group and Bounded Context", () =>
        withPage({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" }, async (watched) => {
          const { page } = watched;
          for (const selection of [
            "term=history/model-change",
            "context=authoring&group=Translation",
            "context=model",
          ]) {
            await watched.show("#/explore?focus=1&panel=term&" + selection, ".explore-map.focused .edge.selectable");
            await pick(page, "Zoom to", "terms");
            await page.locator(".term-scale").waitFor();
            const map = page.locator(".explore-map");
            const edges = map.locator(".edge:not(.ghost)");
            assert.ok(await edges.count());
            assert.equal(await map.locator(".edge-label").count(), await edges.count(), selection);
            assert.equal(await map.locator(".edge.ghost.selectable").count(), 0);
            const conflicts = await map.evaluate((root) => {
              const boxes = (selector: string) =>
                Array.from(root.querySelectorAll(selector), (node) => node.getBoundingClientRect());
              const labels = boxes(".edge-label");
              const obstacles = boxes(".node[data-node] rect, .map-heading button");
              return labels.filter((a, index) =>
                [...obstacles, ...labels.slice(index + 1)].some(
                  (b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top,
                ),
              ).length;
            });
            assert.equal(conflicts, 0, selection);
            // A common last stretch would stack the arrowheads at the same point.
            const tips = await edges
              .locator(".arrow")
              .evaluateAll((heads) => heads.map((head) => head.getAttribute("points")?.split(" ")[0]));
            assert.equal(new Set(tips).size, tips.length, selection);
            await pick(page, "Zoom to", "groups");
            await map.locator(".group-heading").first().waitFor();
            assert.ok(await edges.count());
            assert.equal(await map.locator(".edge-label").count(), await edges.count(), selection);
            assert.equal(await map.locator(".edge:not(.direct,.area-route,.ghost)").count(), 0);
          }
        }));
    }

    if (dir === EXAMPLE) {
      test("History arriving on Verbs leaves the open Bounded Context picker usable", () =>
        withPage({}, async (watched) => {
          const { page } = watched;
          let release!: () => void;
          const ready = new Promise<void>((resolve) => {
            release = resolve;
          });
          await page.route("**/api/history", async (route) => {
            await ready;
            await route.continue();
          });
          const picker = page.locator('.verbs [data-picker="Bounded Context"]');
          try {
            await watched.show("#/verbs", ".view.verbs");
            await page.locator(".sentence-history summary").first().click();
            await picker.locator(".picker-button").click();
          } finally {
            release();
          }
          await page.locator(".sentence-history .origin").first().waitFor();
          await picker.locator('[data-value="booking"]').click();
          assert.equal(await picker.getAttribute("data-value"), "booking");
        }));

      test("Verbs filter the originating Sentences, preserve the link and show History on demand", () =>
        withPage({ viewport: { width: 375, height: 812 } }, async (watched) => {
          const { page } = watched;
          await watched.show("#/verbs", ".view.verbs");
          const rows = page.locator(".verb");
          const produces = page.locator("#at-verb-produces");
          const search = page.getByRole("searchbox", { name: "Search Verbs" });
          assert.equal(await rows.count(), 45);
          assert.equal(await page.locator(".verb[open]").count(), 1);
          assert.match(await rows.first().locator("summary").first().innerText(), /23 uses/);
          await search.fill("checks");
          await page.locator("#at-verb-checks[open] .sentence").waitFor();
          await search.clear();
          assert.equal(await page.locator(".verb[open]").count(), 1);
          await produces.locator("summary").first().press("Enter");
          await produces.locator(".sentence").first().waitFor();
          assert.equal(await page.locator(".verb[open]").count(), 2);
          assert.equal(await produces.locator(".sentence").count(), 6);
          assert.equal(await produces.locator(".sentence-history[open]").count(), 0);
          assert.ok(await produces.locator(".sentence-from").first().isVisible());
          await produces.locator(".sentence-history summary").first().click();
          await produces.locator(".sentence-history .source-button").first().waitFor();
          await pick(page, "Sort by", "name");
          const names = await rows.locator(":scope > summary > span:first-child").allTextContents();
          assert.deepEqual(
            names,
            names.toSorted((a, b) => a.localeCompare(b)),
          );
          await search.fill("PRODUC");
          await pick(page, "Bounded Context", "booking");
          assert.equal(await rows.count(), 1);
          assert.match(await produces.locator("summary").first().innerText(), /2 uses/);
          assert.deepEqual(await produces.locator(".sentence-from").allTextContents(), [
            "from Booking",
            "from Booking",
          ]);
          assert.equal(await scrollsSideways(page), false);
          await produces.locator(".sentence a").first().click();
          await page.locator(".view.term").waitFor();
          await page.goBack();
          await produces.locator(".sentence").first().waitFor();
          assert.equal(await search.inputValue(), "PRODUC");
          assert.equal(await produces.locator(".sentence").count(), 2);
          await search.fill("no matching verb");
          assert.equal(await rows.count(), 0);
          assert.match(await page.locator(".verbs .lede").innerText(), /No matching Verbs/);
          await watched.show("#/verbs?at=at-verb-produces", "#at-verb-produces[open]");
          await page.waitForFunction(() => document.querySelectorAll("#at-verb-produces .sentence").length === 6);
        }));

      test("Review remembers independent proposals and follows category and proposal links", () =>
        withPage({ viewport: { width: 375, height: 812 } }, async (watched) => {
          const { page } = watched;
          await watched.show("#/review", ".review .proposal[open]");
          const tabs = page.getByRole("tab");
          const proposals = page.locator(".review .proposal");
          const open = page.locator(".review .proposal[open]");
          assert.equal(await tabs.count(), 5);
          assert.match(await tabs.first().innerText(), /Proposed terms\s*6/);
          assert.equal(await open.count(), 1);
          assert.ok(await proposals.first().locator(".proposal-body").isVisible());
          await proposals.nth(1).locator("summary").press("Enter");
          await proposals.nth(1).locator(".proposal-note").waitFor();
          assert.equal(await open.count(), 2);
          await proposals.first().locator("summary").press("Space");
          await tabs.first().press("ArrowRight");
          await page.locator("#at-deprecated-terms-tab:focus").waitFor();
          assert.equal(await page.getByRole("tabpanel").count(), 1);
          assert.equal(await proposals.count(), 0);
          await page.reload();
          await page.locator("#at-deprecated-terms-panel").waitFor();
          await tabs.nth(1).press("Home");
          await proposals.first().locator(".proposal-body").waitFor();
          await proposals.nth(1).locator("summary").click();
          await proposals.first().locator("summary").click();
          await tabs.last().click();
          await page.locator("#at-shared-names-panel").waitFor();
          await tabs.first().click();
          await proposals.nth(1).locator(".proposal-body").waitFor();
          assert.equal(await open.count(), 1);
          assert.equal(await scrollsSideways(page), false);
          await watched.show("#/review?at=at-tracking-misdirection-alert", "#at-tracking-misdirection-alert[open]");
          const linked = page.locator("#at-tracking-misdirection-alert");
          const note = await linked.locator(".proposal-note").innerText();
          await linked.locator(".source-button").click();
          await linked.locator(".source-line.hit").waitFor();
          await linked.getByRole("link", { name: "Open term Misdirection Alert" }).click();
          assert.equal(await page.locator(".view.term .proposal-note").innerText(), note);
        }));

      test("a Term separates the proposal and keeps Sentences visible when History and Diagram are closed", () =>
        withPage({ viewport: { width: 375, height: 812 } }, async (watched) => {
          const { page } = watched;
          await watched.show(termHash("tracking/misdirection-alert"), ".term .proposal-note");
          const term = page.locator(".view.term");
          assert.doesNotMatch(await term.locator(".definition.lede").innerText(), /Proposed:|not yet agreed/);
          assert.match(await term.locator(".proposal-note").innerText(), /not yet agreed/);
          assert.equal(await term.locator(".proposal-note a", { hasText: "Reroute" }).count(), 1);
          const area = term.locator(".neighbourhood");
          assert.match(await area.locator(".sentence").innerText(), /Misdirected produces a Misdirection Alert/);
          assert.equal(await area.locator("figure, .origin, details[open]").count(), 0);
          await area.locator(".sentence-history summary").press("Enter");
          await area.locator(".origin .commit").first().waitFor();
          assert.match(await area.locator(".source-button").innerText(), /tracking\/GLOSSARY.md:63/);
          await area.locator(".diagram-fold summary").press("Space");
          await area.locator(".diagram svg").first().waitFor();
          assert.equal(await scrollsSideways(page), false);
          await watched.show(termHash("tracking/delivery"), ".term .neighbourhood");
          assert.equal(await term.locator(".proposal-note, .neighbourhood details[open]").count(), 0);
          assert.equal(await area.locator(".sentence-history").count(), 8);
          await area.locator(".sentence-history summary").first().press("Enter");
          await area.locator(".origin .commit").first().waitFor();
          assert.equal(await area.locator("details[open]").count(), 1);
        }));

      test("Glossary diagrams and Sentence History open independently from the keyboard", () =>
        withPage({ viewport: { width: 375, height: 812 } }, async (watched) => {
          const { page } = watched;
          await watched.show(contextHash("tracking"), "#language-panel .entries .entry-changes");
          const diagrams = page.locator(".group .diagram-fold");
          assert.ok((await diagrams.count()) > 1);
          assert.equal(await diagrams.locator("figure").count(), 0);
          const first = diagrams.first();
          await first.locator("summary").press("Enter");
          await first.locator("svg").first().waitFor();
          assert.equal(await page.locator(".group .diagram-fold[open]").count(), 1);
          assert.equal(await scrollsSideways(page), false);
          await first.locator("summary").press("Space");
          assert.ok(await first.locator("figure").isHidden());
          await page.getByRole("link", { name: "Sentences", exact: true }).click();
          const history = page.locator(".sentence-history").first();
          await history.locator("summary").waitFor();
          assert.equal(await page.locator(".sentence-history[open], .with-history .origin").count(), 0);
          await history.locator("summary").press("Space");
          await history.locator(".origin .commit").first().waitFor();
          assert.equal(await page.locator(".sentence-history[open]").count(), 1);
          await history.locator(".source-button").press("Enter");
          await history.locator(".source-line.hit").waitFor();
          assert.equal(await scrollsSideways(page), false);
          await history.locator("summary").press("Enter");
          assert.ok(await history.locator(".source-line.hit").isHidden());
        }));

      test("context tabs remember Sentences and Group links return to Language", () =>
        withPage({ viewport: { width: 375, height: 812 } }, async (watched) => {
          const { page } = watched;
          // The History redraws the page when it arrives, so what is measured has to come after it.
          await watched.show(contextHash("tracking"), "#language-panel .entries .entry-changes");
          const language = page.getByRole("tab", { name: "Language" });
          const neighbours = page.getByRole("tab", { name: "Neighbours" });
          assert.equal(await language.getAttribute("aria-selected"), "true");
          for (const tab of [language, neighbours]) {
            assert.ok(await tab.evaluate((el) => el.clientHeight < 2 * parseFloat(getComputedStyle(el).lineHeight)));
          }
          await page.getByRole("link", { name: "Sentences", exact: true }).press("Enter");
          const sentences = page.locator("#language-panel .group > .reading-list").first();
          await sentences.waitFor();
          await language.press("ArrowRight");
          await page.locator("#neighbours-panel .neighbours").waitFor();
          await page.locator("#neighbours-tab:focus").waitFor();
          assert.equal(await page.locator("#language-panel .group").count(), 0);
          await page.reload();
          await page.locator("#neighbours-panel .neighbours").waitFor();
          await neighbours.press("Home");
          await sentences.waitFor();
          await page.locator("#language-tab:focus").waitFor();
          await neighbours.click();
          await page.locator("#neighbours-panel .neighbours").waitFor();
          await page.getByRole("button", { name: "Show navigation" }).click();
          await page.locator(".side-group", { hasText: "Transport Status" }).click();
          await sentences.waitFor();
          assert.equal(await page.evaluate(() => document.activeElement?.id), "at-transport-status");
        }));

      test("Search expands exact names and keeps definition-only results in reach", () =>
        withPage({ viewport: { width: 375, height: 812 } }, async (watched) => {
          const { page } = watched;
          await watched.show("#/search?q=Cargo", ".definition-matches");
          const exact = page.locator(".result").first();
          const other = page.locator(".result").nth(1);
          const definitions = page.locator(".definition-matches");
          assert.equal(await exact.locator(".preview-toggle").getAttribute("aria-expanded"), "true");
          assert.ok(await exact.locator(".definition .term-link").first().isVisible());
          assert.equal(await other.locator(".preview-toggle").getAttribute("aria-expanded"), "false");
          const preview = await other.locator(".definition").innerText();
          await other.locator(".preview-toggle").press("Enter");
          assert.ok((await other.locator(".definition").innerText()).length > preview.length);
          assert.ok(await exact.locator(".avoid").isVisible());
          await other.locator(".preview-toggle").press("Space");
          assert.equal(await other.locator(".definition").innerText(), preview);
          assert.equal(await definitions.locator(".result").count(), 0);
          await definitions.locator("summary").press("Enter");
          await definitions.locator(".by-definition").first().waitFor();
          assert.ok(await definitions.locator("mark").first().isVisible());
          assert.equal(await scrollsSideways(page), false);
          await page.locator("#search").focus();
          await watched.show("#/search?q=assigned%20to%20it", ".definition-matches[open] .result");
          assert.equal(await page.locator("#search").inputValue(), "assigned to it");
          assert.match(
            await page.locator(".result").first().locator(".definition mark").first().innerText(),
            /assigned to it/i,
          );
          await watched.show("#/search?q=Shipment", ".say-instead");
          assert.match(await page.locator(".say-instead").first().innerText(), /Say Cargo instead/);
        }));

      test("Source wraps on a phone and the same Term opens filtered History from the map", () =>
        withPage({ viewport: { width: 375, height: 812 }, reducedMotion: "reduce" }, async (watched) => {
          const { page } = watched;
          await watched.show("#/term/tracking/misdirection-alert?at=source", "#source .source-line.hit");
          const line = page.locator("#source .source-line.hit");
          assert.equal(await line.locator(".source-n").innerText(), "65");
          assert.ok(
            await line
              .locator(".source-text")
              .evaluate((el) => el.clientHeight > parseFloat(getComputedStyle(el).lineHeight)),
          );
          assert.ok(await page.locator("#source .source-lines").evaluate((el) => el.scrollWidth <= el.clientWidth));
          assert.equal(await scrollsSideways(page), false);
          await watched.show("#/explore?term=tracking/misdirection-alert&panel=term", ".info-body #timeline");
          await page.locator(".info-body #timeline > summary").click();
          await page.getByRole("link", { name: "View History for Misdirection Alert" }).click();
          await page.locator(".info-body .history .revision").first().waitFor();
          assert.equal(
            await page.locator('.info-body [data-picker="Term"]').getAttribute("data-value"),
            "tracking/misdirection-alert",
          );
          assert.equal(await scrollsSideways(page), false);
        }));

      test("the phone header folds on the way down without moving the page or hiding its controls", () =>
        withPage({ viewport: { width: 375, height: 640 } }, async (watched) => {
          const { page } = watched;
          await watched.show("#/term/tracking/misdirection-alert", ".view.term");
          const brand = page.locator("#brand");
          const menu = page.getByRole("button", { name: "Show navigation" });
          const top = () => page.locator("#main").evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
          await brand.waitFor();
          const start = await top();
          await page.evaluate(() => window.scrollTo(0, 160));
          await brand.waitFor({ state: "hidden" });
          assert.equal(await top(), start);
          for (const control of [menu, page.locator("#search"), page.locator(".top .view-switch")]) {
            const box = (await control.boundingBox())!;
            assert.ok(box.y >= 0 && box.y + box.height <= 70 && box.x >= 0 && box.x + box.width <= 375);
          }
          assert.equal(await scrollsSideways(page), false);
          await page.evaluate(() => window.scrollTo(0, 120));
          await brand.waitFor();
          assert.equal(await top(), start);
          await page.evaluate(() => window.scrollTo(0, 160));
          await brand.waitFor({ state: "hidden" });
          await menu.click();
          await page.locator("#side").waitFor();
          await brand.waitFor();
          await page.keyboard.press("Escape");
          assert.ok(await menu.evaluate((el) => el === document.activeElement));
        }));

      test("Page View keeps navigation and search available on a phone", () =>
        withPage({ viewport: { width: 375, height: 812 } }, async (watched) => {
          const { page } = watched;
          await watched.show("#/overview", ".view.overview");
          const menu = page.getByRole("button", { name: "Show navigation" });
          await menu.press("Enter");
          await page.locator(".side-item", { hasText: "Tracking" }).press("Enter");
          await page.locator(".view.context").waitFor();
          assert.ok(await page.locator("#side").isHidden());
          await page.locator(".proposed-links a", { hasText: "Misdirection Alert" }).press("Enter");
          await page.locator(".view.term").waitFor();
          assert.match(
            await page.locator(".neighbourhood .sentence").innerText(),
            /Misdirected produces a Misdirection Alert/,
          );
          assert.ok((await page.locator(".neighbourhood").boundingBox())!.y < 600);
          await page.keyboard.press("/");
          await page.keyboard.type("Cargo");
          await page.locator(".definition-matches summary").waitFor();
          assert.equal(await page.locator(".definition-matches[open]").count(), 0);
          await page.keyboard.press("Enter");
          await page.locator(".view.term h1", { hasText: "Cargo" }).waitFor();
          assert.equal(new URL(page.url()).hash, "#/term/booking/cargo");
        }));

      for (const scheme of ["light", "dark"] as const) {
        test("Page View passes automated accessibility checks in " + scheme, () =>
          withPage(
            { colorScheme: scheme, viewport: { width: scheme === "light" ? 1280 : 375, height: 840 } },
            async (watched) => {
              await eachKindOfPage(site, watched, async (hash) => {
                if (hash === "#/") return;
                const { page } = watched;
                if (!(await page.evaluate(() => "axe" in window))) await page.addScriptTag({ content: axe.source });
                const problems = await page.evaluate(async () => {
                  const checker = window.axe;
                  const result = await checker.run({
                    runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "best-practice"] },
                  });
                  return result.violations.map((v) => [v.id, v.nodes.slice(0, 3).map((n) => n.target)]);
                });
                assert.deepEqual(problems, [], hash + " " + JSON.stringify(problems));
                assert.equal(await scrollsSideways(page), false, hash);
              });
            },
          ),
        );
      }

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

          await page.keyboard.press("/");
          await page.locator(".explore-search").fill("Misdirection Alert");
          await page.locator(".context-tree").getByRole("link", { name: "Misdirection Alert", exact: true }).click();
          await page.locator(".node.focus").waitFor();
          assert.equal(await toPage.getAttribute("href"), "#/term/tracking/misdirection-alert");
          await tipped(page, "Details").click();
          await page.locator(".info-body .definition a", { hasText: "Misdirected" }).first().click();
          await page.locator('.node.focus[data-node="tracking/misdirected"]').waitFor();
          await toPage.click();
          await page.locator("#main > .term").waitFor();
          assert.equal(new URL(page.url()).hash, "#/term/tracking/misdirected");
          await toMap.click();
          await page.locator('.node.focus[data-node="tracking/misdirected"]').waitFor();
          assert.equal(await page.locator(".explore .selection-heading h1").textContent(), "Misdirected");

          await page.locator(".explore-nav .group-name", { hasText: "Transport Status" }).click();
          await page.getByRole("link", { name: "Open Transport Status in Page View" }).click();
          const heading = page.locator(".view.context #at-transport-status");
          await heading.waitFor();
          const box = await heading.boundingBox();
          assert.ok(box && box.y >= 52 && box.y < 150);
          await toMap.click();
          await page.locator(".explore .selection-heading .group-title").waitFor();
          assert.equal(await page.locator(".explore .selection-heading h1").textContent(), "Transport Status");

          await page.locator(".info-body .locate-selected:visible").first().click();
          await page.getByRole("link", { name: "Open Tracking in Page View" }).click();
          await page.locator("#main > .context").waitFor();
          assert.equal(new URL(page.url()).hash, "#/context/tracking");
          await toMap.click();
          await page.locator(".explore .selection-heading .context-title").waitFor();
          assert.equal(await page.locator(".explore .selection-heading h1").textContent(), "Tracking");

          await page.keyboard.press("Escape");
          await toPage.click();
          await page.locator(".view.overview").waitFor();
          await toMap.click();
          await page.locator(".context-heading").first().waitFor();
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
            const pageLink = page.getByRole("link", { name: "Open Misdirection Alert in Page View" });
            assert.equal((await pageLink.innerText()).trim(), "Page");
            await pageLink.tap();
            await page.locator("#main > .term").waitFor();
            assert.equal(await scrollsSideways(page), false);
            await page.getByRole("link", { name: "Geographic Map View", exact: true }).tap();
            await page.locator('.node.focus[data-node="tracking/misdirection-alert"]').waitFor();
            await tipped(page, "Browse model").tap();
            await page.getByRole("link", { name: "Page View", exact: true }).tap();
            await page.locator("#main > .term").waitFor();
            assert.equal(new URL(page.url()).hash, "#/term/tracking/misdirection-alert");
          },
        ));

      test("the FPS counter can be enabled on desktop and disabled on a phone after reloading", () =>
        withPage({ viewport: { width: 1440, height: 900 } }, async (watched) => {
          const { page } = watched;
          await watched.show("#/", ".map-heading");
          const meter = page.locator("#map-fps");
          const setting = page.getByRole("checkbox", { name: "Show FPS counter" });
          assert.ok(await meter.isHidden());
          await tipped(page, "Map preferences", { exact: true }).click();
          assert.ok(await page.getByLabel("Map graphics").isHidden());
          assert.ok(await page.getByLabel("Show FPS counter").isHidden());
          assert.equal(await page.getByLabel("Fold animation").count(), 0);
          await page.getByText("Graphics settings", { exact: true }).click();
          assert.ok(!(await setting.isChecked()));
          await setting.check();
          await meter.getByText(/^\d+$/).waitFor();
          assert.match(await meter.innerText(), /120 FPS/);

          await page.setViewportSize({ width: 375, height: 812 });
          await page.reload();
          await meter.getByText(/^\d+$/).waitFor();
          await tipped(page, "Map options", { exact: true }).click();
          assert.ok(await page.getByLabel("Map graphics").isHidden());
          await page.getByText("Graphics settings", { exact: true }).click();
          assert.ok(await setting.isChecked());
          await setting.uncheck();
          await tipped(page, "Close map options").click();
          assert.ok(await meter.isHidden());
          await page.reload();
          await page.locator(".map-heading").first().waitFor();
          assert.ok(await meter.isHidden());
        }));

      const reviewHash = "#/explore?term=tracking/misdirection-alert&nav=terms";
      test("Page View shares the compact tree, navigation depth and selected Term with the map", () =>
        withPage({ viewport: { width: 1366, height: 768 }, reducedMotion: "reduce" }, async (watched) => {
          const { page } = watched;
          await watched.show("#/overview", ".view.overview");
          const panel = page.locator(".top");
          const toMap = panel.locator(".atlas-brand .view-switch a");
          assert.ok(await toMap.isVisible());
          assert.ok(await toMap.locator("span").isHidden());
          const side = panel.locator("#side");
          await side.getByRole("button", { name: "Show groups in Tracking" }).click();
          await side.getByRole("link", { name: "Transport Status" }).waitFor();
          assert.equal(new URL(page.url()).hash, "#/overview");
          await panel.getByRole("button", { name: "Expand all groups" }).click();
          await panel.getByRole("button", { name: "Collapse all groups" }).click();
          assert.equal(await side.locator(".group-name").count(), 0);
          await pick(page, "Navigation depth", "terms");
          await panel.getByRole("button", { name: "Expand all terms" }).click();
          await side.getByRole("link", { name: "Misdirection Alert", exact: true }).click();
          await page.locator("#main > .view.term").waitFor();
          const current = '.nav-term[aria-current="true"]';
          assert.equal(await side.locator(current).innerText(), "Misdirection Alert");
          await toMap.click();
          const map = page.locator(".explore-nav");
          await map.locator(current).waitFor();
          assert.equal(await map.locator(current).innerText(), "Misdirection Alert");
          await pick(page, "Navigation depth", "contexts");
          await map.getByRole("link", { name: "Page View", exact: true }).click();
          await page.locator("#main > .view.term").waitFor();
          await panel.getByRole("button", { name: "Navigation depth: Contexts", exact: true }).waitFor();
          assert.equal(await side.locator(".tree-toggle:visible").count(), 0);
          const width = () => page.locator("#main").evaluate((el) => el.clientWidth);
          const expandedWidth = await width();
          await panel.getByRole("button", { name: "Collapse navigation" }).click();
          assert.ok(await side.isHidden());
          assert.ok((await width()) > expandedWidth);
          await page.keyboard.press("/");
          await panel.locator("#search:focus").waitFor();
          assert.ok(await side.isVisible());
        }));

      test("navigation filters the expanded tree without changing its chosen depth", () =>
        withPage({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" }, async (watched) => {
          const { page } = watched;
          await watched.show("#/", ".map-heading");
          const nav = page.locator(".explore-nav");
          const tree = nav.locator(".context-tree");
          assert.equal(await nav.getByRole("button", { name: "Quick switcher", exact: true }).count(), 0);
          assert.equal(await nav.getByRole("heading", { name: "Bounded contexts", exact: true }).count(), 0);
          assert.equal(await nav.getByRole("button", { name: "Fit entire model", exact: true }).count(), 0);
          const pageLink = nav.locator(".atlas-brand .view-switch a");
          assert.ok(await pageLink.isVisible());
          assert.ok(await pageLink.locator("span").isHidden());
          await page.setViewportSize({ width: 1366, height: 768 });
          const labels = nav.locator(".atlas-title span:first-child, .tree-name .tree-label");
          assert.deepEqual(
            await labels.evaluateAll((els) =>
              els.filter((el) => el.scrollWidth > el.clientWidth).map((el) => el.textContent),
            ),
            [],
          );
          const tools = nav.getByRole("group", { name: "Tree controls" });
          assert.ok(await tools.locator(".explore-search").isVisible());
          assert.ok(await tools.getByRole("button", { name: "Expand all groups", exact: true }).isVisible());
          assert.ok(await nav.getByRole("heading", { name: "Cargo Shipping", exact: true }).isVisible());
          assert.equal(await nav.locator(".history-step").count(), 0);

          await pick(page, "Navigation depth", "terms");
          await tools.getByRole("button", { name: "Expand all terms", exact: true }).click();
          const expanded = await tree.locator('.tree-toggle[aria-expanded="true"]').count();
          assert.ok(expanded > 1);
          const field = nav.getByRole("textbox", { name: "Filter navigation" });
          assert.ok(await field.isVisible());
          await field.fill("Misdirection Alert");
          assert.equal(await tree.locator(".tree-branch").count(), 1);
          const tracking = tree.getByRole("button", { name: "Tracking", exact: true });
          const expectations = tree.getByRole("button", { name: "Expectations", exact: true });
          const alert = tree.getByRole("link", { name: "Misdirection Alert", exact: true });
          for (const row of [tracking, expectations, alert]) {
            assert.ok(await row.isVisible());
            assert.equal(await row.getAttribute("data-tip"), null);
            assert.equal(await row.getAttribute("title"), null);
          }
          await alert.click();
          assert.equal(await page.locator(".info-heading .history-step").count(), 2);
          assert.equal(await field.inputValue(), "Misdirection Alert");
          assert.equal(await tree.locator(".tree-branch").count(), 1);
          await field.fill("Nothing in this model");
          assert.ok(await tree.getByRole("status").getByText("No matches").isVisible());
          await field.press("Escape");
          assert.equal(await field.inputValue(), "");
          assert.equal(await tree.locator('.tree-toggle[aria-expanded="true"]').count(), expanded);
          assert.ok(await nav.getByRole("button", { name: "Navigation depth: Terms", exact: true }).isVisible());
          assert.equal(await page.locator(".info-body h1").textContent(), "Misdirection Alert");
          await nav.getByRole("button", { name: "Collapse term list", exact: true }).click();
          assert.equal(await tree.locator('.tree-toggle[aria-expanded="true"]').count(), 0);
          await pick(page, "Navigation depth", "contexts");
          assert.equal(await tree.locator(".nav-term").count(), 0);
        }));

      test("WebGL stays registered with HTML plots and terms through a flight, interruption, zoom and pan", (context) =>
        withPage({ viewport: { width: 1280, height: 760 }, deviceScaleFactor: 1.25 }, async (watched) => {
          const { page } = watched;
          await page.addInitScript(() => localStorage.setItem("clarity:map-graphics", "webgl"));
          await watched.show(reviewHash + "&focus=0", ".node.focus");
          if (!(await page.evaluate(() => !!document.createElement("canvas").getContext("webgl2"))))
            return context.skip("WebGL 2 unavailable on this browser");
          await tipped(page, "Map preferences", { exact: true }).click();
          const choice = page.getByLabel("Map graphics");
          await page.getByText("Graphics settings", { exact: true }).click();
          assert.equal(await choice.inputValue(), "webgl");
          await page.locator(".model-world.webgl .map-surface").waitFor();
          await tipped(page, "Map preferences", { exact: true }).click();
          const maxError = await page.locator(".model-world").evaluate(async (world) => {
            const canvas = world.querySelector("canvas")!;
            const gl = canvas.getContext("webgl2")!;
            const panel = world.closest(".explore-map")!;
            const plot = world.querySelector<HTMLElement>('.model-context[data-context="tracking"]')!;
            const node = world.querySelector<SVGGElement>(".node.focus")!;
            const errors: number[] = [];
            function sample() {
              const program = gl.getParameter(gl.CURRENT_PROGRAM);
              const [x, y, w, h] = gl.getUniform(program, gl.getUniformLocation(program, "bounds")!);
              const box = canvas.getBoundingClientRect();
              const screen = panel.getBoundingClientRect();
              errors.push(
                box.left - screen.left,
                box.top - screen.top,
                screen.right - box.right,
                screen.bottom - box.bottom,
              );
              function compare(px: number, py: number, left: number, top: number) {
                errors.push(
                  Math.abs(box.left + ((px - x) * box.width) / w - left),
                  Math.abs(box.top + ((py - y) * box.height) / h - top),
                );
              }
              const p = plot.getBoundingClientRect();
              compare(Number(plot.dataset.cx), Number(plot.dataset.cy), p.left + p.width / 2, p.top + p.height / 2);
              const pos = node.transform.baseVal.getItem(0).matrix;
              const r = node.querySelector("rect")!.getBoundingClientRect();
              compare(pos.e, pos.f, r.left, r.top);
              if (gl.getError() !== gl.NO_ERROR) throw Error("WebGL drawing failed");
            }
            sample();
            panel.dispatchEvent(new KeyboardEvent("keydown", { key: "0", bubbles: true }));
            const [flight] = world.getAnimations();
            for (const t of [0, 0.2, 0.65, 0.98, 0.4]) {
              flight.currentTime = t * Number(flight.effect!.getTiming().duration);
              sample();
            }
            for (const [deltaX, deltaY] of [
              [0, -150],
              [460, 0],
              [-600, 0],
            ]) {
              panel.dispatchEvent(new WheelEvent("wheel", { deltaX, deltaY, clientX: 620, clientY: 420 }));
              do {
                await new Promise(requestAnimationFrame);
                sample();
              } while (world.style.willChange);
            }
            return Math.max(...errors);
          });
          assert.ok(maxError < 0.1, "Maximum projection error in CSS pixels " + maxError);

          // Check an actual framebuffer pixel at an SVG junction. Read it in
          // the same task as the draw so no preserved buffer is necessary.
          await page.locator(".explore-map").press("0");
          await page.evaluate(async () => {
            await Promise.allSettled(document.getAnimations().map((a) => a.finished));
          });
          await tipped(page, "Map preferences", { exact: true }).click();
          await choice.selectOption("svg");
          assert.ok(await page.locator("svg.map-terrain").isVisible());
          const colour = await choice.evaluate((el: HTMLSelectElement) => {
            const dot = document.querySelector<SVGCircleElement>(".junction")!;
            // Probe registration at full opacity independently of the semantic fade.
            dot.style.setProperty("opacity", "1", "important");
            dot.style.fill = "magenta";
            dot.style.stroke = "magenta";
            el.value = "webgl";
            el.dispatchEvent(new Event("change"));
            const canvas = document.querySelector<HTMLCanvasElement>(".map-surface")!;
            const gl = canvas.getContext("webgl2")!;
            const box = canvas.getBoundingClientRect();
            const r = dot.getBoundingClientRect();
            const x = ((r.left + r.width / 2 - box.left) * canvas.width) / box.width;
            const y = ((box.bottom - r.top - r.height / 2) * canvas.height) / box.height;
            const pixel = new Uint8Array(4);
            gl.readPixels(Math.floor(x), Math.floor(y), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
            return Array.from(pixel);
          });
          assert.deepEqual(colour, [255, 0, 255, 255]);
          await page.reload();
          await page.locator(".model-world.webgl .map-surface").waitFor();
          await page.setViewportSize({ width: 390, height: 844 });
          await page.locator(".compact .map-surface").waitFor();
          await page.locator(".map-surface").evaluate((canvas: HTMLCanvasElement) => {
            canvas.getContext("webgl2")!.getExtension("WEBGL_lose_context")!.loseContext();
          });
          await page.locator("svg.map-terrain .upland[d]").first().waitFor();
          assert.equal(await choice.inputValue(), "svg");
          assert.equal(await page.locator(".map-surface").count(), 0);
        }));

      for (const renderer of ["software", "performance caveat", "GPU"] as const) {
        test(`the map chooses its graphics default for ${renderer}`, (context) =>
          withPage({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" }, async (watched) => {
            const { page } = watched;
            if (!(await page.evaluate(() => !!document.createElement("canvas").getContext("webgl2"))))
              return context.skip("WebGL 2 unavailable on this browser");
            await page.addInitScript((implementation) => {
              const original = Reflect.get(HTMLCanvasElement.prototype, "getContext");
              HTMLCanvasElement.prototype.getContext = new Proxy(original, {
                apply(target, self, args) {
                  if (args[0] !== "webgl2") return Reflect.apply(target, self, args);
                  if (implementation === "performance caveat" && args[1]?.failIfMajorPerformanceCaveat) return null;
                  return Reflect.apply(target, self, [args[0], { ...args[1], failIfMajorPerformanceCaveat: false }]);
                },
              });
              const getParameter = Reflect.get(WebGL2RenderingContext.prototype, "getParameter");
              WebGL2RenderingContext.prototype.getParameter = function (parameter) {
                if (parameter === this.RENDERER || parameter === 0x9246) {
                  return implementation === "software"
                    ? "ANGLE (Google, Vulkan (SwiftShader Device), SwiftShader driver)"
                    : "ANGLE (Intel, Intel(R) UHD Graphics, OpenGL)";
                }
                return getParameter.call(this, parameter);
              };
            }, renderer);
            await watched.show(reviewHash, ".node.focus");
            const canvas = page.locator(".model-world.webgl .map-surface");
            assert.equal(await page.evaluate(() => localStorage.getItem("clarity:map-graphics")), null);
            if (renderer === "GPU") {
              await canvas.waitFor();
              assert.equal(await page.getByLabel("Map graphics").inputValue(), "webgl");
            } else {
              await page.locator("svg.map-terrain .upland[d]").first().waitFor();
              assert.equal(await canvas.count(), 0);
              assert.equal(await page.getByLabel("Map graphics").inputValue(), "svg");
              if (renderer === "software") {
                await tipped(page, "Map preferences", { exact: true }).click();
                await page.getByText("Graphics settings", { exact: true }).click();
                assert.ok(await page.getByText("WebGL 2 uses software rendering. Using SVG.").isVisible());
                await page.getByLabel("Map graphics").selectOption("webgl");
                await canvas.waitFor();
                await page.reload();
                await canvas.waitFor();
                assert.equal(await page.getByLabel("Map graphics").inputValue(), "webgl");
              }
            }
          }));
      }

      test("the map stays usable when WebGL 2 is unavailable", () =>
        withPage({}, async (watched) => {
          const { page } = watched;
          await page.addInitScript(() => {
            const original = Reflect.get(HTMLCanvasElement.prototype, "getContext");
            HTMLCanvasElement.prototype.getContext = new Proxy(original, {
              apply(target, self, args) {
                return args[0] === "webgl2" ? null : Reflect.apply(target, self, args);
              },
            });
          });
          await watched.show(reviewHash, ".node.focus");
          await tipped(page, "Map preferences", { exact: true }).click();
          await page.getByText("Graphics settings", { exact: true }).click();
          assert.equal(await page.getByLabel("Map graphics").inputValue(), "svg");
          await page.getByText("WebGL 2 unavailable. Using SVG.").waitFor();
          assert.ok(await page.locator("svg.map-terrain").isVisible());
          assert.ok(await page.locator(".node.focus").isVisible());
          assert.equal(await page.locator(".map-surface").count(), 0);
        }));

      test("map shortcuts pan, zoom and frame the selection without changing it", () =>
        withPage({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" }, async (watched) => {
          const { page } = watched;
          await watched.show(reviewHash + "&panel=term", ".node.focus");
          const world = page.locator(".model-world");
          const camera = () => world.evaluate((node) => new DOMMatrix(getComputedStyle(node).transform).toJSON());
          const map = page.locator(".explore-map");
          await map.focus();
          for (const [key, axis, direction] of [
            ["w", "f", 1],
            ["a", "e", 1],
            ["s", "f", -1],
            ["d", "e", -1],
          ] as const) {
            const position = (await camera())[axis];
            await page.keyboard.press(key);
            await page.waitForFunction(
              ([property, start, sign]) => {
                const drawing = document.querySelector(".model-world")!;
                return (new DOMMatrix(getComputedStyle(drawing).transform)[property] - start) * sign > 0;
              },
              [axis, position, direction] as const,
            );
          }
          const initial = (await camera()).a;
          const panned = await camera();
          await page.keyboard.press("Shift+F");
          const centred = await camera();
          assert.equal(centred.a, initial);
          assert.notDeepEqual([centred.e, centred.f], [panned.e, panned.f]);
          await page.locator(".node.focus").evaluate((node) => {
            const { x, y, width, height } = node.getBoundingClientRect();
            const left = document.querySelector(".explore-nav")!.getBoundingClientRect().right;
            const right = document.querySelector(".inspector")!.getBoundingClientRect().left;
            const bottom = document.querySelector(".map-tools")!.getBoundingClientRect().top;
            if (Math.abs(x + width / 2 - (left + right) / 2) > 1 || Math.abs(y + height / 2 - bottom / 2) > 1)
              throw new Error("The selected term is off centre");
          });
          await page.keyboard.press("=");
          await page.waitForFunction(
            (start) => new DOMMatrix(getComputedStyle(document.querySelector(".model-world")!).transform).a > start,
            initial,
          );
          const zoomed = (await camera()).a;
          await page.keyboard.press("-");
          await page.waitForFunction(
            (start) => new DOMMatrix(getComputedStyle(document.querySelector(".model-world")!).transform).a < start,
            zoomed,
          );
          await page.keyboard.press("[");
          const groupScale = (await camera()).a;
          await page.keyboard.press("[");
          const contextScale = (await camera()).a;
          assert.ok(contextScale < groupScale && groupScale < zoomed);
          await page.keyboard.press("[");
          assert.equal((await camera()).a, contextScale);
          await page.keyboard.press("]");
          assert.equal((await camera()).a, groupScale);
          await page.keyboard.press("]");
          assert.equal(await page.locator(".info-body h1").textContent(), "Misdirection Alert");
          await page.keyboard.press("Shift+D");
          assert.equal(await page.locator(".info-panel").isVisible(), false);
          await page.keyboard.press("Shift+H");
          assert.equal(await page.locator(".inspector").getAttribute("data-pane"), "history");
          await page.keyboard.press("Shift+H");
          assert.equal(await page.locator(".info-panel").isVisible(), false);
          await page.keyboard.press("n");
          assert.equal(await page.locator(".explore-nav.folded").count(), 1);
          assert.equal(await tipped(page, "Focus").getAttribute("aria-pressed"), "true");
          await page.keyboard.press("f");
          assert.equal(await tipped(page, "Focus").getAttribute("aria-pressed"), "false");
        }));

      test("Focus ghosts terms and Term Relationships outside the Neighbourhood without moving the map", () =>
        withPage({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" }, async (watched) => {
          const { page } = watched;
          await watched.show(reviewHash + "&panel=term&focus=0", ".node.focus");
          await pick(page, "Zoom to", "terms");
          await page.locator(".term-scale").waitFor();
          // Compare direct neighbours as individual Terms, including states normally folded into Cargo.
          await tipped(page, "Map preferences").click();
          await page.getByText("Term cards", { exact: true }).click();
          await page.getByLabel("Fold states").uncheck();
          await page.locator('.node[data-node="tracking/misdirected"]').waitFor();
          await tipped(page, "Map preferences").click();
          const selected = site.model.terms.find((term) => term.id === "tracking/misdirection-alert")!;
          const neighbours = site.model.terms.filter(
            (term) =>
              selected.relations.some((relation) => relation.target === term.id) ||
              term.relations.some((relation) => relation.target === selected.id),
          );
          // A neighbour in another context is a card at the Crossing, under the name of that context.
          const shown = (term: { id: string; context: string }): string[] =>
            term.context === selected.context
              ? [term.id]
              : [`outside:${selected.context}:${term.id}`, `crossing:${selected.context}:${term.context}`];
          const mentioned = selected.mentions
            .map((mention) => site.model.terms.find((term) => term.id === mention.target))
            .filter((term) => term !== undefined && term.context !== selected.context)
            .map((term) => term!);
          const ids = [...new Set([selected.id, ...[...neighbours, ...mentioned].flatMap(shown)])].toSorted();
          const world = page.locator(".model-world");
          const transform = () => world.evaluate((node) => node.style.transform);
          const start = await transform();
          const count = await world.locator(".node").count();
          const relations = await world.locator(".edge").count();
          assert.ok(count > ids.length);
          await page.keyboard.press("f");
          await world.locator(".node.ghost").first().waitFor();
          assert.deepEqual(
            await world
              .locator(".node[data-node]:not(.ghost)")
              .evaluateAll((nodes) => nodes.map((node) => node.getAttribute("data-node") ?? "").toSorted()),
            ids,
          );
          assert.equal(await world.locator(".node").count(), count);
          assert.equal(await world.locator(".edge").count(), relations);
          assert.equal(await world.locator(".edge:not(.direct, .ghost)").count(), 0);
          assert.ok(await world.locator(".edge.direct:not(.ghost).selectable").count());
          assert.equal(
            await world.locator("a:has(.node.ghost), .edge.ghost.selectable, .edge.ghost[tabindex]").count(),
            0,
          );
          for (const selector of [".node.ghost", ".edge.ghost", ".highway.ghost path"]) {
            const style = await world
              .locator(selector)
              .first()
              .evaluate((node) => {
                const computed = getComputedStyle(node);
                return {
                  opacity: Number(computed.opacity),
                  display: computed.display,
                  pointerEvents: computed.pointerEvents,
                };
              });
            assert.ok(style.opacity > 0 && style.opacity < 0.5 && style.display !== "none");
            assert.equal(style.pointerEvents, "none");
          }
          assert.equal(
            await world.locator(".context-border").count(),
            site.model.contexts.length + site.model.externalSystems.filter((system) => system.groups.length).length,
          );
          assert.equal(await transform(), start);
          await page.keyboard.press("f");
          await world.locator(".node.ghost").first().waitFor({ state: "detached" });
          assert.equal(await world.locator(".edge.ghost").count(), 0);
          assert.equal(await transform(), start);
        }));

      test("the quick switcher searches the model and settings and preserves keyboard navigation", () =>
        withPage({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" }, async (watched) => {
          const { page } = watched;
          await watched.show(reviewHash + "&panel=term", ".node.focus");
          await page.keyboard.press("?");
          const help = page.getByRole("dialog", { name: "Keyboard shortcuts" });
          assert.ok(await help.isVisible());
          await page.keyboard.press("Escape");
          assert.equal(await help.isVisible(), false);
          assert.equal(await page.locator(".node.focus").count(), 1);

          const search = page.getByRole("combobox", { name: /Search map settings/ });
          const find = async (query: string) => {
            await page.keyboard.press("Control+k");
            assert.ok(await search.evaluate((input) => input === document.activeElement));
            await search.fill(query);
          };
          await find("show context borders");
          const borders = page.getByRole("checkbox", { name: "Show context borders", includeHidden: true });
          assert.ok(await borders.isChecked());
          await search.press("Enter");
          assert.equal(await borders.isChecked(), false);

          await find("map graphics svg");
          await search.press("Enter");
          assert.equal(await page.getByLabel("Map graphics").inputValue(), "svg");

          await find("tracking");
          await search.press("ArrowDown");
          assert.notEqual(await search.getAttribute("aria-activedescendant"), "map-choice-0");
          await search.press("Escape");
          assert.equal(await search.isVisible(), false);
          assert.equal(await page.locator(".info-body h1").textContent(), "Misdirection Alert");

          await find("Transport Status");
          await page.getByRole("option", { name: /^Transport Status Group/ }).click();
          assert.equal(await page.locator(".info-body h1").textContent(), "Transport Status");
          const scale = () =>
            page.locator(".model-world").evaluate((node) => new DOMMatrix(getComputedStyle(node).transform).a);
          const groupScale = await scale();
          await page.keyboard.press("]");
          assert.equal(await scale(), groupScale);
          await page.keyboard.press("[");
          assert.ok((await scale()) < groupScale);
          await page.keyboard.press("]");
          assert.equal(await scale(), groupScale);
          await page.keyboard.press("Control+[");
          assert.equal(await page.locator(".info-body h1").textContent(), "Misdirection Alert");
          await page.keyboard.press("Meta+]");
          assert.equal(await page.locator(".info-body h1").textContent(), "Transport Status");
          await page.keyboard.press("p");
          await page.locator(".view.context").waitFor();
          assert.equal(new URL(page.url()).hash, "#/context/tracking?at=at-transport-status");
          await page.keyboard.press("p");
          await page.locator(".info-body .group-title").waitFor();

          await find("Misdirection Alert");
          await search.press("Enter");
          await page.locator(".node.focus").waitFor();
          await page.keyboard.press("h");
          await page.locator(".node.focus.ghost").waitFor({ state: "attached" });
          await page.keyboard.press("Shift+g");
          await page.locator(".node.focus").waitFor({ state: "detached" });
          await page.keyboard.press("h");
          await page.locator(".node.focus").waitFor();
          await page.keyboard.press("s");
          await page.waitForFunction(() => document.querySelectorAll(".node").length === 1);
          await page.keyboard.press("s");
          await page.waitForFunction(() => document.querySelectorAll(".node").length > 1);

          await find("Tracking");
          await search.press("Enter");
          assert.equal(await page.locator(".info-body .context-title").textContent(), "Tracking");
          const contextScale = await scale();
          await page.keyboard.press("[");
          assert.equal(await scale(), contextScale);
        }));

      test("the terrain follows fixed plots and route arrows open connected terms", () =>
        withPage({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" }, async (watched) => {
          const { page } = watched;
          await watched.show(reviewHash + "&focus=0", ".model-world svg.map-terrain");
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
          // The local neighbour is a state of Cargo, a Term of another context,
          // so it stays a card in its own context.
          const state = page.locator('.node[data-node="tracking/misdirected"]');
          await state.waitFor();
          assert.ok(
            await state.evaluate((el) => {
              const r = el.getBoundingClientRect();
              return r.left > 0 && r.right < innerWidth && r.top > 0 && r.bottom < innerHeight;
            }),
          );
          await page.getByRole("slider", { name: "Map zoom" }).evaluate((el: HTMLInputElement) => {
            el.value = "100";
            el.dispatchEvent(new Event("input", { bubbles: true }));
          });
          // An arrow at the edge of the screen leads to a Term of this context that is out of sight.
          const arrow = page.getByRole("button", { name: /Show connections to .* in Tracking/ }).first();
          await arrow.click();
          const destination = page.locator(".exit-menu [data-term]").first();
          assert.ok(await destination.isVisible());
          const reached = (await destination.getAttribute("data-term"))!;
          assert.match(reached, /^tracking\//);
          await destination.click();
          await page.locator(`.node.focus[data-node="${reached}"]`).waitFor();
          // A Term of another context is reached from its card at the Crossing, and no path runs across.
          await watched.show(reviewHash + "&focus=0", ".node.focus");
          await page
            .locator("a.outside-tip")
            .filter({ has: page.locator('[data-node="outside:tracking:booking/cargo"]') })
            .click();
          await page.locator('.node.focus[data-node="booking/cargo"]').waitFor();
          assert.equal(await page.locator(".info-body h1").textContent(), "Cargo");
        }));
      test("the plateau contour, boundaries and labels stay aligned through semantic zoom", () =>
        withPage(
          { viewport: { width: 1440, height: 900 }, reducedMotion: "reduce", colorScheme: "dark" },
          async (watched) => {
            const { page } = watched;
            await watched.show(reviewHash + "&focus=0", ".node.focus");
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
            const count = await view.locator(".node").count();
            for (const level of ["groups", "domain", "terms"]) {
              await pick(page, "Zoom to", level);
              assert.equal(await view.locator(".node").count(), count);
              await checkContours();
            }
            await page.getByRole("slider", { name: "Map zoom" }).press("Home");
            await page.locator(".percent").filter({ hasText: "4%" }).waitFor();
            assert.equal(await view.locator(".node").count(), count);
            assert.ok(await view.locator(".node.focus").isVisible());
            await page.getByRole("button", { name: "Reset zoom to 100%" }).click();
            await view.locator(".node.focus").waitFor();
            await checkContours();
          },
        ));
      test("the slopes merge across gaps and recede when a context is hidden", () =>
        withPage({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" }, async (watched) => {
          const { page } = watched;
          await page.addInitScript(() => localStorage.setItem("clarity:map-graphics", "svg"));
          await watched.show(reviewHash, ".node.focus");
          const terrain = page.locator(".map-terrain");
          const contours = () =>
            terrain
              .locator("path")
              .evaluateAll((paths) => paths.map((path) => [path.getAttribute("d"), getComputedStyle(path).fill]));
          const original = await contours();
          const booking = page.locator('.context-border[data-border="booking"]');
          const relief = await terrain.evaluate((svg) => {
            const outlines = svg.querySelectorAll<SVGPathElement>(".plateau-edge");
            const slopes = Array.from(svg.querySelectorAll<SVGPathElement>("path:not(.plateau-edge, .contour)"));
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
          await tipped(page, "Hide Booking on map").click();
          await page.locator('.model-context[data-context="booking"][inert]').waitFor({ state: "attached" });
          assert.equal(await booking.getAttribute("d"), shape);
          assert.equal(await world.evaluate((el) => el.style.transform), originalCamera);
          assert.ok(await tipped(page, "Show Booking on map").isVisible());
          await page.locator('.path-exit[aria-label*=" in Booking"]').first().waitFor({ state: "detached" });
          await tipped(page, "Map preferences", { exact: true }).click();
          const style = { selectOption: (value: string) => pick(page, "Hidden contexts", value) };
          assert.equal(
            await page.locator('.picker[data-picker="Hidden contexts"]').getAttribute("data-value"),
            "ghosts",
          );
          await style.selectOption("remove");
          await booking.waitFor({ state: "detached" });
          assert.ok(
            await terrain.evaluate(
              (svg, point) =>
                Array.from(svg.querySelectorAll<SVGPathElement>("path:not(.contour)")).every(
                  (path) => !path.isPointInFill(point),
                ),
              relief.centre,
            ),
          );
          await style.selectOption("ghosts");
          await booking.waitFor({ state: "attached" });
          assert.equal(await booking.getAttribute("d"), shape);
          await tipped(page, "Show Booking on map").click();
          await page.locator('.model-context[data-context="booking"][inert]').waitFor({ state: "detached" });
          assert.ok(
            JSON.stringify(await contours()) === JSON.stringify(original),
            "Restoring the context restores the same contours",
          );
        }));
      test("closed contours wrap around both sides of a group valley", () =>
        withPage({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" }, async (watched) => {
          const { page } = watched;
          await page.addInitScript(() => localStorage.setItem("clarity:map-graphics", "svg"));
          await watched.show(reviewHash, ".node.focus");
          const result = await page.locator(".model-world").evaluate((world) => {
            // Each slope is one closed shape. Its outline is drawn apart from it, in short lines.
            const contours = Array.from(world.querySelectorAll<SVGPathElement>(".map-terrain path:not(.contour)"));
            const higher = contours.filter((path) => path.classList.contains("upland"));
            const division = world.querySelector<SVGPathElement>('[data-divisions="tracking"] .division')!;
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
          await page.addInitScript(() => localStorage.setItem("clarity:map-graphics", "svg"));
          await watched.show(reviewHash + "&panel=term", ".node.focus");
          // Hiding its context clears the selection. Keep the leaf in the layout
          // so this tests context ghosting independently of space reclamation.
          await includeSingleRelations(page);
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
          await tipped(page, "Hide Tracking on map").click();
          await page.locator(".info-panel").waitFor();
          await routes.first().waitFor({ state: "detached" });
          assert.ok(await box.evaluate((el) => el.hasAttribute("inert")));
          assert.ok(await term.isVisible());
          assert.deepEqual(await centre(), position);
          assert.deepEqual(await shapes(), original);
          assert.ok(await term.evaluate((el) => !el.closest("a") && getComputedStyle(el).pointerEvents === "none"));
          assert.ok(await page.locator('[data-layer="tracking"] .tree-name').isDisabled());
          assert.equal(await page.locator(".node.focus,.active-plot,.context-border.selected").count(), 0);
          await tipped(page, "Map preferences", { exact: true }).click();
          await pick(page, "Zoom to", "groups");
          await term.waitFor();
          assert.deepEqual(await shapes(), original);
          assert.equal(await routes.count(), 0);
          await pick(page, "Zoom to", "domain");
          await box.locator(".context-heading").waitFor();
          assert.equal(await routes.count(), 0);
          await tipped(page, "Show Tracking on map").click();
          await routes.first().waitFor({ state: "attached" });
          assert.ok(await box.evaluate((el) => !el.hasAttribute("inert")));
        }));
      test("a burst of drag events draws once per frame and saves the last position on release", () =>
        withPage({ viewport: { width: 1440, height: 900 } }, async (watched) => {
          const { page } = watched;
          await watched.show(reviewHash, ".node.focus");
          const map = page.locator(".explore-map");
          const view = map.locator(".model-world");
          await page.mouse.move(650, 100);
          await page.mouse.down();

          const result = await view.evaluate(async (world) => {
            const panel = world.closest(".explore-map")!;
            const position = () => new DOMMatrix(getComputedStyle(world).transform).e;
            const start = position();
            const saved = JSON.stringify(sessionStorage);
            let draws = 0;
            const count = () => draws++;
            document.addEventListener("mapchange", count);
            for (let i = 1; i <= 10; i++) {
              panel.dispatchEvent(
                new PointerEvent("pointermove", {
                  pointerId: 1,
                  pointerType: "mouse",
                  buttons: 1,
                  clientX: 650 + i * 5,
                  clientY: 100,
                  bubbles: true,
                }),
              );
            }
            await new Promise(requestAnimationFrame);
            document.removeEventListener("mapchange", count);
            return { draws, delta: position() - start, unchanged: saved === JSON.stringify(sessionStorage) };
          });
          await page.mouse.up();
          assert.equal(result.draws, 1);
          assert.ok(Math.abs(result.delta - 50) < 0.1);
          assert.ok(result.unchanged);
          const transform = await view.evaluate((world) => world.style.transform);
          await page.reload();
          await view.locator(".node.focus").waitFor();
          assert.equal(await view.evaluate((world) => world.style.transform), transform);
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
              world.dispatchEvent(
                new WheelEvent("wheel", { bubbles: true, clientX: 670, clientY: 400, deltaX: 0.75, deltaY: -25 }),
              );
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
          await tipped(page, "Expand panel to full screen", { exact: true }).click();
          await page.keyboard.press("Escape");
          await page.locator(".info-panel").waitFor();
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
          await tipped(page, "Restore panel").click();
          await tipped(page, "Fit Expectations to view").click();
          await page.locator(".area-details").waitFor();
          await page.keyboard.press("Escape");
          await page.locator(".info-panel").waitFor();
          assert.equal(await view.locator(".terrace.selected").count(), 0);
        }));
      test("the panel opens the same way for a bounded context, a group, a term and a Term Relationship", () =>
        withPage({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" }, async (watched) => {
          const { page } = watched;
          const heading = page.locator(".info-body > .selection-heading");
          const parts = async (): Promise<string[]> => {
            assert.equal(await page.locator(".info-body h1").count(), 1, "the name is given twice");
            return heading.locator(":scope > *").evaluateAll((els) => els.map((el) => el.tagName));
          };
          const kind = heading.locator(".selection-kind > span");
          await watched.show(reviewHash + "&panel=term", ".node.focus");
          assert.equal(await kind.textContent(), "Term");
          const term = await parts();
          await page.locator(".edge-label.selectable.direct").first().click();
          await page.locator(".relation-details").waitFor();
          assert.equal(await kind.textContent(), "Term Relationship");
          assert.deepEqual((await parts()).slice(0, 2), term.slice(0, 2));
          await heading.locator(".locate-selected.in-context").first().click();
          await page.locator(".info-body h1.context-title").waitFor();
          assert.equal(await kind.textContent(), "Bounded Context");
          assert.deepEqual((await parts()).slice(0, 2), term.slice(0, 2));
          await page.locator(".info-body button.area-row").first().click();
          await page.locator(".info-body h1.group-title").waitFor();
          assert.equal(await kind.textContent(), "Group");
          assert.deepEqual((await parts()).slice(0, 2), term.slice(0, 2));
          assert.equal(await heading.locator('.selection-top [data-tip="Copy link to selection"]').count(), 1);
        }));
      test("a Term Relationship shows which way it runs, and moves that way while it is pointed at", () =>
        withPage({ viewport: { width: 1440, height: 900 }, reducedMotion: "no-preference" }, async (watched) => {
          const { page } = watched;
          await watched.show(reviewHash + "&panel=term", ".node.focus");
          await tipped(page, "Map preferences").click();
          await page.getByText("Term cards", { exact: true }).click();
          await page.getByLabel("Fold states").uncheck();
          await tipped(page, "Map preferences").click();
          await page.locator(".edge.selectable.direct:not(.bundle)").first().waitFor();
          // The head of each Term Relationship that is not shared touches the Term it points at.
          const heads = await page.locator(".edge.selectable:not(.bundle)").evaluateAll((edges) =>
            edges.map((edge) => {
              const head = edge.querySelector(".arrow")?.getBoundingClientRect();
              const to = document
                .querySelector(`.node[data-node="${CSS.escape(edge.dataset.to!)}"]`)
                ?.getBoundingClientRect();
              if (!head || !to) return false;
              const gap = (a: number, b: number, c: number, d: number): number => Math.max(a - d, c - b, 0);
              return gap(head.left, head.right, to.left, to.right) + gap(head.top, head.bottom, to.top, to.bottom) < 3;
            }),
          );
          assert.ok(heads.length > 0 && heads.every(Boolean), JSON.stringify(heads));
          assert.ok((await page.locator(".edge .edge-way").count()) > 0, "no path says which way it runs");
          const edge = page.locator(".edge.selectable.direct:not(.bundle)").first();
          assert.equal(await page.locator(".edge-flow").count(), 0);
          // The centre of a bent path's bounding box can be far from the line.
          await page.locator(".model-world").evaluate(async (el) => {
            await Promise.allSettled(el.getAnimations().map((a) => a.finished));
          });
          const hit = await edge.locator(".edge-reach").evaluate((path: SVGPathElement) => {
            for (let i = 1; i < 100; i++) {
              const pt = path.getPointAtLength((path.getTotalLength() * i) / 100).matrixTransform(path.getScreenCTM()!);
              if (document.elementFromPoint(pt.x, pt.y) === path) return { x: pt.x, y: pt.y };
            }
            throw Error("No reachable point on Term Relationship");
          });
          await page.mouse.move(hit.x, hit.y);
          const flow = edge.locator(".edge-flow");
          await flow.waitFor({ state: "attached" });
          const offset = (): Promise<number> =>
            flow.evaluate((el) => parseFloat(getComputedStyle(el).strokeDashoffset));
          const first = await offset();
          await page.waitForTimeout(120);
          assert.notEqual(await offset(), first, "the Term Relationship does not move along its path");
          await page.mouse.move(2, 2);
          await flow.waitFor({ state: "detached" });
        }));
      test("a Term Relationship is selected from its path or its label, and showing a panel keeps the camera", () =>
        withPage({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" }, async (watched) => {
          const { page } = watched;
          await watched.show(reviewHash + "&panel=term", ".node.focus");
          const world = page.locator(".model-world");
          const camera = () => world.evaluate((el) => el.style.transform);
          const position = await camera();
          // The line that is pointed at is far wider than the line that is drawn.
          const widths = await page
            .locator(".edge.selectable.direct")
            .first()
            .evaluate((edge) => {
              if (!(edge instanceof SVGGElement)) throw new Error("The Term Relationship is not drawn");
              const scale = edge.getBoundingClientRect().width / edge.getBBox().width;
              const width = (path: string) =>
                parseFloat(getComputedStyle(edge.querySelector(path)!).strokeWidth) * scale;
              return { drawn: width("path:not(.path-casing, .edge-reach)"), reach: width(".edge-reach") };
            });
          assert.ok(widths.reach >= 12 && widths.reach > widths.drawn * 3, JSON.stringify(widths));
          await page.locator(".edge-label.selectable.direct").first().click();
          await page.locator(".relation-details .relation-sentence").waitFor();
          assert.equal(await page.locator(".edge.chosen").count(), 1);
          assert.match(await page.locator(".relation-details").innerText(), /Misdirection Alert/);
          assert.notEqual(await camera(), position, "Selecting a Term Relationship fits its endpoints");
          const framed = await camera();
          await page.keyboard.press("[");
          assert.equal(await camera(), framed, "A Term Relationship has no level to frame");
          await page.keyboard.press("h");
          await page.locator(".edge.chosen").waitFor({ state: "detached" });
          assert.ok(await page.locator(".relation-details").isVisible());
          await page.keyboard.press("h");
          await page.locator(".edge.chosen").waitFor({ state: "attached" });
          // Back and forward are with the rest of the navigation.
          await tipped(page.locator(".info-heading"), "Previous selection").click();
          await page.locator(".relation-details").waitFor({ state: "detached" });
          assert.equal(await page.locator(".info-body h1").first().textContent(), "Misdirection Alert");
          const settled = await camera();
          await tipped(page, "Hide panel", { exact: true }).click();
          await tipped(page, "Collapse navigation", { exact: true }).click();
          await tipped(page.locator(".panel-rail"), "Details").click();
          assert.equal(await camera(), settled, "Showing and hiding panels keeps the camera");
          // Only the Term Relationships of the Selection, then none of them.
          await tipped(page, "Map preferences").click();
          await pick(page, "Edges", "selected");
          assert.ok(
            (await page.locator(".edge.direct").first().isVisible()) &&
              (await page.locator(".highway.open").first().isVisible()) &&
              !(await page.locator(".highway:not(.open)").first().isVisible()),
          );
          await pick(page, "Edges", "none");
          assert.equal(await page.locator(".edge:visible").count(), 0);
        }));
      test("selection and deselection preserve both panels", () =>
        withPage({ reducedMotion: "reduce" }, async ({ page, show }) => {
          await show(reviewHash + "&panel=term", ".node.focus");
          await tipped(page, "Collapse navigation").click();
          for (const visible of [true, false]) {
            await page.keyboard.press("Escape");
            assert.equal(await page.locator(".info-panel").isVisible(), visible);
            await page.locator(".context-name").first().dispatchEvent("click");
            await page.locator(".active-plot").first().waitFor();
            assert.equal(await page.locator(".info-panel").isVisible(), visible);
            assert.ok(await page.locator(".explore-nav.folded").count());
            if (visible) await tipped(page, "Hide panel").click();
          }
        }));
      test("an External System that has Terms is an island of its own, with a page as a context has", () =>
        withPage({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" }, async ({ page, show }) => {
          await show("#/explore?term=handling/customs&panel=term", ".node.focus");
          // It stands apart from the Bounded Contexts, and its Terms reach a context at a Crossing as theirs do.
          await page.locator('.model-context.external-system[data-context="customs-authority"]').waitFor();
          assert.equal(await page.locator(".model-context.external-system").count(), 1);
          await page
            .locator('.node.outside-term[data-node="outside:handling:customs-authority/hold-notice"]')
            .waitFor();
          assert.equal(
            await page
              .locator('.node.crossing-heading[data-node="crossing:handling:customs-authority"] .name')
              .textContent(),
            "Customs Authority",
          );
          assert.equal(await page.locator('.edge[data-to="customs-authority/hold-notice"]').count(), 0);
          await page.locator('.highway[data-from="customs-authority"][data-to="handling"]').waitFor();
          await page.locator(".model-context.external-system .context-name").dispatchEvent("click");
          await page.locator(".info-body .context-title").filter({ hasText: "Customs Authority" }).waitFor();
          assert.equal(await page.locator(".selection-kind > span").textContent(), "External System");
          // The Page View reads it as a context, and says what it is.
          await show("#/context/customs-authority", ".view.context");
          assert.equal(await page.locator(".view.context .selection-kind > span").innerText(), "External System");
          assert.equal(await page.locator(".view.context .entry").count(), 2);
          await show("#/term/customs-authority/hold-notice", ".view.term");
          assert.deepEqual(await page.locator(".view.term .selection-kind a").allInnerTexts(), [
            "Customs Authority",
            "Notices",
          ]);
          // A context's page ends with the Outside Terms it uses, each with its Definition.
          await show("#/context/handling", ".view.context .outside-terms");
          const outside = page.locator(".view.context .outside-terms");
          assert.match(await outside.locator("h2").innerText(), /^From other contexts/);
          assert.deepEqual(await outside.locator(".group-title a").allInnerTexts(), [
            "Booking",
            "Voyage Scheduling",
            "Locations",
            "Customs Authority",
          ]);
          assert.match(
            await outside.locator(".entry").filter({ hasText: "Hold Notice" }).innerText(),
            /The authority's order that a consignment stays where it is/,
          );
        }));
      test("folded states retain the same shape, symbol and text as open cards", () =>
        withPage({ reducedMotion: "reduce" }, async ({ page, show }) => {
          await show("#/explore?term=booking/booking&panel=term", ".node.focus");
          await includeSingleRelations(page);
          await tipped(page, "Map preferences").click();
          await page.getByText("Term cards", { exact: true }).click();
          await page.getByLabel("Fold states").check();
          await tipped(page, "Map preferences").click();
          const art = (loc: Locator) =>
            loc.evaluate((el) => Array.from(el.querySelectorAll("rect,text,path"), (n) => n.outerHTML));
          const folded = await art(page.locator('.folded-term[data-term="booking/cancelled"]'));
          assert.ok(folded.some((n) => n.includes("STATE")));
          await page.getByRole("button", { name: "States of Booking" }).click();
          assert.deepEqual(await art(page.locator('.node[data-node="booking/cancelled"]')), folded);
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

    test("every context draws its Glossary, Sentences and Neighbours", () =>
      withPage({}, async (watched) => {
        for (const context of site.model.contexts) {
          await watched.show(contextHash(context.id), ".view.context");
          assert.equal(await watched.page.title(), `${context.name} · ${site.model.name} · Clarity`);
          await watched.show(`${contextHash(context.id)}?view=sentences`, ".view.context");
          await watched.show(`${contextHash(context.id)}?panel=neighbours`, "#neighbours-panel");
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

    test("a term steps to the next and the previous in the chosen Order, in the Page View and on the map", () =>
      withPage({}, async (watched) => {
        const { page } = watched;
        // A term in the middle of a context of several, so that there is a step either way.
        const context = site.model.contexts.find((c) => site.model.terms.filter((t) => t.context === c.id).length > 3);
        assert.ok(context);
        const terms = site.model.terms.filter((t) => t.context === context.id);
        const term = terms.find((t) => t.group === terms[1].group && t !== terms[0]) ?? terms[1];
        const steps = page.locator(".order-steps");
        const names = async (): Promise<(string | null)[]> => [
          await steps
            .locator('a[rel="prev"] span')
            .textContent({ timeout: 1000 })
            .catch(() => null),
          await steps
            .locator('a[rel="next"] span')
            .textContent({ timeout: 1000 })
            .catch(() => null),
        ];
        await watched.show(termHash(term.id), ".view.term .order-steps");
        const written = await names();
        assert.ok(written.some(Boolean), "the Narrative Order has a step from a term in the middle");

        const order = steps.locator(".order-switch");
        await order.click();
        assert.equal(await order.getAttribute("data-order"), "dependency");
        assert.match(
          (await order.getAttribute("aria-label")) ?? "",
          new RegExp(`^Dependency Order.* of ${terms.length}\\.`),
        );
        // The steps and the switch share one row.
        const tops = await steps.locator("> *").evaluateAll((all) => all.map((el) => el.getBoundingClientRect().top));
        assert.ok(Math.max(...tops) - Math.min(...tops) < 4, "the steps and the switch are on one row");
        const [, next] = await names();
        if (next) {
          await page.locator("h1").click();
          await page.keyboard.press("j");
          await page.waitForFunction((heading) => document.querySelector("h1")?.textContent?.startsWith(heading), next);
          // The choice of Order holds from one term to the next.
          assert.equal(await order.getAttribute("data-order"), "dependency");
          await page.keyboard.press("k");
          await page.waitForFunction(
            (heading) => document.querySelector("h1")?.textContent?.startsWith(heading),
            term.name,
          );
        }

        // The map's Details pane offers the same steps, and following one selects the term on the map.
        await watched.show(
          `#/explore?${new URLSearchParams({ term: term.id, panel: "term" })}`,
          ".explore .order-steps",
        );
        assert.equal(await order.getAttribute("data-order"), "dependency");
        const onward = steps.locator('a[rel="next"], a[rel="prev"]').first();
        const stepped = await onward.locator("span").innerText();
        await onward.click();
        await page.locator(".explore .info-body h2, .explore .info-body h1", { hasText: stepped }).first().waitFor();
        assert.ok(page.url().includes("#/explore"), "the reader stays on the map");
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
