import assert from "node:assert/strict";
import { test } from "node:test";
import { termFolds } from "../web/geographic/term-folds.js";

function cards(options: string[], relations: string[][], focus?: string) {
  const terms = new Map(
    ["cargo", "booking", "specification", "id", "other"].map((id) => [
      id,
      {
        id,
        context: id === "other" ? "tracking" : "booking",
        kind: ["cargo", "booking"].includes(id) ? "entity" : "value",
        relations: [] as { type: string; verb: string; cardinality?: string }[],
      },
    ]),
  );
  const edges = relations.map(([from, verb, to, cardinality]) => {
    const type = ["is-a", "state-of"].includes(verb) ? verb : "verb";
    const index = terms.get(from)!.relations.push({ type, verb, cardinality }) - 1;
    return { from, to, relation: { index } };
  });
  return termFolds({ edges }, terms, new Set(options)).visible(edges, new Set(), focus, new Set());
}

test("Term Folds recognise identity by the Verb and leave ambiguous or cross-context Values separate", () => {
  const identity = ["cargo", "is identified by", "id", "1"];
  assert.equal(cards([], [identity]).inline.size, 0);
  assert.equal(cards(["identifiers"], [identity]).inline.get("id"), "cargo");
  assert.equal(cards(["identifiers"], [identity, ["booking", "is identified by", "id"]]).inline.size, 0);
  assert.equal(cards(["identifiers"], [["cargo", "is identified by", "other"]]).inline.size, 0);
  assert.equal(cards(["identifiers"], [["cargo", "has", "id", "1"]]).inline.size, 0);
});

test("composition is explicit unless the reader previews single Values", () => {
  for (const relation of [
    ["cargo", "is composed of", "specification"],
    ["specification", "is part of", "cargo"],
  ])
    assert.equal(cards(["parts"], [relation]).inline.get("specification"), "cargo");
  const has = ["cargo", "has", "specification", "1"];
  assert.equal(cards(["parts"], [has]).inline.size, 0);
  assert.equal(cards(["preview"], [has]).inline.get("specification"), "cargo");
  assert.equal(cards(["preview"], [["cargo", "has", "specification", "1..*"]]).inline.size, 0);
});

test("nested types reveal the selected Term, stop at the context's edge and leave cycles unfolded", () => {
  const hierarchy = [
    ["id", "is-a", "specification"],
    ["specification", "is-a", "cargo"],
  ];
  assert.equal(cards(["specialisations"], hierarchy).projected("id"), "cargo");
  assert.equal(cards(["specialisations"], hierarchy, "id").projected("id"), "id");
  assert.equal(cards(["specialisations"], [...hierarchy, ["cargo", "is-a", "id"]]).cards.size, 0);
  // A Term folds only under a Term of its own context.
  const crossing = [hierarchy[0], ["specification", "is-a", "other"]];
  assert.equal(cards(["specialisations"], crossing).projected("id"), "specification");
  assert.equal(cards(["specialisations"], crossing).projected("specification"), "specification");
});
