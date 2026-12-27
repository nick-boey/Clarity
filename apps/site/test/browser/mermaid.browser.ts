import assert from "node:assert/strict";
import { test } from "node:test";
import axe from "axe-core";
import { chromium } from "playwright";
import { fixture, openPage } from "./harness.ts";

const block = (...lines: string[]): string => ["```mermaid", ...lines, "```", ""].join("\n");

test("Mermaid in a Document is drawn, and what cannot be drawn stays as text with the reason", async (suite) => {
  const model = fixture();
  suite.after(() => model.remove());
  model.write({
    "PLAIN.md": "# Plain\n\n```sh\nls\n```\n",
    "DRAWN.md": [
      "# Drawn",
      "",
      block(
        "flowchart LR",
        'A["Quay <img src=x onerror=window.broken=true>"] -->|loads| B[Ship]',
        'click A "javascript:window.broken=true"',
        'click B "https://example.com/ship"',
      ),
      block("flowchart LR", "A --> --> ]"),
      block("sequenceDiagram", "Clerk->>Port: Asks"),
      "## Before the end",
      "",
      "Words. ".repeat(3000),
    ].join("\n"),
  });
  const site = await model.serve();
  suite.after(() => site.stop());
  const browser = await chromium.launch();
  suite.after(() => browser.close());
  const watched = await openPage(browser, site, { viewport: { width: 1280, height: 700 }, colorScheme: "dark" });
  const { page } = watched;
  const asked: string[] = [];
  page.on("request", (request) => asked.push(new URL(request.url()).pathname));

  // What draws it is large, so a Document without Mermaid does not fetch it.
  await watched.show("#/document/PLAIN.md", ".document-body pre");
  assert.equal(asked.includes("/vendor/pele.js"), false);

  await watched.show("#/document/DRAWN.md?at=doc-before-the-end", ".mermaid-picture svg");
  assert.equal(asked.includes("/vendor/pele.js"), true);
  const pictures = page.locator(".mermaid-picture");
  assert.equal(await pictures.count(), 2);
  await pictures.first().getByText("Ship", { exact: true }).waitFor();
  await pictures.last().getByText("Asks", { exact: true }).waitFor();
  // The pictures push the heading down, and the page still opens at it.
  const top = await page.locator("#doc-before-the-end").evaluate((el) => el.getBoundingClientRect().top);
  assert.ok(top >= 0 && top < 350, `the heading is at ${top}`);

  const links = pictures.locator("a[href]");
  assert.deepEqual(await links.evaluateAll((all) => all.map((a) => [a.getAttribute("href"), a.getAttribute("rel")])), [
    ["https://example.com/ship", "noreferrer"],
  ]);
  assert.equal(await pictures.locator("img, script").count(), 0);
  assert.equal(await page.evaluate(() => "broken" in window), false);

  await page.getByText("This Mermaid could not be drawn.").waitFor();
  assert.equal(await page.locator(".document-body > pre").innerText(), "flowchart LR\nA --> --> ]");

  await page.addScriptTag({ content: axe.source });
  const broken = await page.evaluate(async () => {
    const { violations } = await window.axe.run("main");
    return violations.map((v) => [v.id, v.nodes.map((n) => n.target)]);
  });
  assert.deepEqual(broken, []);
  assert.deepEqual(watched.problems, []);
});
