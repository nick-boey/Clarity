import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { test } from "node:test";
import type { TestContext } from "node:test";
import { Commands, snapshot } from "../src/commands.ts";
import { translator } from "@clarity/authoring";
import * as checking from "@clarity/checking";
import type { GlossaryEdit } from "@clarity/authoring/glossary-edit";

function setup(t: TestContext) {
  const root = mkdtempSync(join(tmpdir(), "clarity-commands-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const put = (file: string, text: string) => writeFileSync(join(root, file), text);
  const get = (file: string) => readFileSync(join(root, file), "utf8");
  mkdirSync(join(root, "orders"));
  mkdirSync(join(root, "shipping"));
  put(
    "GLOSSARY-MAP.md",
    "---\nglossary-format: 3\n---\n# Shop\n\n## Contexts\n\n- [Orders](orders/GLOSSARY.md) `orders`\n",
  );
  put(
    "orders/GLOSSARY.md",
    "# Orders\r\n\r\n## Language\r\n\r\n**Order**: Goods someone\r\nhas ordered.\r\n- _Kind_: entity\r\n\r\n## Notes\r\n\r\nKeep this.\r\n",
  );
  const commands = new Commands(root);
  const run = (edit: GlossaryEdit | "undo" | "redo") => commands.run(snapshot(root).revision, edit);
  return { root, put, get, run, commands };
}

test("commands create, relate, rename and delete across files, undo and redo exactly", async (t) => {
  const { root, get, run } = setup(t);
  const before = snapshot(root).contents;
  const glossary = "shipping/GLOSSARY.md";
  await run({ kind: "context", name: "Shipping", folder: "shipping", summary: "How orders travel." });
  await run({ kind: "group", context: "shipping", group: "Dispatch" });
  await run({
    kind: "term",
    context: "shipping",
    group: "Dispatch",
    name: "Parcel",
    definition: "A packed **Order**.",
    mentions: ["orders/order"],
  });
  assert.match(get(glossary), /### Dispatch\n\n\*\*Parcel\*\*: A packed \*\*Order\*\*\.\n- _Status_: proposed/);
  assert.match(get(glossary), /### Orders\n\n- \*\*Order\*\*/);
  await run({
    kind: "crossing",
    downstream: "shipping",
    upstream: "orders",
    description: "Orders to send.",
    mutual: false,
  });
  assert.match(get("GLOSSARY-MAP.md"), /Shipping -> Orders/);
  const relationship = {
    kind: "relationship",
    term: "shipping/parcel",
    target: "orders/order",
    verb: "contains",
    quantity: "exactly one",
  } as const;
  await run(relationship);
  assert.match(get(glossary), /_contains_: exactly one \*\*Order\*\* \(Orders\)/);
  await run({ ...relationship, index: 0, verb: "fulfils", quantity: "" });
  const paired = snapshot(root).contents;
  await run({ kind: "rename", term: "orders/order", name: "Purchase" });
  assert.match(get(glossary), /_fulfils_: \*\*Purchase\*\* \(Orders\)/);
  assert.match(get("orders/GLOSSARY.md"), /_Renamed from_: Order\r\n/);
  await run("undo");
  assert.deepEqual(snapshot(root).contents, paired);
  await run("redo");
  assert.match(get(glossary), /packed \*\*Purchase\*\*/);
  await run("undo");
  await run({ kind: "deleteRelationship", term: "shipping/parcel", index: 0 });
  await assert.rejects(run("redo"), /Nothing to redo/);
  await run({ kind: "definition", term: "shipping/parcel", definition: "Packed goods." });
  assert.doesNotMatch(get(glossary), /From other contexts/);
  await run({ kind: "deleteTerm", term: "shipping/parcel" });
  await run({ kind: "deleteGroup", context: "shipping", group: "Dispatch" });
  await run({ kind: "deleteCrossing", downstream: "shipping", upstream: "orders" });
  await run({ kind: "deleteContext", context: "shipping" });
  assert.ok(!snapshot(root).contents.has(glossary));
  for (let i = 0; i < 12; i++) await run("undo");
  assert.deepEqual(snapshot(root).contents, before);
});

test("preserve unrelated prose and line endings, refuse stale changes and unsafe destinations", async (t) => {
  const { root, get, run, put, commands } = setup(t);
  const change = { kind: "definition", term: "orders/order", definition: "The goods requested." } as const;
  const revision = await run(change);
  assert.match(get("orders/GLOSSARY.md"), /requested\.\r\n- _Kind_: entity\r\n\r\n## Notes\r\n\r\nKeep this\.\r\n$/);
  put("orders/GLOSSARY.md", get("orders/GLOSSARY.md") + "External change.");
  await assert.rejects(commands.run(revision, "undo"), /changed on disk/);
  await assert.rejects(run({ ...change, definition: "Unsafe\n## Language" }));
  mkdirSync(join(root, "nested"));
  put("nested/GLOSSARY-MAP.md", "# Nested");
  symlinkSync(join(root, "shipping"), join(root, "alias"), "junction");
  const before = snapshot(root);
  for (const folder of ["alias", "nested", "orders", "../outside", "shipping/../shipping", ".git"]) {
    await assert.rejects(run({ kind: "context", name: "Test", folder, summary: "" }));
  }
  assert.deepEqual(snapshot(root), before);
});

test("deleting a populated Group or Bounded Context is one reversible command and protects incoming uses", async (t) => {
  const { root, run, get } = setup(t);
  await run({ kind: "group", context: "orders", group: "Dispatch" });
  await run({
    kind: "term",
    context: "orders",
    group: "Dispatch",
    name: "Receipt",
    definition: "Evidence of an **Order**.",
  });
  await assert.rejects(run({ kind: "deleteTerm", term: "orders/order" }), /Receipt/);
  const before = snapshot(root).contents;
  await run({ kind: "deleteGroup", context: "orders", group: "Dispatch" });
  assert.doesNotMatch(get("orders/GLOSSARY.md"), /Receipt/);
  assert.match(get("orders/GLOSSARY.md"), /Keep this/);
  await run("undo");
  assert.deepEqual(snapshot(root).contents, before);
  await run({ kind: "context", name: "Shipping", folder: "shipping", summary: "" });
  await run({
    kind: "crossing",
    downstream: "orders",
    upstream: "shipping",
    description: "Shipping terms.",
    mutual: false,
  });
  const paired = snapshot(root).contents;
  await run({ kind: "deleteContext", context: "orders" });
  assert.doesNotMatch(get("GLOSSARY-MAP.md"), /Orders/);
  await run("undo");
  assert.deepEqual(snapshot(root).contents, paired);
});

test("a Term Relationship can move to a different Term without losing unrelated lines", async (t) => {
  const { root, run, get } = setup(t);
  await run({ kind: "term", context: "orders", group: null, name: "Receipt", definition: "Evidence of an **Order**." });
  await run({
    kind: "term",
    context: "orders",
    group: null,
    name: "Customer",
    definition: "The person placing an **Order**.",
  });
  const relationship = {
    kind: "relationship",
    term: "orders/order",
    target: "orders/customer",
    verb: "belongs to",
    quantity: "exactly one",
  } as const;
  await run(relationship);
  const before = snapshot(root).contents;
  await run({ ...relationship, index: 0, term: "orders/receipt", previousTerm: relationship.term });
  assert.match(get("orders/GLOSSARY.md"), /\*\*Receipt\*\*:[^\n]+\n- _Status_: proposed\r\n- _belongs to_/);
  await run("undo");
  assert.deepEqual(snapshot(root).contents, before);
});

test("the local endpoint refuses cross-origin requests, stale saves and a forged model path", async (t) => {
  const { root, put } = setup(t);
  const { startSite } = await import("../src/server.ts");
  const { load, FORMAT } = await import("@clarity/authoring");
  const { check } = await import("@clarity/checking");
  const site = await startSite(
    { modelDir: root, port: 0, format: FORMAT, loadModel: async () => check(await load(root)) },
    { dir: root },
  );
  t.after(site.close);
  const origin = new URL(site.url).origin;
  const { revision } = await (await fetch(site.url + "api/model")).json();
  const edit = { kind: "definition", term: "orders/order", definition: "Fresh." };
  const request = (from: string, body: unknown) =>
    fetch(site.url + "api/edit", {
      method: "POST",
      headers: { "Content-Type": "application/json", origin: from },
      body: JSON.stringify({ edit: body, revision }),
    });
  assert.equal((await request("https://example.org", edit)).status, 403);
  assert.equal(
    (await request(origin, { kind: "context", name: "Outside", folder: "../outside", summary: "" })).status,
    400,
  );
  assert.equal((await request(origin, edit)).status, 200);
  assert.equal((await request(origin, edit)).status, 409);
  put("GLOSSARY-MAP.md", "# Unsafe\n\n## Contexts\n\n- [Orders](GLOSSARY-MAP.md) `orders`\n");
  const commands = new Commands(root);
  await assert.rejects(
    commands.run(snapshot(root).revision, { kind: "deleteContext", context: "orders" }),
    /own Glossary/,
  );
});

test("a Group command skips fenced examples and honours the Group's heading and case", async (t) => {
  const { get, put, run } = setup(t);
  const path = "orders/GLOSSARY.md";
  const example = "# Orders\n\n```md\n## Language\n### Dispatch\n\n**Receipt**: An example.\n```\n\n";
  const before =
    example + "## Language\n\n### dispatch\n\n**Order**: The order.\n\n#### Dispatch\n\n**Receipt**: A receipt.\n";
  put(path, before);
  await run({ kind: "deleteGroup", context: "orders", group: "Dispatch" });
  assert.equal(get(path), before.split("\n#### Dispatch")[0]);
  await run("undo");
  assert.equal(get(path), before);
});

test("context and Group changes replace their own text and keep paths, ids, map prose and unrelated Markdown", async (t) => {
  const { get, put, run, root } = setup(t);
  const path = "orders/GLOSSARY.md",
    map = "GLOSSARY-MAP.md";
  const custom = "## Notes\n\nOrders\n\n```markdown\n### Orders\n- _holds_: **Order** (Orders)\n```\n";
  put(
    map,
    get(map).replace("`orders`", "`orders` (core) — Our orders.") +
      "\n- [Shipping](shipping/GLOSSARY.md) `shipping`\n\n## Relationships\n\n- **Shipping → Orders**: Orders sent.\n\n## Notes\n\n<!-- Orders -->\n",
  );
  put(
    path,
    "# Orders\n\nOur orders.\n\n## Language\n\n#### Open\n\nWaiting for\nconfirmation.\n\n**Order**: A request.\n\n" +
      custom,
  );
  put(
    "shipping/GLOSSARY.md",
    "# Shipping\n\n## Language\n\n**Parcel**: A parcel.\n- _holds_: **Order** (Orders)\n\n## From other contexts\n\n### Orders\n\n- **Order**: the Orders note\n\n" +
      custom,
  );
  const before = snapshot(root).contents;
  await run({ kind: "renameContext", context: "orders", name: "Purchasing" });
  assert.match(get(map), /\[Purchasing\]\(orders\/GLOSSARY.md\) `orders` \(core\) — Our orders\./);
  assert.match(get(map), /Shipping → Purchasing\*\*: Orders sent\./);
  assert.ok(get(map).endsWith("<!-- Orders -->\n"));
  assert.ok(get(path).startsWith("# Purchasing\n"));
  assert.match(get("shipping/GLOSSARY.md"), /\*\*Order\*\* \(Purchasing\)/);
  assert.ok(get("shipping/GLOSSARY.md").includes("### Purchasing\n\n- **Order**: the Orders note"));
  assert.ok(get("shipping/GLOSSARY.md").endsWith(custom));
  await run({ kind: "description", context: "orders", group: null, description: "Purchases." });
  assert.ok(get(map).includes("(core) — Purchases."));
  assert.ok(get(path).includes("# Purchasing\n\nPurchases."));
  await run({ kind: "renameGroup", context: "orders", group: "Open", name: "Pending" });
  await run({ kind: "description", context: "orders", group: "Pending", description: "Awaiting payment." });
  assert.ok(get(path).includes("#### Pending\n\nAwaiting payment.\n\n**Order**"));
  assert.ok(get(path).endsWith(custom));
  await run({ kind: "description", context: "orders", group: "Pending", description: "" });
  assert.ok(!get(path).includes("Awaiting payment."));
  for (let i = 0; i < 5; i++) await run("undo");
  assert.deepEqual(snapshot(root).contents, before);
});

test("accept changes only the proposed Status and is reversible", async (t) => {
  const { get, put, run } = setup(t);
  const path = "orders/GLOSSARY.md";
  const before = get(path).replace("- _Kind_", "* _Status_: proposed  \r\n- _Kind_") + "\n<!-- Keep proposed -->\n";
  put(path, before);
  await run({ kind: "accept", term: "orders/order" });
  assert.equal(get(path), before.replace("_Status_: proposed", "_Status_: accepted"));
  await assert.rejects(run({ kind: "accept", term: "orders/order" }), /Proposed/);
  await run("undo");
  assert.equal(get(path), before);
});

test("move carries annotations and retargets relationships and mentions in both directions without rebuilding declarations", async (t) => {
  const { run, root, get, put } = setup(t);
  await run({ kind: "context", folder: "shipping", name: "Shipping", summary: "How orders travel." });
  await run({ kind: "group", context: "orders", group: "Pending" });
  await run({ kind: "group", context: "shipping", group: "Dispatch" });
  await run({ kind: "term", context: "orders", group: null, name: "Receipt", definition: "Evidence of an **Order**." });
  await run({
    kind: "relationship",
    term: "orders/order",
    target: "orders/receipt",
    verb: "has",
    quantity: "exactly one",
  });
  await run({ kind: "relationship", term: "orders/receipt", target: "orders/order", verb: "records", quantity: "" });
  const before = snapshot(root).contents;
  await run({ kind: "move", term: "orders/receipt", context: "orders", group: "Pending" });
  assert.match(get("orders/GLOSSARY.md"), /### Pending\s+\*\*Receipt\*\*/);
  await run({ kind: "move", term: "orders/receipt", context: "shipping", group: "Dispatch" });
  assert.match(get("orders/GLOSSARY.md"), /exactly one \*\*Receipt\*\* \(Shipping\)/);
  assert.match(
    get("shipping/GLOSSARY.md"),
    /### Dispatch\s+\*\*Receipt\*\*: Evidence of an \*\*Order\*\*\.\n- _Status_: proposed\n- _records_: \*\*Order\*\* \(Orders\)/,
  );
  assert.ok(get("orders/GLOSSARY.md").includes("Keep this."));
  assert.match(get("orders/GLOSSARY.md"), /### Shipping\s+- \*\*Receipt\*\*/);
  assert.match(get("shipping/GLOSSARY.md"), /### Orders\s+- \*\*Order\*\*/);
  const moved = snapshot(root).contents;
  await run("undo");
  await run("undo");
  assert.deepEqual(snapshot(root).contents, before);
  await run("redo");
  await run("redo");
  assert.deepEqual(snapshot(root).contents, moved);
  const opaque = "<!-- keep this -->\n\nOrders notes.\n\n```md\n### Orders\n```\n";
  const path = "shipping/GLOSSARY.md";
  put(path, get(path) + opaque);
  await run({ kind: "definition", term: "shipping/receipt", definition: "Evidence." });
  assert.ok(get(path).endsWith(opaque));
  await run({ kind: "move", term: "shipping/receipt", context: "orders", group: null });
  assert.ok(get(path).endsWith(opaque));
  assert.doesNotMatch(get(path), /- \*\*Order\*\*/);
  assert.doesNotMatch(get("orders/GLOSSARY.md"), /\*\*Receipt\*\* \(Shipping\)/);
});

test("a move refuses collisions and any change in what an existing Mention means", async (t) => {
  const { run, root } = setup(t);
  await run({ kind: "context", folder: "shipping", name: "Shipping", summary: "" });
  await run({ kind: "term", context: "shipping", group: null, name: "Order", definition: "The order of dispatch." });
  await run({ kind: "term", context: "orders", group: null, name: "Receipt", definition: "Evidence of an **Order**." });
  const before = snapshot(root).contents;
  await assert.rejects(run({ kind: "move", term: "orders/order", context: "shipping", group: null }), /already exists/);
  await assert.rejects(run({ kind: "move", term: "orders/receipt", context: "shipping", group: null }), /refers to/);
  assert.deepEqual(snapshot(root).contents, before);
});

test("unrecognised prose and individual line endings survive declaration and Definition changes", async (t) => {
  const { run, root, put, get } = setup(t);
  const path = "orders/GLOSSARY.md";
  const plain = "# Orders\r\n\r\n## Language\r\n\r\n**Order**: Goods.\r\n- _Kind_: entity\n";
  const extra =
    "\n## From other contexts\n\n### Shipping\n\n<!-- human note -->\r\n\nSee the warehouse.\r\n\n## Journal\n\nNo newline at the end";
  await run({ kind: "context", folder: "shipping", name: "Shipping", summary: "" });
  await run({ kind: "term", context: "shipping", group: null, name: "Parcel", definition: "A package." });
  put(path, plain + extra);
  const original = snapshot(root).contents;
  await run({ kind: "definition", term: "orders/order", definition: "A request." });
  assert.equal(get(path), plain.replace("Goods.", "A request.") + extra);
  await run({ kind: "definition", term: "orders/order", definition: "A **Parcel**.", mentions: ["shipping/parcel"] });
  assert.ok(get(path).includes("<!-- human note -->\r\n\nSee the warehouse.\r\n- **Parcel**"));
  assert.ok(get(path).endsWith("## Journal\n\nNo newline at the end"));
  await run({ kind: "definition", term: "orders/order", definition: "Goods." });
  assert.deepEqual(snapshot(root).contents, original);
});

test("source commands change just the selected lines, guard stale text and undo both kinds of file", async (t) => {
  const { get, put, run } = setup(t);
  const file = "orders/GLOSSARY.md";
  const before = get(file).replace("Keep this.\r\n", "Keep this.\n<!-- unparsed -->");
  put(file, before);
  const edit = {
    kind: "source",
    file,
    from: 5,
    to: 6,
    original: "**Order**: Goods someone\nhas ordered.",
    text: "**Order**: A request.",
  } as const;
  await run(edit);
  const changed = before.replace(edit.original.replace("\n", "\r\n"), edit.text);
  assert.equal(get(file), changed);
  await assert.rejects(run(edit), /lines changed/);
  await run("undo");
  assert.equal(get(file), before);
  await run("redo");
  assert.equal(get(file), changed);
  const full = changed.replaceAll("\r\n", "\n");
  await run({
    ...edit,
    from: 1,
    to: full.split("\n").length,
    original: full,
    text: full.replace("A request.", "A request\nfor goods."),
  });
  assert.equal(get(file), changed.replace("A request.", "A request\r\nfor goods."));
  const map = "GLOSSARY-MAP.md";
  const original = get(map);
  const replace = { ...edit, file: map, from: 1, to: original.split("\n").length, original };
  await assert.rejects(run({ ...replace, text: original.replace("format: 3", "format: 2") }), /version 3/);
  await run({ ...replace, text: original.replace("# Shop", "# Store") });
  assert.equal(get(map), original.replace("# Shop", "# Store"));
  await run("undo");
  assert.equal(get(map), original);
});

test("source edits reject files outside the model, invalid ranges and new errors", async (t) => {
  const { get, put, run } = setup(t);
  const file = "orders/GLOSSARY.md";
  const original = get(file);
  const edit = {
    kind: "source",
    file,
    from: 7,
    to: 7,
    original: "- _Kind_: entity",
    text: "- _Kind_: entity\n- _Kind_: entity",
  } as const;
  put("shipping/GLOSSARY.md", original);
  for (const path of ["../GLOSSARY.md", "shipping/GLOSSARY.md", "orders/README.md"])
    await assert.rejects(run({ ...edit, file: path }), /Choose a Glossary/);
  await assert.rejects(run({ ...edit, from: 0 }), /Invalid source/);
  await assert.rejects(run(edit), /Kind|annotation/i);
  assert.equal(get(file), original);
});

test("editing a nested Glossary Map preserves sibling branches and promotes children on deletion", async (t) => {
  const { get, put, run, root } = setup(t);
  const file = "GLOSSARY-MAP.md";
  const context = (name: string, id: string) => `- [${name}](${id}/GLOSSARY.md) \`${id}\``;
  for (const name of ["Shipping", "Tracking", "Alerts", "Billing"]) {
    const id = name.toLowerCase();
    mkdirSync(join(root, id), { recursive: true });
    put(id + "/GLOSSARY.md", "# " + name + "\n\n## Language\n");
  }
  const original =
    get(file) +
    [
      context("Shipping", "shipping"),
      "  " + context("Tracking", "tracking"),
      "    " + context("Alerts", "alerts"),
      "  " + context("Billing", "billing"),
      "",
    ].join("\n");
  put(file, original);
  await run({ kind: "renameContext", context: "tracking", name: "Tracing" });
  const renamed = original.replace("[Tracking]", "[Tracing]");
  assert.equal(get(file), renamed);
  await run({ kind: "deleteContext", context: "tracking" });
  assert.equal(get(file), renamed.replace("  " + context("Tracing", "tracking") + "\n  ", ""));
  await run("undo");
  await run({ kind: "deleteContext", context: "shipping" });
  assert.equal(get(file), renamed.replace(context("Shipping", "shipping") + "\n", "").replace(/^  /gm, ""));
  await run("undo");
  assert.equal(get(file), renamed);
});

test("promote a whole Group, edit both sides, then extract with stable ids and undo", async (t) => {
  const { root, get, put, run } = setup(t);
  const file = "orders/GLOSSARY.md";
  const map = "GLOSSARY-MAP.md";
  put(
    file,
    [
      "# Orders",
      "",
      "## Language",
      "",
      "**Order**: Shipped in a **Parcel**.",
      "- _uses_: **Parcel**",
      "",
      "### Dispatch",
      "",
      "How orders travel.",
      "",
      "**Parcel**: A packed **Order**.",
      "- _contains_: **Order**",
      "- _has_: **Label**",
      "",
      "**Label**: Address for the **Parcel**.",
      "",
      "## Notes",
      "",
      "Keep this.",
      "",
    ].join("\r\n"),
  );
  const before = snapshot(root).contents;
  await run({ kind: "promote", context: "orders", group: "Dispatch" });
  assert.match(get(map), /\n  - \[Dispatch\]\(orders\/GLOSSARY.md#dispatch\) `dispatch`/);
  const [parent, child] = get(file).split("## Nested contexts");
  assert.doesNotMatch(parent, /### Dispatch\r\n\r\nHow/);
  assert.match(parent, /_uses_: \*\*Parcel\*\* \(Dispatch\)/);
  assert.match(get(file), /### Dispatch\r\n\r\n- \*\*Parcel\*\*/);
  assert.match(parent, /Keep this\./);
  assert.match(child, /### Dispatch\r\n\r\nHow orders travel\.\r\n\r\n#### Language/);
  assert.match(child, /_contains_: \*\*Order\*\* \(Orders\)/);
  assert.match(child, /_has_: \*\*Label\*\*\r\n/);
  assert.match(child, /#### From other contexts\r\n\r\n##### Orders\r\n\r\n- \*\*Order\*\*/);
  await run("undo");
  assert.deepEqual(snapshot(root).contents, before);
  await run("redo");
  await assert.rejects(run({ kind: "deleteContext", context: "orders" }), /reference|Extract/);
  await run({ kind: "rename", term: "dispatch/parcel", name: "Package" });
  assert.match(get(file), /Shipped in a \*\*Package\*\*/);
  await run({ kind: "renameContext", context: "dispatch", name: "Fulfilment" });
  assert.match(get(map), /GLOSSARY.md#fulfilment\) `dispatch`/);
  assert.match(get(file), /\*\*Package\*\* \(Fulfilment\)/);
  await run({ kind: "definition", term: "dispatch/label", definition: "Label on a **Package**." });
  const promoted = snapshot(root).contents;
  await assert.rejects(run({ kind: "extract", context: "dispatch", folder: "orders" }), /unused folder/);
  await run({ kind: "extract", context: "dispatch", folder: "shipping" });
  assert.match(get(map), /  - \[Fulfilment\]\(shipping\/GLOSSARY.md\) `dispatch`/);
  assert.doesNotMatch(get(file), /Nested contexts|\*\*Label\*\*/);
  assert.match(get("shipping/GLOSSARY.md"), /^# Fulfilment\r\n/);
  assert.match(get("shipping/GLOSSARY.md"), /Label on a \*\*Package\*\*/);
  assert.match(get("shipping/GLOSSARY.md"), /## From other contexts\r\n\r\n### Orders/);
  await run("undo");
  assert.deepEqual(snapshot(root).contents, promoted);
  await run("redo");
  await assert.rejects(run({ kind: "accept", term: "dispatch/package" }), /Proposed Term/);
});

test("plan empty contexts and grandchildren in one file, then remove just one heading", async (t) => {
  const { get, run, root } = setup(t);
  const file = "orders/GLOSSARY.md";
  const map = "GLOSSARY-MAP.md";
  await run({ kind: "group", context: "orders", group: "Dispatch" });
  await run({ kind: "promote", context: "orders", group: "Dispatch" });
  await run({ kind: "group", context: "dispatch", group: "Labels" });
  await run({ kind: "promote", context: "dispatch", group: "Labels" });
  await run({ kind: "term", context: "labels", group: null, name: "Address", definition: "Where a parcel goes." });
  assert.match(get(map), /\n    - \[Labels\]\(orders\/GLOSSARY.md#labels\) `labels`/);
  assert.equal(get(file).match(/## Nested contexts/g)?.length, 1);
  const before = snapshot(root).contents;
  await assert.rejects(run({ kind: "deleteContext", context: "orders" }), /Extract/);
  assert.deepEqual(snapshot(root).contents, before);
  await run({ kind: "deleteContext", context: "dispatch" });
  assert.match(get(map), /\n  - \[Labels\]/);
  assert.doesNotMatch(get(file), /### Dispatch/);
  assert.match(get(file), /### Labels[\s\S]*\*\*Address\*\*/);
  await run({ kind: "deleteContext", context: "labels" });
  assert.doesNotMatch(get(file), /Nested contexts|Address/);
  assert.match(get(file), /Keep this\./);
});

test("promotion keeps an existing sibling branch and its references to the Group", async (t) => {
  const { get, put, run } = setup(t);
  const map = "GLOSSARY-MAP.md";
  const file = "orders/GLOSSARY.md";
  put(map, get(map) + "    - [Shipping](shipping/GLOSSARY.md) `shipping`\n");
  put(file, "# Orders\n\n## Language\n\n### Dispatch\n\n**Parcel**: Goods to send.\n");
  put(
    "shipping/GLOSSARY.md",
    "# Shipping\n\n## Language\n\n**Delivery**: Sending a **Parcel**.\n- _carries_: **Parcel** (Orders)\n\n## From other contexts\n\n### Orders\n\n- **Parcel**: Only an addressed one.\n",
  );
  await run({ kind: "promote", context: "orders", group: "Dispatch" });
  assert.match(get(map), /\n    - \[Dispatch\].*\n    - \[Shipping\]/);
  assert.match(get("shipping/GLOSSARY.md"), /_carries_: \*\*Parcel\*\* \(Dispatch\)/);
  assert.match(get("shipping/GLOSSARY.md"), /### Dispatch\n\n- \*\*Parcel\*\*: Only an addressed one\./);
});

test("promotion carries a parent's Outside Term note when the last use moves", async (t) => {
  const { get, put, run } = setup(t);
  const map = "GLOSSARY-MAP.md";
  const file = "orders/GLOSSARY.md";
  put(map, get(map) + "- [Shipping](shipping/GLOSSARY.md) `shipping`\n");
  put("shipping/GLOSSARY.md", "# Shipping\n\n## Language\n\n**Parcel**: Goods to send.\n");
  put(
    file,
    "# Orders\n\n## Language\n\n### Dispatch\n\n**Delivery**: Sending a **Parcel**.\n\n## From other contexts\n\n### Shipping\n\n- **Parcel**: Only an addressed one.\n",
  );
  await run({ kind: "promote", context: "orders", group: "Dispatch" });
  assert.match(get(file), /##### Shipping\n\n- \*\*Parcel\*\*: Only an addressed one\./);
  assert.equal(get(file).match(/Only an addressed one/g)?.length, 1);
});

test("moving, renaming and deleting keep the Open Questions that mention a Term readable", async (t) => {
  const { root, get, put, run } = setup(t);
  const orders = "orders/GLOSSARY.md";
  const shipping = "shipping/GLOSSARY.md";
  await run({ kind: "context", name: "Shipping", folder: "shipping", summary: "How orders travel." });
  await run({ kind: "term", context: "shipping", group: null, name: "Parcel", definition: "Packed goods." });
  put(
    orders,
    "# Orders\n\n## Language\n\n**Order**: Goods someone has ordered.\n\n**Receipt**: Proof of payment.\n\n## Open questions\n\n- **Receipt**: whether an **Order** has one.\n  - _Asked of_: Shipping\n",
  );
  const problems = async () => {
    const { model, diagnostics } = await translator.load(root);
    return checking
      .check({ model, diagnostics })
      .diagnostics.filter((d) => d.severity === "error")
      .map((d) => d.message);
  };
  await run({ kind: "move", term: "orders/receipt", context: "shipping", group: null });
  assert.match(get(orders), /### Shipping\n\n- \*\*Receipt\*\*/);
  assert.deepEqual(await problems(), []);
  await run({ kind: "rename", term: "shipping/receipt", name: "Proof" });
  assert.match(get(orders), /- \*\*Proof\*\*: whether an \*\*Order\*\* has one\./);
  await run({ kind: "renameContext", context: "shipping", name: "Dispatch" });
  assert.match(get(orders), /_Asked of_: Dispatch/);
  await assert.rejects(run({ kind: "deleteContext", context: "shipping" }), /Settle the Open Question of Orders/);
  await run({ kind: "deleteTerm", term: "shipping/proof" });
  assert.doesNotMatch(get(orders), /From other contexts/);
  assert.deepEqual(await problems(), []);
  assert.match(get(shipping), /\*\*Parcel\*\*/);
});
