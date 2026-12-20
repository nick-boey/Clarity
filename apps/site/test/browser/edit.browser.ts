import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { fixture, openPage, termHash } from "./harness.ts";

test("Edit Mode writes the Working Copy from Page and Map and can undo and redo", async (suite) => {
  const model = fixture();
  suite.after(() => model.remove());
  const site = await model.serve();
  suite.after(() => site.stop());
  const browser = await chromium.launch();
  suite.after(() => browser.close());
  const watched = await openPage(browser, site, { viewport: { width: 1440, height: 940 } });
  const { page } = watched;
  const term = site.model.terms.find((t) => t.relations.some((r) => r.type === "verb"))!;
  const other = site.model.terms.find((t) => t.context === term.context && t !== term)!;
  const onDisk = () => readFileSync(join(model.dir, term.source!.file), "utf8");
  const before = onDisk();

  const press = (key: string) => page.keyboard.press(key);
  const waitSave = async (key: string) => {
    const [response] = await Promise.all([page.waitForResponse((r) => r.url().endsWith("/api/edit")), press(key)]);
    assert.ok(response.ok(), await response.text());
  };
  await watched.show(termHash(term.id), ".view.term");
  await press("e");
  const definition = page.getByRole("textbox", { name: "Definition", exact: true });
  await definition.click();
  await press("Control+a");
  await page.keyboard.type("Test the @" + other.name);
  await page.getByRole("option").first().waitFor();
  await press("Enter");
  await page.keyboard.type("again.");
  await waitSave("Escape");
  assert.ok(onDisk().includes("Test the **" + other.name + "** again."), onDisk().slice(0, 500));
  await waitSave("Control+z");
  assert.equal(onDisk(), before);
  await waitSave("Control+Shift+z");
  assert.ok(onDisk().includes("Test the **" + other.name + "** again."));
  await page
    .locator(".source-block")
    .getByText(/Test the/)
    .first()
    .waitFor();
  await press("c");
  await press("t");
  await page.getByLabel("Name", { exact: true }).fill("Sample Term");
  await page.locator("dialog .tiptap").fill("A proposal.");
  await waitSave("Enter");
  await page.locator("h1").getByText("Sample Term").waitFor();
  assert.ok(onDisk().includes("**Sample Term**: A proposal."));
  const field = page.getByRole("textbox", { name: "Term name" });
  await field.fill("Sample Terms");
  await press("End");
  await press("Backspace");
  assert.equal(await field.textContent(), "Sample Term");
  await field.fill("Renamed Sample");
  await waitSave("Escape");
  await page
    .locator(".source-block")
    .getByText(/Renamed from/)
    .first()
    .waitFor();
  assert.ok(onDisk().includes("**Renamed Sample**"));
  await press("Backspace");
  await page.getByRole("dialog").getByText("Delete", { exact: true }).click();
  await page.locator(".view.context").waitFor();
  assert.ok(!onDisk().includes("**Renamed Sample**"));
  await watched.show(
    "#/explore?" + new URLSearchParams({ term: term.id, panel: "term" }),
    ".explore .selection-heading",
  );
  await definition.click();
  await press("Control+a");
  await page.keyboard.type("Changed on the map.");
  await waitSave("Escape");
  assert.ok(onDisk().includes("Changed on the map."));
  await page.locator('.explore [data-tip="Findings"]').click();
  await page.locator(".explore .findings-panel").waitFor();
  await watched.check("edits");
});

