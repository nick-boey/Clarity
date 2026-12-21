import assert from "node:assert/strict";
import { test } from "node:test";
import { foldedCrossings, nestPlots } from "../web/geographic/nesting.js";

test("each elevation reserves space for its descendants regardless of authored order", () => {
  const plots = [
    ["filter", "visibility"],
    ["viewing"],
    ["geography", "viewing"],
    ["visibility", "viewing"],
    ["other"],
  ].map(([id, parent]) => ({ id, parent, width: 430, height: 180 }));
  const { roots, ordered } = nestPlots(plots);
  assert.deepEqual(
    roots.map((p) => p.id),
    ["viewing", "other"],
  );
  assert.deepEqual(
    ordered.map((p) => p.depth),
    [0, 1, 1, 2, 0],
  );
  for (const plot of ordered) {
    for (const child of plot.children) {
      assert.ok(child.x > 0 && child.x + child.width < plot.width);
      assert.ok(child.y > plot.localHeight && child.y + child.height < plot.height);
    }
  }
});

test("folded crossings preserve direction and kind, omitting dependencies inside the fold", () => {
  const pairs = new Map([
    [
      "ab",
      {
        a: "a",
        b: "b",
        forth: { relationships: ["first"], mentions: [] },
        relationship: { downstream: "a", upstream: "b" },
      },
    ],
    [
      "bz",
      {
        a: "b",
        b: "z",
        forth: { relationships: [], mentions: ["second"] },
        relationship: { downstream: "b", upstream: "z" },
      },
    ],
    ["az", { a: "a", b: "z", back: { relationships: ["inside"], mentions: [] } }],
  ]);
  const result = foldedCrossings(pairs, (id: string) => (id === "a" ? "z" : id));
  assert.equal(result.size, 1);
  const [pair] = result.values();
  assert.deepEqual(pair.forth.mentions, ["second"]);
  assert.deepEqual(pair.back.relationships, ["first"]);
  assert.equal(pair.sources.length, 2);
  assert.equal(pair.relationship.mutual, true);
  assert.equal(pairs.size, 3);
});
