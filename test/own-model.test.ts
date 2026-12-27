import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { load } from "@clarity/authoring";
import { check } from "@clarity/checking";
import { verbs } from "@clarity/model";

const dir = fileURLToPath(new URL("../", import.meta.url));

test("Clarity's own domain model has no errors and no warnings", async () => {
  const { model, diagnostics } = check(await load(dir));
  assert.deepEqual(
    model.contexts.map((c) => c.id),
    ["model", "authoring", "history", "architecture", "checking", "viewing", "geography", "visibility", "stewardship"],
  );
  assert.deepEqual(
    model.contexts.filter((c) => c.parent === "viewing").map((c) => c.id),
    ["geography", "visibility"],
  );
  const problems = diagnostics
    .filter((d) => d.severity !== "info")
    .map((d) => `${d.code}: ${d.message} (${d.file}:${d.line})`);
  assert.deepEqual(problems, []);
});

test("every relation in Clarity's own model is a kind of, a state of, or told by a verb", async () => {
  const { model } = check(await load(dir));
  const relations = model.terms.flatMap((t) => t.relations);
  assert.ok(relations.length > 50);
  for (const r of relations) {
    assert.ok(["is-a", "state-of", "verb"].includes(r.type), `unexpected relation type ${r.type}`);
    assert.equal(Boolean(r.verb), r.type === "verb");
  }
  const list = verbs(model);
  assert.equal(list[0].verb, "has");
  assert.equal(
    list.reduce((n, v) => n + v.uses, 0),
    relations.filter((r) => r.type === "verb").length,
  );
});
