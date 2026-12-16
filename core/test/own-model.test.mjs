import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { load } from "../../prototypes/02-glossary-md/adapter.mjs";
import { check } from "../src/model.mjs";

const dir = fileURLToPath(new URL("../", import.meta.url));

test("Clarity's own domain model has no errors and no warnings", async () => {
  const { model, diagnostics } = check(await load(dir));
  assert.deepEqual(model.contexts.map((c) => c.id), ["model", "authoring", "checking", "viewing"]);
  const problems = diagnostics.filter((d) => d.severity !== "info").map((d) => `${d.code}: ${d.message} (${d.file}:${d.line})`);
  assert.deepEqual(problems, []);
});

test("Clarity's own model uses only the three agreed relation types", async () => {
  const { model } = check(await load(dir));
  const types = new Set(model.terms.flatMap((t) => t.relations.map((r) => r.type)));
  for (const type of types) assert.ok(["is-a", "state-of", "references"].includes(type), `unexpected relation type ${type}`);
});
