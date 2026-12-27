import assert from "node:assert/strict";
import { test } from "node:test";
import { chromium } from "playwright";
import { fixture, openPage } from "./harness.ts";

test("a context's page has its Architecture, Documents and Decision Records, and each can be read", async (suite) => {
  const model = fixture();
  suite.after(() => model.remove());
  const site = await model.serve();
  suite.after(() => site.stop());
  const browser = await chromium.launch();
  suite.after(() => browser.close());
  const watched = await openPage(browser, site, { viewport: { width: 1280, height: 900 } });
  const { page } = watched;
  const [first, second] = site.model.contexts;
  const dir = first.id;
  const tab = (name: string) => page.getByRole("tab", { name, exact: true });

  // Before there is anything to show, the page says how to add it.
  await watched.show(`#/context/${first.id}`, ".view.context");
  await tab("Architecture").click();
  await page.getByText("There is no Module Map yet").waitFor();
  await page.getByText("There is no Architecture Model yet").waitFor();
  await tab("Documents").click();
  await page.getByText("clarity.toml", { exact: false }).first().waitFor();

  // Writing the files redraws the page that is open.
  const numbered = (n: number) => String(n).padStart(4, "0");
  model.write({
    [`${dir}/WHY.md`]: [
      "# Why it is so",
      "",
      `See [the first](/docs/adr/0001-choice.md), ADR 0002 and [the words](GLOSSARY.md).`,
      '<img src="x" onerror="window.broken = true">',
      "[Never](javascript:window.broken=true) and [elsewhere](https://example.com/).",
      "",
      ...["One", "Two", "Three"].flatMap((name) => [`## ${name}`, "", "Words. ".repeat(900), ""]),
    ].join("\n"),
    ...Object.fromEntries(
      Array.from({ length: 10 }, (_, i) => [
        `docs/adr/${numbered(i + 1)}-choice.md`,
        `---\nstatus: ${i ? "accepted" : "superseded"}\ncontexts: [${i < 9 ? first.id : second.id}]\nmodules: [src/one]\n---\n# Choice ${i + 1}\n\nSo it was.\n`,
      ]),
    ),
    "src/one/a.ts": "export class A {}\n",
    "MODULE-MAP.md": `- [One](src/one) for **${first.name}**: The first.\n- [Two](src/one/two) for **${second.name}**\n`,
  });
  const records = page.locator(".decision-list li");
  await records.first().waitFor();
  assert.equal(await records.count(), 9);
  assert.match(await records.first().innerText(), /^0009\s+Choice 9$/);
  assert.match((await records.last().getAttribute("class"))!, /\bpast\b/);
  await page.getByLabel("Find a Decision Record").fill("superseded");
  await page.getByText("1 of 9").waitFor();

  // A Module says what is written about it.
  await tab("Architecture").click();
  await page.locator("summary").getByText("One", { exact: true }).click();
  await page.locator(".matrix-detail").getByRole("link", { name: "Choice 10" }).waitFor();
  assert.equal(await page.locator(".matrix-detail summary").count(), 1);

  await tab("Documents").click();
  await page.getByRole("link", { name: "Why it is so" }).click();
  const body = page.locator(".document-body");
  await body.waitFor();
  assert.equal(await page.getByRole("heading", { level: 1 }).innerText(), "Why it is so");
  assert.equal(await body.getByRole("link", { name: "the words" }).getAttribute("href"), `#/context/${first.id}`);
  assert.equal(await body.getByRole("link", { name: "elsewhere" }).getAttribute("rel"), "noreferrer");
  assert.equal(await body.getByRole("link", { name: "Never" }).count(), 0);
  assert.equal(await body.locator("img").count(), 0);
  assert.equal(await page.evaluate(() => "broken" in window), false);

  // A heading can be gone to, and linked to.
  await page.getByRole("navigation", { name: "On this page" }).getByRole("link", { name: "Three" }).click();
  await page.waitForFunction(() => {
    const at = document.getElementById("doc-three")!.getBoundingClientRect().top;
    return at >= 0 && at < innerHeight;
  });
  await body.getByRole("link", { name: "ADR 0002" }).click();
  await page.getByRole("heading", { name: "Choice 2", level: 1 }).waitFor();

  // Everything together, with what clarity.toml has wrong.
  await page.locator("nav").getByRole("link", { name: "Documents", exact: true }).click();
  await page.waitForFunction(() => document.querySelectorAll(".decision-list li").length === 10);
  model.write({ "clarity.toml": "[decision]\n" });
  await page.getByText("unknown-setting").waitFor();
  assert.deepEqual(watched.problems, []);

  // An old link says that the file is gone. The browser reports the refusal, which is right.
  await page.evaluate(() => (location.hash = "#/document/docs/none.md"));
  await page.getByRole("heading", { name: "No such Document" }).waitFor();
});
