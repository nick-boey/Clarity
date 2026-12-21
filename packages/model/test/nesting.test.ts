import assert from "node:assert/strict";
import { test } from "node:test";
import { normalise } from "../src/model.ts";

test("invalid containment is reported and cannot cause a cycle in the viewer", () => {
  const { model, diagnostics } = normalise({
    contexts: [
      { id: "a", parent: "b" },
      { id: "b", parent: "a" },
      { id: "c", parent: "absent" },
    ],
  });
  assert.deepEqual(
    diagnostics.map((d) => d.code),
    ["context-cycle", "unknown-context"],
  );
  assert.deepEqual(
    model.contexts.map((c) => c.parent),
    ["b", undefined, undefined],
  );
});
