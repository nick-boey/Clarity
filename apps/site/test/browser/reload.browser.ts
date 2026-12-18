// Live reload: the Site redraws the page that is open when a file of the model changes.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { chromium } from "playwright";
import type { Browser } from "playwright";
import { fixture, openPage, termHash } from "./harness.ts";
import type { Fixture, RunningSite, Watched } from "./harness.ts";

const TRACKING = "tracking/GLOSSARY.md";
const DWELL_TIME = /^\*\*Dwell Time\*\*: .*$/m;

let browser: Browser;
let model: Fixture;
let site: RunningSite;
let watched: Watched;
before(async () => {
  browser = await chromium.launch();
  model = fixture();
  site = await model.serve();
  watched = await openPage(browser, site);
});
after(async () => {
  await watched?.close();
  await site?.stop();
  model?.remove();
  await browser?.close();
});

test("editing a glossary file changes the page that is open, without loading it again", async () => {
  const { page } = watched;
  const definition = page.locator(".view.term .definition.lede");
  await watched.show(termHash("tracking/dwell-time"), ".view.term");
  assert.match(await definition.innerText(), /^How long a Cargo has been In Port/);
  // A mark on the window that a fresh load of the page would lose.
  await page.evaluate(() => Object.assign(window, { sameLoad: true }));

  const original = readFileSync(join(model.dir, TRACKING), "utf8");
  model.write({ [TRACKING]: original.replace(DWELL_TIME, "**Dwell Time**: The days a **Cargo** waits on the quay.") });
  await page.waitForFunction(
    () => document.querySelector(".view.term .definition.lede")?.textContent === "The days a Cargo waits on the quay.",
  );

  // Many editors save by writing another file and renaming it over the first.
  model.saveByRename(
    TRACKING,
    original.replace(DWELL_TIME, "**Dwell Time**: The hours a **Cargo** waits on the quay.\n- _Avoid_: Quay Time"),
  );
  await page.waitForFunction(
    () => document.querySelector(".view.term .definition.lede")?.textContent === "The hours a Cargo waits on the quay.",
  );
  assert.match(await page.locator(".view.term").innerText(), /Quay Time/);

  assert.equal(await page.evaluate(() => "sameLoad" in window), true, "the page was loaded again");
  assert.equal(page.url(), `${site.url}${termHash("tracking/dwell-time")}`);
  await watched.check("after two edits");
});

test("a live edit keeps the term reached from a proposal selected on the map", async () => {
  const { page } = watched;
  await watched.show("#/explore?term=tracking/misdirection-alert&why=Review+the+alert", ".node.focus");
  await page.keyboard.press("/");
  await page.locator(".explore-search").fill("Dwell Time");
  await page.locator(".context-tree").getByRole("link", { name: "Dwell Time", exact: true }).click();
  await page.locator('.node.focus[data-node="tracking/dwell-time"]').waitFor();
  const original = readFileSync(join(model.dir, TRACKING), "utf8");
  model.write({ [TRACKING]: original.replace(DWELL_TIME, "**Dwell Time**: Time alongside the quay.") });
  await page.waitForFunction(
    () => document.querySelector(".info-body .definition")?.textContent === "Time alongside the quay.",
  );
  assert.equal(await page.locator(".node.focus").getAttribute("data-node"), "tracking/dwell-time");
  assert.doesNotMatch(await page.locator(".info-body").innerText(), /Review the alert/);
  await watched.check("after a live edit on the map");
});

test("a file that cannot be read raises an alarm on the page, and mending it clears the alarm", async () => {
  const { page } = watched;
  await watched.show("#/context/tracking", ".view.context");
  const original = readFileSync(join(model.dir, TRACKING), "utf8");
  model.write({ [TRACKING]: null });
  await page.waitForSelector("#main .alarm");
  assert.match(await page.locator("#main .alarm").first().innerText(), /tracking\/GLOSSARY\.md/);
  model.write({ [TRACKING]: original });
  await page.waitForSelector("#main .alarm", { state: "detached" });
  await watched.show("#/context/tracking", ".view.context");
  await watched.check("after mending the file");
});
