// Every page of the Site, drawn in a real browser for Clarity's own model and for the example
// model. A page fails when it logs an error, when a request fails, or when a view cannot be drawn.

import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { chromium } from "playwright";
import type { Browser, BrowserContextOptions, Locator, Page } from "playwright";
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

/** A control of the map, by the name it shows when pointed at. */
const tipped = (scope: Page | Locator, name: string, _options?: { exact: boolean }): Locator =>
  scope.locator(`[data-tip="${name}"]`);

/** Choose an option of one of the map's pickers, as a person does: open its list, then take the option. */
async function pick(page: Page, label: string, value: string): Promise<void> {
  const picker = page.locator(`.picker[data-picker="${label}"]`);
  await picker.locator(".picker-button").click();
  await picker.locator(`[role="option"][data-value="${value}"]`).click();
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
        assert.equal(await page.title(), `${site.model.name} · Clarity`);
        assert.equal(await page.locator(".context-heading.central").count(), site.model.contexts.length);
        assert.equal(await page.locator(".info-panel").isVisible(), false);
        const term = site.model.terms[0];
        await page.keyboard.press("/");
        await page.locator(".explore-search").fill(term.name);
        await page.locator(".context-tree").getByRole("link", { name: term.name, exact: true }).first().click();
        await page.locator(".explore-map .node.focus").waitFor();
        assert.equal(await page.locator(".info-body h1").first().textContent(), term.name);
        await page.locator('[data-tip="Review"]').click();
        assert.ok(await page.locator(".review-queue").isVisible());
        await page.locator('[data-tip="Details"]').click();
        assert.ok(await page.locator(".info-body .definition").isVisible());
      }));

    test("a context link opens Details and a small zoom preserves manual folds", () =>
      withPage({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" }, async (watched) => {
        const { page } = watched;
        const context = site.model.contexts[0];
        await watched.show("#/explore?context=" + context.id, ".info-body h1");
        assert.equal(await page.locator(".info-body h1").first().textContent(), context.name);
        await tipped(page, "Collapse " + context.name + " context", { exact: true }).click();
        await page.getByRole("slider", { name: "Map zoom" }).press("ArrowRight");
        assert.ok(await tipped(page, "Expand " + context.name + " context", { exact: true }).isVisible());
        await tipped(page, "Hide panel", { exact: true }).click();
        await tipped(page, "Map options", { exact: true }).click();
        await pick(page, "Level of detail", "domain");
        await tipped(page, "Fit visible contexts", { exact: true }).click();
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

    if (dir === ROOT) {
      test("folds keep the camera and selecting a heading frames its contents", () =>
        withPage({ viewport: { width: 1180, height: 756 }, reducedMotion: "reduce" }, async (watched) => {
          const { page } = watched;
          await watched.show("", ".context-heading.central");
          const plot = page.locator('.model-context[data-context="model"]');
          const summary = site.model.contexts.find((c) => c.id === "model")!.summary;
          assert.equal(await plot.locator(".fold-summary").textContent(), summary);
          const world = page.locator(".model-world");
          const camera = () => world.evaluate((el) => el.style.transform);
          const start = await camera();
          const width = () =>
            page
              .locator(".edge:not(.direct) path:not(.edge-reach,.edge-way,.path-casing)")
              .first()
              .evaluate((el) => {
                if (!(el instanceof SVGPathElement)) throw new Error("Expected a Relation path");
                return parseFloat(getComputedStyle(el).strokeWidth) * el.getScreenCTM()!.a;
              });
          const introductions = await page.locator(".fold-summary").evaluateAll((elements) =>
            elements.map((el) => {
              const style = getComputedStyle(el);
              return [style.fontSize, style.textAlign];
            }),
          );
          assert.equal(new Set(introductions.map(([size]) => size)).size, 1);
          assert.ok(introductions.every(([, align]) => align === "left"));
          const stroke = await width();
          await tipped(page, "Expand Domain Modelling context").click();
          await plot.locator(".group-heading.central").first().waitFor();
          assert.equal(await camera(), start);
          assert.ok(Math.abs(stroke - (await width())) < 0.02);
          await plot.locator(".context-name").hover();
          assert.ok((await page.locator(".atlas-tip").innerText()).includes(summary));
          await plot.locator(".group-toggle").first().click();
          await page.locator(".node").first().waitFor();
          assert.equal(await camera(), start);
          await plot.locator(".context-name").click();
          await page.locator(".info-body h1.context-title").waitFor();
          assert.notEqual(await camera(), start);
          const contextView = await camera();
          await plot.locator(".group-name").first().click();
          await page.locator(".info-body h1.group-title").waitFor();
          assert.notEqual(await camera(), contextView);
          await tipped(page, "Previous map view").click();
          assert.equal(await camera(), contextView);
        }));
      test("cross-context paths preview one or many Relations and support keyboard selection", () =>
        withPage({ viewport: { width: 1180, height: 756 }, reducedMotion: "reduce" }, async (watched) => {
          const { page } = watched;
          await watched.show("", ".highway.selectable");
          const samples = await page.locator(".highway.selectable .edge-reach").evaluateAll((paths) =>
            paths.flatMap((path) => {
              if (!(path instanceof SVGPathElement)) return [];
              for (const t of [0.25, 0.75, 0.1, 0.9]) {
                const pt = path.getPointAtLength(path.getTotalLength() * t).matrixTransform(path.getScreenCTM()!);
                if (document.elementFromPoint(pt.x, pt.y) === path)
                  return [{ x: pt.x, y: pt.y, lines: path.parentElement!.getAttribute("data-tip")!.split("\n") }];
              }
              return [];
            }),
          );
          const single = samples.find((p) => p.lines.length === 1)!;
          const bundle = samples.find((p) => p.lines.length > 1)!;
          const tip = page.locator(".atlas-tip");
          await page.mouse.move(single.x, single.y);
          assert.equal(await tip.innerText(), single.lines[0]);
          await page.mouse.move(bundle.x, bundle.y);
          await page.keyboard.press("Tab");
          assert.equal(await tip.locator(".current").innerText(), bundle.lines[0]);
          await page.keyboard.press("Shift+Tab");
          assert.equal(await tip.locator(".current").innerText(), bundle.lines.at(-1));
          await page.keyboard.press("Enter");
          const sentence = page.locator(".relation-details .relation-sentence");
          await sentence.waitFor();
          assert.equal(await sentence.count(), 1);
          assert.equal(await sentence.innerText(), bundle.lines.at(-1));
          await page.locator(".edge.chosen").first().waitFor();
          assert.equal(await page.locator(".edge.chosen").count(), 1);
        }));
      test("Focus follows one Relation from a bundle and background clicks clear it without clearing on pan", () =>
        withPage({ reducedMotion: "reduce" }, async (watched) => {
          const { page } = watched;
          await watched.show("", ".edge-label.bundle-count");
          const count = page.locator(".edge-label.bundle-count").first();
          await count.hover();
          await page.locator(".atlas-tip.map-preview").waitFor();
          await count.click();
          await page.getByText("Focus on this Relation").first().click();
          await page.locator(".single-relation .edge.chosen").waitFor();
          assert.equal(await page.locator(".node").count(), 2);
          assert.equal(await page.locator(".edge").count(), 1);
          assert.ok(await page.locator(".edge-label.direct").isVisible());
          await page.mouse.move(310, 80);
          await page.mouse.down();
          await page.mouse.move(340, 85, { steps: 4 });
          await page.mouse.up();
          assert.ok(await page.locator(".relation-details").isVisible());
          await page.mouse.click(340, 85);
          await page.locator(".single-relation").waitFor({ state: "detached" });
          assert.ok(await page.locator(".info-panel").isHidden());
          assert.equal(await page.locator(".edge.chosen,.node.focus,.terrace.selected").count(), 0);
        }));
      test("a proposal keeps its place and feedback while the reader follows a Term", () =>
        withPage({ reducedMotion: "reduce" }, async (watched) => {
          const { page } = watched;
          await watched.show("", ".context-heading.central");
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
          assert.ok(await page.locator(".info-panel").isHidden());
        }));
      test("Term cards fly between their row and their places in both layouts", () =>
        withPage({ viewport: { width: 1550, height: 960 }, reducedMotion: "no-preference" }, async (watched) => {
          const { page } = watched;
          await watched.show("#/explore?term=history/model-change&focus=1&panel=term", ".node.focus");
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
              await page.waitForFunction((query) => document.querySelector(query)?.getAnimations().length, selector);
              const distances = await page
                .locator(selector)
                .first()
                .evaluate((node) => {
                  const row = document.querySelector('[aria-label="Types of Model Change"]')!.getBoundingClientRect();
                  const [effect] = node.getAnimations();
                  const distance = (ratio: number) => {
                    effect.currentTime = Number(effect.effect!.getTiming().duration) * ratio;
                    const box = node.getBoundingClientRect();
                    return Math.hypot(
                      box.x + box.width / 2 - row.x - row.width / 2,
                      box.y + box.height / 2 - row.y - row.height / 2,
                    );
                  };
                  return [distance(0), distance(0.99)];
                });
              if (!opening) distances.reverse();
              assert.ok(distances[0] < 2 && distances[1] > 20, String(distances));
              await page.waitForFunction(() => !document.getAnimations().some((a) => a.id === "term-fold"));
              assert.equal(await page.locator(".node:not([data-node])").count(), 0);
            }
          }
        }));

      test("Term cards can reclaim empty Groups and keep the fold control in place", () =>
        withPage({ viewport: { width: 1550, height: 960 }, reducedMotion: "reduce" }, async (watched) => {
          const { page } = watched;
          await watched.show("#/explore?term=history/model-change&focus=1&panel=term", ".node.focus");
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
          assert.ok((await height()) < original);
          const position = (await control.boundingBox())!;
          await control.click();
          await group.locator(".group-heading").waitFor();
          assert.equal(await height(), original);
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
          const child = page.locator('.node[data-node="history/term-added"]');
          await child.waitFor();
          await tipped(page, "Map preferences").click();
          await page.getByText("Term cards", { exact: true }).click();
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
          await placeholder.hover();
          await page.locator(".node.focus.fold-parent").waitFor();
          assert.match(await page.locator("#term-preview").innerText(), /Folded into Model Change/);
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
      test("Term cards keep the identifier selectable, with its own path and independent state and Value options", () =>
        withPage({ viewport: { width: 1550, height: 960 }, reducedMotion: "reduce" }, async (watched) => {
          const { page } = watched;
          await watched.show("#/explore?term=booking/cargo&focus=1&panel=term", ".node.focus");
          assert.equal(await page.locator(".term-kind,.inline-value,.term-fold").count(), 0);
          await tipped(page, "Map preferences").click();
          await page.getByText("Term cards", { exact: true }).click();
          await page.getByLabel("Show Term Kinds").check();
          await page.locator('.node.focus[data-kind="entity"]').waitFor();
          await page.getByLabel("Show identifiers on Entities").check();
          const id = page.locator('.node[data-node="booking/tracking-id"].inline-value');
          await id.waitFor();
          await page.getByLabel("Fold states").check();
          const states = page.getByRole("button", { name: "States of Cargo" });
          await states.waitFor();
          await page.getByLabel("Show component Values").check();
          const specification = page.locator('.node[data-node="booking/route-specification"].inline-value');
          assert.equal(await specification.count(), 0);
          await page.getByLabel("Preview single Values", { exact: false }).check();
          await specification.waitFor();
          await tipped(page, "Map preferences").click();
          await states.click();
          await page.locator('.node[data-node="routing/unrouted"]').waitFor();
          await states.click();
          await page.locator('.node[data-node="routing/unrouted"]').waitFor({ state: "detached" });
          await pick(page, "Level of detail", "terms");
          const path = page.locator(
            '.edge.direct[data-from="tracking/tracking-query"][data-to="booking/tracking-id"] .arrow',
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
      test("Focus gives Relations separate paths and clear labels for a Term, Group and Bounded Context", () =>
        withPage({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" }, async (watched) => {
          const { page } = watched;
          for (const selection of ["term=history/model-change", "context=model&group=Relations", "context=model"]) {
            await watched.show("#/explore?focus=1&panel=term&" + selection, ".explore-map.focused .edge.selectable");
            await pick(page, "Level of detail", "terms");
            await page.waitForFunction(() => !document.querySelector(".context-heading.central"));
            const map = page.locator(".explore-map");
            const edges = map.locator(".edge:not(.ghost)");
            assert.ok(await edges.count());
            assert.equal(await map.locator(".edge-label").count(), await edges.count(), selection);
            assert.equal(await map.locator(".edge.ghost.selectable").count(), 0);
            const conflicts = await map.evaluate((root) => {
              const boxes = (selector: string) =>
                Array.from(root.querySelectorAll(selector), (node) => node.getBoundingClientRect());
              const labels = boxes(".edge-label");
              const obstacles = boxes(".node rect, .map-heading");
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
            await pick(page, "Level of detail", "groups");
            await map.locator(".group-heading.central").first().waitFor();
            assert.ok(await edges.count());
            assert.equal(await map.locator(".edge-label").count(), await edges.count(), selection);
            assert.equal(await map.locator(".edge:not(.direct,.area-route,.ghost)").count(), 0);
          }
        }));
    }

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

          await page.keyboard.press("/");
          await page.locator(".explore-search").fill("Misdirection Alert");
          await page.locator(".context-tree").getByRole("link", { name: "Misdirection Alert", exact: true }).click();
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
          await page.locator(".selection-heading .group-title").waitFor();
          assert.equal(await page.locator(".selection-heading h1").textContent(), "Transport Status");

          await page.locator(".info-body .locate-selected:visible").first().click();
          await page.getByRole("link", { name: "Open Tracking in Page View" }).click();
          await page.locator("#main > .context").waitFor();
          assert.equal(new URL(page.url()).hash, "#/context/tracking");
          await toMap.click();
          await page.locator(".selection-heading .context-title").waitFor();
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
          assert.equal(await page.getByLabel("Fold animation").inputValue(), "extend");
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
      test("navigation filters the expanded tree without changing its chosen depth", () =>
        withPage({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" }, async (watched) => {
          const { page } = watched;
          await watched.show("#/", ".map-heading");
          const nav = page.locator(".explore-nav");
          const tree = nav.locator(".context-tree");
          assert.equal(await nav.getByRole("button", { name: "Quick switcher", exact: true }).count(), 0);
          assert.equal(await nav.getByRole("heading", { name: "Bounded contexts", exact: true }).count(), 0);
          assert.equal(await nav.getByRole("button", { name: "Fit entire model", exact: true }).count(), 0);
          assert.ok(await nav.locator(".atlas-brand .view-switch a span").isHidden());
          assert.ok(await nav.getByRole("heading", { name: "Cargo Shipping", exact: true }).isVisible());
          assert.equal(await nav.locator(".history-step").count(), 0);

          await pick(page, "Navigation depth", "terms");
          await nav.getByRole("button", { name: "Expand all terms", exact: true }).click();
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
          // Local folds use the SVG paths for both halves of the animation.
          for (const action of ["Collapse", "Expand"]) {
            const title = action + " Expectations group";
            await tipped(page, title, { exact: true }).evaluate((button: HTMLButtonElement) => button.click());
            await page.locator(".webgl.folding").waitFor();
            assert.equal(
              await page
                .locator(".webgl .edge path.path-casing")
                .first()
                .evaluate((e) => getComputedStyle(e).strokeOpacity),
              "1",
            );
            await page.locator(".webgl:not(.folding)").waitFor();
            assert.equal(
              await page
                .locator(".webgl .edge path.path-casing")
                .first()
                .evaluate((e) => getComputedStyle(e).strokeOpacity),
              "0",
            );
          }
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
          await page.keyboard.press("f");
          assert.equal(await tipped(page, "Focus").getAttribute("aria-pressed"), "true");
        }));

      test("Focus ghosts terms and Relations outside the Neighbourhood without moving the map", () =>
        withPage({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" }, async (watched) => {
          const { page } = watched;
          await watched.show(reviewHash + "&panel=term&focus=0", ".node.focus");
          await pick(page, "Level of detail", "terms");
          await page.waitForFunction(() => !document.querySelector(".context-heading.central"));
          const selected = site.model.terms.find((term) => term.id === "tracking/misdirection-alert")!;
          const neighbours = site.model.terms.filter(
            (term) =>
              selected.relations.some((relation) => relation.target === term.id) ||
              term.relations.some((relation) => relation.target === selected.id),
          );
          const ids = [selected.id, ...neighbours.map((term) => term.id)].toSorted();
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
              .locator(".node:not(.ghost)")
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
          assert.equal(await world.locator(".context-border").count(), site.model.contexts.length);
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
          await find("bundled relations");
          const bundled = page.getByRole("checkbox", { name: "Bundled Relations", includeHidden: true });
          assert.ok(await bundled.isChecked());
          await search.press("Enter");
          assert.equal(await bundled.isChecked(), false);

          await find("fold animation zoom");
          await search.press("Enter");
          assert.equal(await page.getByLabel("Fold animation").inputValue(), "zoom");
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
          await page.keyboard.press("g");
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
          const arrow = page.getByRole("button", { name: "Show connections to Cargo in Booking", exact: true });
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
            const mode = { selectOption: (value: string) => pick(page, "Level of detail", value) };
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
            await tipped(page, "Expand Tracking context").dispatchEvent("click");
            await view.locator(".model-context.expanded").waitFor();
            const position = await view.evaluate((el) => el.style.transform);
            await tipped(page, "Reset folds").click();
            await view.locator(".model-context.expanded").waitFor({ state: "detached" });
            assert.equal(await view.evaluate((el) => el.style.transform), position);
            await mode.selectOption("terms");
            await view.locator(".node.focus").waitFor();
            await page.getByRole("slider", { name: "Map zoom" }).press("Home");
            await page.locator(".percent").filter({ hasText: "4%" }).waitFor();
            assert.ok((await view.locator(".node").count()) > 0);
            await checkContours();
            await mode.selectOption("auto");
            // Zoomed all the way out, only the group of the selected term stays unfolded.
            const alert = site.model.terms.find((t) => t.id === "tracking/misdirection-alert")!;
            await page.waitForFunction(
              (kept) => document.querySelectorAll(".model-world .node").length === kept,
              site.model.terms.filter((t) => t.context === alert.context && t.group === alert.group).length,
            );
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
          const original = await terrain.innerHTML();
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
          assert.ok((await terrain.innerHTML()) === original, "Restoring the context restores the same contours");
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
          await page.addInitScript(() => localStorage.setItem("clarity:map-graphics", "svg"));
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
          await tipped(page, "Hide Tracking on map").click();
          await page.locator(".info-panel").waitFor({ state: "hidden" });
          await routes.first().waitFor({ state: "detached" });
          assert.ok(await box.evaluate((el) => el.hasAttribute("inert")));
          assert.ok(await term.isVisible());
          assert.deepEqual(await centre(), position);
          assert.deepEqual(await shapes(), original);
          assert.ok(await term.evaluate((el) => !el.closest("a") && getComputedStyle(el).pointerEvents === "none"));
          assert.ok(await page.locator('[data-layer="tracking"] .tree-name').isDisabled());
          assert.equal(await page.locator(".node.focus,.active-plot,.context-border.selected").count(), 0);
          await tipped(page, "Map preferences", { exact: true }).click();
          await page.getByLabel("Bundled Relations").uncheck();
          await pick(page, "Level of detail", "groups");
          await term.waitFor({ state: "detached" });
          assert.deepEqual(await shapes(), original);
          assert.equal(await routes.count(), 0);
          await pick(page, "Level of detail", "domain");
          await box.locator(".context-heading.central").waitFor();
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
          await tipped(page, "View Expectations details").click();
          await page.locator(".area-details").waitFor();
          await page.keyboard.press("Escape");
          await page.locator(".info-panel").waitFor({ state: "hidden" });
          assert.equal(await view.locator(".terrace.selected").count(), 0);
        }));
      test("the panel opens the same way for a bounded context, a group, a term and a Relation", () =>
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
          assert.equal(await kind.textContent(), "Relation");
          assert.deepEqual((await parts()).slice(0, 2), term.slice(0, 2));
          await heading.locator(".locate-selected.in-context").first().click();
          await page.locator(".info-body h1.context-title").waitFor();
          assert.equal(await kind.textContent(), "Bounded context");
          assert.deepEqual((await parts()).slice(0, 2), term.slice(0, 2));
          await page.locator(".info-body button.area-row").first().click();
          await page.locator(".info-body h1.group-title").waitFor();
          assert.equal(await kind.textContent(), "Group");
          assert.deepEqual((await parts()).slice(0, 2), term.slice(0, 2));
          assert.equal(await heading.locator('.selection-top [data-tip="Copy link to selection"]').count(), 1);
        }));
      test("a Relation shows which way it runs, and moves that way while it is pointed at", () =>
        withPage({ viewport: { width: 1440, height: 900 }, reducedMotion: "no-preference" }, async (watched) => {
          const { page } = watched;
          await watched.show(reviewHash + "&panel=term", ".node.focus");
          // The head of each Relation that is not shared touches the Term it points at.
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
          await edge.locator(".edge-reach").hover({ force: true });
          const flow = edge.locator(".edge-flow");
          await flow.waitFor({ state: "attached" });
          const offset = (): Promise<number> =>
            flow.evaluate((el) => parseFloat(getComputedStyle(el).strokeDashoffset));
          const first = await offset();
          await page.waitForTimeout(120);
          assert.notEqual(await offset(), first, "the Relation does not move along its path");
          await page.mouse.move(2, 2);
          await flow.waitFor({ state: "detached" });
        }));
      test("a Relation is selected from its path or its label, and showing a panel keeps the camera", () =>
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
              if (!(edge instanceof SVGGElement)) throw new Error("The Relation is not drawn");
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
          assert.notEqual(await camera(), position, "Selecting a Relation fits its endpoints");
          const framed = await camera();
          await page.keyboard.press("[");
          assert.equal(await camera(), framed, "A Relation has no level to frame");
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
          // Only the Relations of the Selection, then none of them.
          await tipped(page, "Map preferences").click();
          await pick(page, "Edges", "selected");
          assert.ok(
            (await page.locator(".edge.direct").first().isVisible()) &&
              !(await page.locator(".highway").first().isVisible()),
          );
          await pick(page, "Edges", "none");
          assert.equal(await page.locator(".edge:visible").count(), 0);
        }));
      test("fade and zoom keep terms centred and leave the route geometry fixed", () =>
        withPage({ viewport: { width: 1440, height: 900 }, reducedMotion: "no-preference" }, async (watched) => {
          const { page } = watched;
          await watched.show(reviewHash, ".node.focus");
          const choice = page.getByLabel("Fold animation");
          for (const style of ["fade", "zoom"]) {
            await tipped(page, "Map preferences", { exact: true }).click();
            await choice.selectOption(style);
            await tipped(page, "Map preferences", { exact: true }).click();
            for (const action of ["Collapse", "Expand"]) {
              await tipped(page, action + " Expectations group", { exact: true }).dispatchEvent("click");
              await page.waitForFunction(() => document.querySelector(".node.focus")?.getAnimations().length);
              const frames = await page.locator(".node.focus").evaluate((node) => {
                const path = document.querySelector<SVGPathElement>(
                  '.edge[data-to="tracking/misdirection-alert"] path',
                )!;
                const [effect] = node.getAnimations();
                function sample(ratio: number) {
                  effect.pause();
                  effect.currentTime = Number(effect.effect!.getTiming().duration) * ratio;
                  const r = node.getBoundingClientRect();
                  return {
                    x: r.x + r.width / 2,
                    y: r.y + r.height / 2,
                    width: r.width,
                    opacity: Number(getComputedStyle(node).opacity),
                  };
                }
                const ends = [sample(0), sample(0.999)];
                effect.finish();
                return { ends, paths: path.getAnimations().length };
              });
              const [open, folded] = action === "Collapse" ? frames.ends : frames.ends.toReversed();
              assert.equal(frames.paths, 0);
              assert.ok(Math.hypot(open.x - folded.x, open.y - folded.y) < 0.1);
              assert.ok(open.opacity > 0.95 && folded.opacity < 0.05);
              assert.ok(Math.abs(folded.width / open.width - (style === "zoom" ? 0.64 : 1)) < 0.01);
              await page.locator(".model-world:not(.folding)").waitFor();
            }
            await page.reload();
            await page.locator(".node.focus").waitFor();
            assert.equal(await choice.inputValue(), style);
          }
        }));

      test("terms settle before each Relation is drawn from its start to its destination", () =>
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
                    .querySelector<HTMLButtonElement>('.map-fold[data-tip="' + input.action + " " + input.label + '"]')!
                    .click();
                  for (let frame = 0; frame < 100; frame++) {
                    await new Promise(requestAnimationFrame);
                    const node = document.querySelector(".node.focus");
                    const path = document.querySelector<SVGPathElement>(
                      '.edge[data-to="tracking/misdirection-alert"] path',
                    );
                    if (!node?.getAnimations().length || !path?.getAnimations().length) continue;
                    const animations = [...node.getAnimations(), ...path.getAnimations()];
                    const nodeTime = node.getAnimations()[0].effect!.getTiming();
                    const pathTime = path.getAnimations()[0].effect!.getTiming();
                    const startDrawing = pathTime.delay!;
                    const finishDrawing = startDrawing + Number(pathTime.duration);
                    const sample = (ratio: number) => {
                      for (const a of animations) {
                        a.pause();
                        a.currentTime = finishDrawing * ratio;
                      }
                      const r = node.getBoundingClientRect();
                      return {
                        distance: Math.hypot(
                          r.x + r.width / 2 - plot.x - plot.width / 2,
                          r.y + r.height / 2 - plot.y - plot.height / 2,
                        ),
                        // A path is drawn out from one end, and taken back the same way.
                        length: path.getTotalLength() - parseFloat(getComputedStyle(path).strokeDashoffset),
                      };
                    };
                    const start = sample(0);
                    const settled = sample(Number(nodeTime.duration) / finishDrawing);
                    const middle = sample((startDrawing + Number(pathTime.duration) / 2) / finishDrawing);
                    const end = sample(0.999);
                    for (const a of animations) a.finish();
                    return {
                      open: input.action === "Collapse" ? start : end,
                      closed: input.action === "Collapse" ? end : start,
                      settled,
                      middle,
                    };
                  }
                  throw new Error("No simultaneous node and path animations");
                },
                { label, region, action },
              );
              const { open, closed, settled, middle } = result;
              if (action === "Expand") {
                assert.ok(
                  Math.abs(settled.distance - open.distance) < 0.1 && settled.length < 0.1,
                  JSON.stringify(result),
                );
                assert.ok(middle.length > 0 && middle.length < open.length, JSON.stringify(result));
              }
              assert.ok(closed.distance < 2 && open.distance > 10, JSON.stringify(result));
              assert.ok(closed.length < 2 && open.length > 10, JSON.stringify(result));
              await tipped(page, (action === "Collapse" ? "Expand " : "Collapse ") + label, { exact: true }).waitFor();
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
