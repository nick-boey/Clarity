import assert from "node:assert/strict";
import { test } from "node:test";
import { chromium } from "playwright";
import { fixture, openPage } from "./harness.ts";

/** A LikeC4 that hands over what lies in model.c4, which is JSON here and not LikeC4's own language. */
const LIKEC4 = `
import { readFileSync, writeFileSync } from "node:fs";
const [command, ...args] = process.argv.slice(2);
if (command === "export") writeFileSync(args[args.indexOf("-o") + 1], readFileSync("model.c4", "utf8"));
else console.log(JSON.stringify({ valid: true, errors: [] }));
`;

const element = (id: string, title: string, tag: string, metadata?: Record<string, string>) => ({
  id,
  title,
  kind: "box",
  tags: [tag],
  metadata,
});
const node = (id: string, title: string, parent: string | null = null, modelRef: string | null = id) => ({
  id,
  title,
  parent,
  ...(modelRef ? { modelRef } : {}),
});
const written = (title: string): string =>
  JSON.stringify({
    projectId: "shop",
    elements: {
      clerk: element("clerk", "Clerk", "person"),
      shop: element("shop", "Shop", "system"),
      "shop.api": element("shop.api", "Shop server", "container"),
      "shop.api.one": element("shop.api.one", "First part", "component", { module: "src/one" }),
      "shop.api.two": element("shop.api.two", "Second part", "component", { module: "src/two" }),
    },
    relations: { r: { title: "Asks", source: { model: "clerk" }, target: { model: "shop.api.two" } } },
    views: {
      index: {
        id: "index",
        _type: "element",
        title,
        nodes: [node("clerk", "Clerk"), node("shop", "Shop")],
        edges: [{ id: "e", source: "clerk", target: "shop", label: "Asks", relations: ["r"] }],
      },
      parts: {
        id: "parts",
        _type: "element",
        title: "Parts",
        nodes: [
          node("clerk", "Clerk"),
          node("shop.api", "Shop server"),
          node("shop.api.one", "First part", "shop.api"),
          node("shop.api.two", "Second part", "shop.api"),
        ],
        edges: [{ id: "e", source: "clerk", target: "shop.api.two", label: "Asks", relations: ["r"] }],
      },
      asking: {
        id: "asking",
        _type: "dynamic",
        title: "Asking",
        nodes: [node("clerk", "Clerk"), node("shop.api.two", "Second part")],
        edges: [
          { id: "step-01", source: "clerk", target: "shop.api.two", label: "Asks for it" },
          { id: "step-02", source: "shop.api.two", target: "clerk", label: "Gives it", dir: "back" },
        ],
      },
      live: {
        id: "live",
        _type: "deployment",
        title: "Live",
        nodes: [node("prod", "Production", null, null), node("prod.api", "Shop server", "prod", "shop.api")],
        edges: [],
      },
    },
  });

test("the Architecture Views draw each kind of Diagram and carry the Selection between them", async (suite) => {
  const model = fixture();
  suite.after(() => model.remove());
  const site = await model.serve();
  suite.after(() => site.stop());
  const browser = await chromium.launch();
  suite.after(() => browser.close());
  const watched = await openPage(browser, site, { viewport: { width: 1280, height: 900 } });
  const { page } = watched;
  const [first, second] = site.model.contexts;
  const drawn = page.locator(".architecture-drawing");
  const box = (name: string) => drawn.locator(".item").filter({ hasText: name }).last();
  const tab = (name: string) => page.locator(".architecture-tabs").getByRole("link", { name });

  await watched.show("#/structure", ".architecture .lede");
  await page.getByText("There is no Architecture Model yet").waitFor();

  model.write({
    "src/one/a.ts": "export class A {}\n",
    "src/two/b.ts": "export class B {}\n",
    "MODULE-MAP.md": `- [One](src/one) for **${first.name}**\n- [Two](src/two) for **${second.name}**\n`,
    "node_modules/likec4/package.json": JSON.stringify({ bin: "likec4.mjs" }),
    "node_modules/likec4/likec4.mjs": LIKEC4,
    "model.c4": written("Overview"),
    "likec4.config.json": "{}",
  });
  // Without a choice, the Diagram that LikeC4 calls the index.
  await drawn.locator(".name").getByText("Shop", { exact: true }).waitFor();
  assert.equal(await page.getByLabel("Diagram", { exact: true }).inputValue(), "index");

  // A context leads to the Diagram that shows the Module built for it.
  await page.getByLabel("Bounded Context", { exact: true }).selectOption(second.id);
  await drawn.locator(".item.on .name").getByText("Second part", { exact: true }).waitFor();
  assert.equal(await page.getByLabel("Diagram", { exact: true }).inputValue(), "parts");
  assert.match((await box("First part").getAttribute("class"))!, /\bdim\b/);
  assert.doesNotMatch((await box("Clerk").getAttribute("class"))!, /\bdim\b/);
  await page.getByLabel("Only its connections").check();
  await box("First part").waitFor({ state: "detached" });
  await box("Clerk").waitFor();

  // It stays chosen in the next Diagram, where the server is what holds it.
  await tab("Deployment").click();
  await drawn.locator(".item.on .name").getByText("Shop server", { exact: true }).waitFor();
  await drawn.locator(".heading .name").getByText("Production", { exact: true }).waitFor();
  await tab("Sequence").click();
  await drawn.locator("text").getByText("1. Asks for it").waitFor();
  assert.equal(await drawn.locator(".step.reply").count(), 1);

  await drawn.getByRole("link", { name: /^Second part/ }).click();
  const detail = page.locator(".element-detail");
  await detail.getByRole("link", { name: "Two", exact: true }).waitFor();
  assert.equal(
    await detail.getByRole("link", { name: second.name, exact: true }).getAttribute("href"),
    `#/context/${second.id}`,
  );
  await detail.getByRole("link", { name: "Parts", exact: true }).click();
  await page.getByRole("heading", { name: "Structure", level: 1 }).waitFor();
  await drawn.locator('a[aria-current="true"] .name').getByText("Second part", { exact: true }).waitFor();

  await page.getByRole("button", { name: "Larger" }).click();
  await page.locator(".zoom output").getByText("125%").waitFor();

  // Writing the Architecture Model redraws the page that is open.
  await watched.show("#/structure", ".architecture-drawing");
  model.write({ "model.c4": written("Overview, again") });
  await page.locator("option").getByText("Overview, again").waitFor({ state: "attached" });
  assert.deepEqual(watched.problems, []);
});
