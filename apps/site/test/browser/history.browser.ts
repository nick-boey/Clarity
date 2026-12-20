// The History as the Site shows it, for the cases that Clarity's own repository does not hold:
// changes not yet committed, an Unreadable Revision, and a model that is in no Git repository.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { chromium } from "playwright";
import type { Browser } from "playwright";
import { fixture, openPage, termHash } from "./harness.ts";
import type { Fixture, RunningSite, Watched } from "./harness.ts";

let browser: Browser;
before(async () => {
  browser = await chromium.launch();
});
after(() => browser.close());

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
    assert.match(await unreadable.innerText(), /Lose the Tracking glossary/);
    assert.equal(await unreadable.locator(".badge").innerText(), "Unreadable");
    // It says why, and names the file.
    assert.match(await unreadable.locator(".rule-help").innerText(), /tracking\/GLOSSARY\.md/);
    // What changed across it is told at the next commit that reads.
    const next = page.locator(".revision:not(.unreadable):not(.uncommitted)").first();
    assert.match(await next.innerText(), /Put the glossary back/);
    assert.match(await next.innerText(), /Dwell Time/);
  });

  test("the History page shows what is not yet committed", async () => {
    const { page } = watched;
    await watched.show("#/history", ".view.history .revision.uncommitted");
    const section = page.locator(".view.history section", { hasText: "Not yet committed" }).first();
    assert.match(await section.locator("h2").innerText(), /^Not yet committed\s+1$/);
    assert.match(await section.locator(".revision.uncommitted").innerText(), /Quay Time/);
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