test("create in a filtered folder, add a Group, then choose both ends of a Term Relationship on the Map", async (suite) => {
  const model = fixture();
  model.write({ "packages/shop/placeholder.txt": "example" });
  const site = await model.serve();
  const browser = await chromium.launch();
  suite.after(async () => {
    await browser.close();
    await site.stop();
    model.remove();
  });
  const watched = await openPage(browser, site, { viewport: { width: 1440, height: 950 }, reducedMotion: "reduce" });
  const { page } = watched;

  const press = (key: string) => page.keyboard.press(key);
  const dialog = page.getByRole("dialog");
  const save = async () => {
    const [response] = await Promise.all([
      page.waitForResponse((r) => r.url().endsWith("/api/edit")),
      dialog.locator("button.primary").click(),
    ]);
    assert.ok(response.ok(), await response.text());
  };
  await watched.show("#/overview", ".view.overview");
  await press("c");
  await press("c");
  await dialog.getByLabel("Name", { exact: true }).fill("Purchasing");
  await dialog.getByLabel("Filter folders").fill("shop");
  await dialog.getByRole("treeitem", { name: "shop", exact: true }).click();
  await save();
  await page.locator(".view.context h1").filter({ hasText: "Purchasing" }).waitFor();
  await page.locator(".page-modes .new-item").click();
  await press("g");
  await dialog.getByLabel("Name", { exact: true }).fill("Receipts");
  await save();
  await page.locator(".group-title").filter({ hasText: "Receipts" }).waitFor();
  const file = join(model.dir, "packages/shop/GLOSSARY.md");
  assert.match(readFileSync(file, "utf8"), /### Receipts/);
  for (const name of ["Order", "Product"]) {
    await press("c");
    await press("t");
    await dialog.getByLabel("Name", { exact: true }).fill(name);
    await dialog.getByLabel("Group").selectOption("Receipts");
    await dialog.locator(".tiptap").fill("A new " + name + ".");
    await save();
    await page.locator(".view.term h1").filter({ hasText: name }).waitFor();
  }
  await press("p");
  await page.locator(".explore .nodes .node.focus").waitFor();
  await press("c");
  await press("r");
  await page.locator(".map-pick").waitFor();
  for (const name of ["order", "product"]) {
    await page
      .locator('.explore-map .nodes a[href="#/term/purchasing/' + name + '"]')
      .first()
      .click();
  }
  await dialog.getByLabel("Verb").fill("contains");
  await dialog.getByLabel("Quantity").selectOption("one or more");
  await save();
  assert.match(readFileSync(file, "utf8"), /- _contains_: one or more \*\*Product\*\*/);
  await page.locator(".selection-heading h1").filter({ hasText: "Order" }).waitFor();
  await press("e");
  await page.locator(".edge-label.selectable.direct").filter({ hasText: "contains" }).first().click();
  await page.locator(".relation-details").waitFor();
  await press("e");
  await page.locator(".selection-heading h1 [data-selected-removal]").waitFor();
  await press("Backspace");
  await dialog.getByText("Cancel").click();
  await press("p");
  const verb = page.getByRole("textbox", { name: "Verb", exact: true });
  await verb.fill("includes");
  await press("Escape");
  await page
    .locator(".source-block")
    .getByText(/_includes_/)
    .first()
    .waitFor();
  assert.match(readFileSync(file, "utf8"), /_includes_: one or more/);
  await page.locator(".term-sentences .sentence").first().focus();
  await press("Delete");
  await dialog.getByRole("button", { name: "Delete", exact: true }).click();
  await page.locator(".term-sentences .sentence").first().waitFor({ state: "detached" });
  assert.doesNotMatch(readFileSync(file, "utf8"), /_includes_/);
  await watched.check("creating and deleting");
});

test("edit Bounded Contexts and Groups, accept a proposal and move it from Page and Map Details", async (suite) => {
  const fixtureModel = fixture();
  fixtureModel.write({
    "GLOSSARY-MAP.md":
      "---\nglossary-format: 3\n---\n# Shop\n\n## Contexts\n\n- [Orders](orders/GLOSSARY.md) `orders`\n- [Shipping](shipping/GLOSSARY.md) `shipping`\n\n## Relationships\n\n- **Shipping -> Orders**: Delivery requests.\n",
    "orders/GLOSSARY.md":
      "# Orders\n\n## Language\n\n### Open\n\n**Order**: A request.\n- _Status_: proposed\n\n### Completed\n",
    "shipping/GLOSSARY.md": "# Shipping\n\n## Language\n\n### Dispatch\n\n**Parcel**: A package.\n",
  });
  const site = await fixtureModel.serve();
  const browser = await chromium.launch();
  suite.after(async () => {
    await browser.close();
    await site.stop();
    fixtureModel.remove();
  });
  const watched = await openPage(browser, site, { viewport: { width: 1440, height: 950 }, reducedMotion: "reduce" });
  const { page } = watched;
  const press = (key: string) => page.keyboard.press(key);
  const save = async (act: () => Promise<void>) => {
    const [response] = await Promise.all([page.waitForResponse((r) => r.url().endsWith("/api/edit")), act()]);
    assert.ok(response.ok(), await response.text());
  };
  const change = async (label: string, text: string) => {
    const control = page.getByRole("textbox", { name: label, exact: true }).first();
    const old = await control.elementHandle();
    await control.fill(text);
    await save(() => press("Escape"));
    await old.waitForElementState("hidden");
  };
  const order = () => readFileSync(join(fixtureModel.dir, "orders/GLOSSARY.md"), "utf8");
  await watched.show("#/context/orders", ".view.context");
  await press("e");
  await change("Bounded Context name", "Purchases");
  await change("Bounded Context description", "Requests from customers.");
  await change("Group name", "Pending");
  await change("Group description", "Under review.");
  assert.match(order(), /# Purchases\s+Requests from customers\.\s+## Language\s+### Pending\s+Under review\./);
  assert.equal(await page.locator(".relationships .sentence [data-removal]").count(), 1);
  assert.equal(await page.locator(".crossing [data-removal]").count(), 0);
  await press("p");
  await page.locator(".selection-heading h1").filter({ hasText: "Pending" }).waitFor();
  await change("Group description", "Waiting for payment.");
  assert.ok(order().includes("Waiting for payment."));
  await watched.show("#/explore?context=orders&panel=term", ".selection-heading .context-title");
  await change("Bounded Context name", "Sales");
  assert.ok(order().startsWith("# Sales"));
  await watched.show("#/explore?term=orders%2Forder&panel=term", ".selection-heading h1");
  const accept = page.getByRole("button", { name: "Accept", exact: true });
  await save(() => accept.click());
  await accept.waitFor({ state: "detached" });
  assert.ok(order().includes("_Status_: accepted"));
  const move = async (group: string, context?: string) => {
    await page.getByRole("button", { name: "Move…" }).first().click();
    const dialog = page.getByRole("dialog");
    if (context) await dialog.getByLabel("Bounded Context").selectOption(context);
    await dialog.getByLabel("Group").selectOption(group);
    await save(() => dialog.getByRole("button", { name: "Move", exact: true }).click());
    await dialog.waitFor({ state: "detached" });
  };
  await move("Completed");
  assert.match(order(), /### Completed\s+\*\*Order\*\*/);
  await page.locator(".selection-heading").getByText("Completed").waitFor();
  await press("p");
  await page.locator(".view.term").waitFor();
  await move("Dispatch", "shipping");
  await page.waitForURL(/term\/shipping\/order/);
  assert.ok(!order().includes("**Order**"));
  await page
    .locator(".view.term .source-block")
    .getByText(/A request/)
    .first()
    .waitFor();
  await save(() => press("Control+z"));
  await page.waitForURL(/term\/orders\/order/);
  assert.ok(order().includes("**Order**"));
  await watched.check("Term and Group changes");
});
