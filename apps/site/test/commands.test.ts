import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { test } from "node:test";
import type { TestContext } from "node:test";
import { Commands, snapshot } from "../src/commands.ts";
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
