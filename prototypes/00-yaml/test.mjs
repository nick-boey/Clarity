import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { check } from "../../core/src/model.mjs";
import { load } from "./adapter.mjs";

const dir = fileURLToPath(new URL("./model/", import.meta.url));

test("the canonical example loads with exactly the planted findings", async () => {
  const { model, diagnostics } = check(await load(dir));
  assert.equal(model.contexts.length, 7);
  assert.equal(model.terms.length, 86);
  assert.equal(model.terms.reduce((n, t) => n + t.relations.length, 0), 109);
  assert.equal(diagnostics.filter((d) => d.severity === "error").length, 0);
  assert.deepEqual(
    diagnostics.filter((d) => d.severity === "warning").map((d) => `${d.code} ${d.term}`).sort(),
    [
      "deprecated-without-replacement billing/surcharge",
      "orphan-term tracking/dwell-time",
      "undefined-mention voyages/capacity",
      "unrelated-mention billing/demurrage",
      "uses-deprecated voyages/schedule",
    ],
  );
  for (const d of diagnostics) assert.ok(d.file && d.line, `${d.code} has a file and line`);
});
