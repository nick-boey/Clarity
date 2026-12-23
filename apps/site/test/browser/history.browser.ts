// The History as the Site shows it, for the cases that Clarity's own repository does not hold:
// changes not yet committed, an Unreadable Revision, and a model that is in no Git repository.

import assert from "node:assert/strict";
import { largeModel } from "../../../../scripts/large-model.ts";
import { readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { chromium } from "playwright";
import type { Browser } from "playwright";
import { fixture, openPage, termHash, startSite } from "./harness.ts";
import type { Fixture, RunningSite, Watched } from "./harness.ts";

let browser: Browser;
before(async () => {
  browser = await chromium.launch();
});
after(() => browser.close());

const ROUTING = "routing/GLOSSARY.md";
const TRACKING = "tracking/GLOSSARY.md";
const DWELL_TIME = /^\*\*Dwell Time\*\*: .*$/m;

describe("the History of a model with commits and changes not yet committed", () => {
  let model: Fixture;
  let site: RunningSite;
  let watched: Watched;
  before(async () => {
    model = fixture({ git: true });
    const tracking = readFileSync(join(model.dir, TRACKING), "utf8");
    assert.match(tracking, DWELL_TIME);
    const redefined = tracking.replace(DWELL_TIME, "**Dwell Time**: How long a **Cargo** has waited **In Port**.");
    model.commit("Add the model");
    // The map still lists the glossary, so the Translator cannot read this commit in full.
    model.commit("Lose the Tracking glossary", { [TRACKING]: null });
    model.commit("Put the glossary back, and say what Dwell Time is", { [TRACKING]: redefined });
    // Left in the Working Copy, and not committed.
    model.write({
      [TRACKING]: redefined.replace(
        DWELL_TIME,
        "$&\n- _Kind_: value\n\n**Quay Time**: How long a **Cargo** has stood on the quay.",
      ),
    });
    site = await model.serve();
    watched = await openPage(browser, site);
  });
  after(async () => {
    await watched?.close();
    await site?.stop();
    model?.remove();
  });

  test("the History page counts the Revisions and marks the Unreadable one", async () => {
    const { page } = watched;
    await watched.show("#/history", ".view.history .revision");
    assert.equal(await page.locator(".view.history .lede").innerText(), "3 Revisions on main, 1 of them Unreadable.");
    const unreadable = page.locator(".revision.unreadable");
    assert.equal(await unreadable.count(), 1);
    assert.doesNotMatch(await unreadable.innerText(), /Lose the Tracking glossary/);
    assert.equal(await unreadable.locator(".badge").innerText(), "Unreadable");
    // It says why, and names the file.
    assert.match(await unreadable.locator(".rule-help").innerText(), /tracking\/GLOSSARY\.md/);
    // What changed across it is told at the next commit that reads.
    const next = page.locator(".revision:not(.unreadable):not(.uncommitted)").first();
    assert.doesNotMatch(await next.innerText(), /Put the glossary back/);
    assert.match(await next.innerText(), /Dwell Time/);
    await next.locator(".commit-details summary").press("Enter");
    await next.locator(".revision-meta").waitFor();
    assert.match(await next.innerText(), /Put the glossary back/);
    assert.match(await next.locator(".revision-meta").innerText(), /Ada/);
    assert.match(await next.locator(".commit").innerText(), /^[0-9a-f]{7}$/);
    await unreadable.locator(".commit-details summary").click();
    await unreadable.locator(".revision-meta").waitFor();
    assert.match(await unreadable.innerText(), /Lose the Tracking glossary/);
    assert.ok(await next.locator(".revision-meta").isVisible());
    await next.locator(".commit-details summary").press("Space");
    assert.ok(await next.locator(".revision-meta").isHidden());
  });

  test("the History page shows what is not yet committed", async () => {
    const { page } = watched;
    await watched.show("#/history", ".view.history .revision.uncommitted");
    const section = page.locator(".view.history section", { hasText: "Not yet committed" }).first();
    assert.match(await section.locator("h2").innerText(), /^Not yet committed\s+1$/);
    assert.match(await section.locator(".revision.uncommitted").innerText(), /Quay Time/);
    assert.equal(await section.locator(".commit-details").count(), 0);
  });

  test("a term's Timeline tells its changes, and marks the one not yet committed", async () => {
    const { page } = watched;
    await watched.show(`${termHash("tracking/dwell-time")}?at=timeline`, ".view.term .reading-list.timeline");
    const changes = page.locator(".reading-list.timeline > li");
    assert.equal(await changes.count(), 2);
    // Each says who made it.
    for (const text of await changes.allInnerTexts()) assert.match(text, /Ada/);

    await watched.show(termHash("tracking/quay-time"), ".view.term .reading-list.timeline");
    assert.equal(await page.locator(".reading-list.timeline .badge.uncommitted").innerText(), "not yet committed");
    await watched.check("at the end");
  });
});

describe("the Open Questions of a model with commits", () => {
  let model: Fixture;
  let site: RunningSite;
  let watched: Watched;
  before(async () => {
    model = fixture({ git: true });
    const routing = readFileSync(join(model.dir, ROUTING), "utf8");
    const asking = (...questions: string[]): string =>
      routing.replace("\n## From other contexts", `\n## Open questions\n\n${questions.join("\n")}\n$&`);
    const kept = "- **Leg** -> **Itinerary**: whether a **Leg** outlives its ship.";
    model.commit("Add the model");
    model.commit("Ask", { [ROUTING]: asking(kept, "- **Itinerary**: who may change one.") });
    model.commit("Answer one", { [ROUTING]: asking(kept) });
    site = await model.serve();
    watched = await openPage(browser, site);
  });
  after(async () => {
    await watched?.close();
    await site?.stop();
    model?.remove();
  });

  test("each term a question mentions shows it, and its Timeline tells when it was asked and settled", async () => {
    const { page } = watched;
    const questions = page.locator(".view.term .term-questions .open-questions > li");
    const told = page.locator(".reading-list.timeline > li", { hasText: /Question (asked|settled)/ });
    await watched.show(`${termHash("routing/itinerary")}?at=timeline`, ".view.term .reading-list.timeline");
    assert.equal(await questions.count(), 1);
    assert.match(await questions.innerText(), /whether a Leg outlives its ship/);
    assert.equal(await told.count(), 3);
    assert.match(await told.first().innerText(), /Question settled: "Itinerary: who may change one\."/);
    // The other term it mentions tells the same question, and links back.
    await watched.show(`${termHash("routing/leg")}?at=timeline`, ".view.term .reading-list.timeline");
    assert.equal(await questions.count(), 1);
    assert.equal(await questions.locator("a.term-link", { hasText: "Itinerary" }).count(), 1);
    assert.equal(await told.count(), 1);
    await watched.check("on a term");
  });

  test("the Review page and the context list what is open", async () => {
    const { page } = watched;
    await watched.show("#/review?category=Open%20questions", ".view.review .open-questions");
    assert.equal(await page.locator(".view.review .open-questions > li").count(), 1);
    await watched.show("#/context/routing", ".view.context .context-questions");
    assert.equal(await page.locator(".view.context .open-questions > li").count(), 1);
    await watched.check("at the end");
  });
});

describe("the Site on a model that is in no Git repository", () => {
  let model: Fixture;
  let site: RunningSite;
  let watched: Watched;
  before(async () => {
    model = fixture();
    site = await model.serve();
    watched = await openPage(browser, site);
  });
  after(async () => {
    await watched?.close();
    await site?.stop();
    model?.remove();
  });

  test("the History page says there is no History, and why", async () => {
    await watched.show("#/history", ".view.history .lede");
    const said = await watched.page.locator(".view.history .lede").innerText();
    assert.match(said, /History is read from Git commits/);
    assert.match(said, /is not inside a Git repository/);
    assert.equal(await watched.page.locator(".view.history .revision").count(), 0);
  });

  test("every other page draws, and a term has no Timeline", async () => {
    const { page } = watched;
    for (const [hash, selector] of [
      ["#/", ".explore .map-heading"],
      ["#/overview", ".view.overview"],
      ["#/context/tracking", ".view.context"],
      ["#/review", ".view.review"],
      ["#/verbs", ".view.verbs"],
      ["#/search?q=cargo", ".view.search-view .result"],
      [termHash("tracking/dwell-time"), ".view.term"],
    ]) {
      await watched.show(hash, selector);
    }
    assert.equal(await page.locator("#timeline").count(), 0);
    await watched.check("at the end");
  });
});

test("a reader can open all 500 Revisions, a large Revision and a long Timeline", async (t) => {
  const dir = largeModel(500);
  t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 4 }));
  const site = await startSite(dir);
  try {
    const watched = await openPage(browser, site);
    const { page } = watched;
    try {
      assert.equal(site.model.terms.length, 705);
      await watched.show("#/history", ".revision");
      const track = page.locator(".history .time-track");
      const from = page.getByLabel("From", { exact: true });
      const to = page.getByLabel("To", { exact: true });
      await page.waitForFunction(() => (document.querySelector(".history .time-track")?.scrollLeft ?? 0) > 0);
      assert.equal(await page.locator(".revision").count(), 30);
      assert.equal(await to.inputValue(), "2025-05-15");
      await track.focus();
      await page.keyboard.press("ArrowLeft");
      assert.equal(await to.inputValue(), "2025-05-14");
      await track.evaluate((el) => {
        el.scrollLeft = 0;
      });
      await page.waitForFunction(
        () => document.querySelector<HTMLInputElement>('.history input[aria-label="From"]')?.value === "2024-01-02",
      );
      await to.fill("2024-01-04");
      assert.equal(await page.locator(".revision").count(), 3);
      const pick = async (label: string, value: string) => {
        const control = page.locator(`.history [data-picker="${label}"]`);
        await control.locator(".picker-button").click();
        await control.locator(`[role=option][data-value="${value}"]`).click();
      };
      await pick("Bounded Context", "orders");
      await pick("Group", "orders/Completion");
      await page.locator('[data-picker="Term"] .picker-button').click();
      await page.getByRole("searchbox", { name: "Find a Term", exact: true }).fill("expiry");
      await page.getByRole("option", { name: "Order Expiry", exact: true }).click();
      assert.equal(await page.locator(".revision").count(), 3);
      assert.doesNotMatch(await page.locator(".history-results").innerText(), /Picking Slip/);
      assert.match(await page.locator(".history-results").innerText(), /Order Expiry/);
      await page.locator(".reset-filters").click();
      await pick("Term", "picking/picking-slip");
      assert.match(await page.locator(".history-results").innerText(), /Order Slip/);
      assert.doesNotMatch(await page.locator(".history-results").innerText(), /Set order expiry/);
      const moved = page.locator(".revision").first();
      assert.match(await moved.innerText(), /Picking Slip was moved/);
      assert.match((await page.locator(".time-point").last().getAttribute("aria-label")) ?? "", /Picking Slip/);
      await moved.locator(".commit-details summary").click();
      await moved.locator(".revision-meta").waitFor();
      assert.match(await moved.innerText(), /Set order expiry/);
      await page.locator(".reset-filters").click();
      await page.locator(".history .time-point").first().click();
      assert.equal(await from.inputValue(), await to.inputValue());
      await page.getByRole("button", { name: "All dates" }).click();
      assert.equal(await page.locator(".revision").count(), 50);
      await page.getByRole("link", { name: "Show all 500 Revisions" }).click();
      const oldest = page.locator(".revision").nth(499);
      await oldest.waitFor();
      assert.equal(await page.locator(".revision.unreadable").count(), 2);
      const summary = oldest.locator(".all-changes > summary");
      await summary.click();
      await oldest.locator(".change").first().waitFor();
      await summary.click();
      assert.ok(await oldest.locator(".change").first().isHidden());
      await watched.show("#/term/orders/order-expiry", ".comparison");
      assert.equal(await page.locator(".comparison ins").innerText(), "500");
      assert.ok(await page.locator("#source summary").isVisible());
      const recent = page.locator(".timeline > li");
      assert.equal(await recent.count(), 5);
      assert.equal(await recent.first().locator("time").innerText(), "2025-05-15");
      assert.equal(await recent.last().locator("time").innerText(), "2025-05-11");
      await page.getByRole("link", { name: "View History for Order Expiry" }).click();
      await page.locator(".history .revision").first().waitFor();
      assert.equal(await page.locator('[data-picker="Term"]').getAttribute("data-value"), "orders/order-expiry");
      assert.equal(await from.inputValue(), "2024-01-02");
      assert.equal(await page.locator(".revision").count(), 50);
      await watched.show("#/term/picking/picking-slip?at=timeline", ".timeline");
      await page.getByRole("link", { name: "View History for Picking Slip" }).click();
      await page.locator(".history .revision").first().waitFor();
      assert.equal(await page.locator(".revision").count(), 3);
      assert.match(await page.locator(".history-results").innerText(), /Order Slip/);
      await watched.show("#/verbs", ".verb[open] .sentence");
      assert.ok((await page.locator(".verb[open] .sentence").count()) > 400);
      await page.getByRole("searchbox", { name: "Search Verbs" }).fill("requires");
      assert.equal(await page.locator(".verb").count(), 1);
      assert.match(
        await page.locator(".verb .sentence").innerText(),
        /Pick Owner requires Missing Authorisation \(unresolved\)/,
      );
      await watched.check("large model");
    } finally {
      await watched.close();
    }
  } finally {
    await site.stop();
  }
});
