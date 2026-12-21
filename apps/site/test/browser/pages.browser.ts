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
        await page.locator(".explore-search").fill(term.name);
        await page.locator(".search-hits button").first().click();
        await page.locator(".explore-map .node.focus").waitFor();
        assert.equal(await page.locator(".info-body h1").first().textContent(), term.name);
        await page.locator('[data-tip="Review"]').click();
        assert.ok(await page.locator(".review-queue").isVisible());
        await page.locator('[data-tip="Details"]').click();
        assert.ok(await page.locator(".info-body .definition.lede").isVisible());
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
          assert.equal(await rows.count(), 43);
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
          assert.ok(await produces.locator(".claim-from").first().isVisible());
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
          assert.deepEqual(await produces.locator(".claim-from").allTextContents(), ["from Booking", "from Booking"]);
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
          await watched.show(contextHash("tracking"), "#language-panel .entries");
          const language = page.getByRole("tab", { name: "Language" });
          const neighbours = page.getByRole("tab", { name: "Neighbours" });
          assert.equal(await language.getAttribute("aria-selected"), "true");
          for (const tab of [language, neighbours]) {
            assert.ok(await tab.evaluate((el) => el.clientHeight < 2 * parseFloat(getComputedStyle(el).lineHeight)));
          }
          await page.getByRole("link", { name: "Sentences", exact: true }).press("Enter");
          const sentences = page.locator("#language-panel .group > .claims").first();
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
          assert.equal(await camera(), position, "Selecting a Relation leaves the map where it is");
          // Back and forward are with the rest of the navigation.
          await tipped(page.locator(".explore-nav"), "Previous selection").click();
          await page.locator(".relation-details").waitFor({ state: "detached" });
          assert.equal(await page.locator(".info-body h1").first().textContent(), "Misdirection Alert");
          const settled = await camera();
          await tipped(page, "Hide panel", { exact: true }).click();
          await tipped(page, "Collapse navigation", { exact: true }).click();
          await tipped(page.locator(".panel-rail"), "Details").click();
          assert.equal(await camera(), settled, "Showing and hiding panels keeps the camera");
          // Only the Relations of the Selection, then none of them.
          await pick(page, "Edges", "selected");
          assert.ok(
            (await page.locator(".edge.direct").first().isVisible()) &&
              !(await page.locator(".highway").first().isVisible()),
          );
          await pick(page, "Edges", "none");
          assert.equal(await page.locator(".edge:visible").count(), 0);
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
                        // A path is drawn out from one end, and taken back the same way.
                        length: path.getTotalLength() - parseFloat(getComputedStyle(path).strokeDashoffset),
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
