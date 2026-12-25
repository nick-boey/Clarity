import assert from "node:assert/strict";
import { test } from "node:test";
import { chromium } from "playwright";
import { fixture, openPage } from "./harness.ts";

test("the Module Matrix sets Modules against contexts, keeps the Selection and follows its file", async (suite) => {
  const model = fixture();
  suite.after(() => model.remove());
  const site = await model.serve();
  suite.after(() => site.stop());
  const browser = await chromium.launch();
  suite.after(() => browser.close());
  const watched = await openPage(browser, site, { viewport: { width: 1280, height: 900 } });
  const { page } = watched;
  const [first, second] = site.model.contexts;
  const term = site.model.terms.find((t) => t.context === first.id && /^\w+ \w+$/.test(t.name))!;
  const type = term.name
    .split(" ")
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join("");

  await watched.show("#/modules", ".modules .lede");
  await page.getByText("There is no Module Map yet").waitFor();

  // Writing the file redraws the page that is open.
  model.write({
    "src/one/a.ts": `export class ${type} {}\n`,
    "MODULE-MAP.md": `- [One](src/one) for **${first.name}**, **${second.name}**: The first.\n`,
  });
  await page.locator("table.matrix").waitFor();
  await page.getByText("mixed-module").waitFor();

  await watched.show(`#/context/${first.id}`, ".view.context");
  await page.getByRole("link", { name: "Architecture", exact: true }).click();
  await page.locator("th.selected-column").getByText(first.name, { exact: true }).waitFor();
  await page.getByRole("link", { name: `One, ${first.name}: built for it, 1 term named by its types` }).click();
  await page.locator(".matrix-detail").getByText(`src/one/a.ts:1`).waitFor();
  await page.locator(".matrix-detail").getByRole("link", { name: term.name }).waitFor();
  assert.equal(await page.locator(".view-switch a").getAttribute("href"), `#/explore?context=${first.id}`);
  assert.deepEqual(watched.problems, []);
});
