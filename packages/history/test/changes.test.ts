import assert from "node:assert/strict";
import { test } from "node:test";
import { normalise } from "@clarity/model";
import type { Model, RawModel, RawTerm } from "@clarity/model";
import { compare } from "../src/changes.ts";
import type { ModelChange } from "../src/changes.ts";

const term = (name: string, more: Partial<RawTerm> = {}): RawTerm => ({
  context: "routing",
  name,
  definition: `What a ${name} is.`,
  ...more,
});
const model = (terms: RawTerm[], more: Partial<RawModel> = {}): Model =>
  normalise({
    name: "Shipping",
    summary: "Moving cargo.",
    contexts: [
      { id: "routing", name: "Routing", role: "core" },
      { id: "voyages", name: "Voyages", role: "supporting" },
    ],
    contextRelationships: [{ upstream: "voyages", downstream: "routing", pattern: "customer-supplier" }],
    terms,
    ...more,
  }).model;
const kinds = (changes: ModelChange[]): string[] => changes.map((c) => c.kind);
const has = (target: string, more: object = {}) => ({ type: "verb", label: "has", target, ...more });

test("two models that say the same thing have no changes between them", () => {
  const terms = [term("Itinerary", { relations: [has("Leg", { cardinality: "1..*" })] }), term("Leg")];
  assert.deepEqual(compare(model(terms), model(terms)).changes, []);
});

test("a term added brings its relations, and a term removed takes its relations with it", () => {
  const before = model([term("Itinerary")]);
  const after = model([term("Itinerary"), term("Leg", { relations: [has("Itinerary")] })]);
  assert.deepEqual(kinds(compare(before, after).changes), ["term-added", "relation-added"]);
  assert.deepEqual(kinds(compare(after, before).changes), ["relation-removed", "term-removed"]);
});

test("a rename is read from a Former Name, or from a definition kept word for word", () => {
  const before = model([term("Itinerary", { relations: [has("Stretch")] }), term("Stretch")]);
  const byFormerName = model([
    term("Itinerary", { relations: [has("Leg")] }),
    term("Leg", { definition: "One part of a journey.", renamedFrom: [{ name: "Stretch" }] }),
  ]);
  assert.deepEqual(kinds(compare(before, byFormerName).changes), ["term-renamed", "term-redefined", "term-amended"]);
  const byDefinition = model([
    term("Itinerary", { relations: [has("Leg")] }),
    term("Leg", { definition: "What a Stretch is." }),
  ]);
  const [renamed, ...rest] = compare(before, byDefinition).changes;
  assert.deepEqual(rest, []);
  assert.deepEqual(renamed, {
    kind: "term-renamed",
    term: "routing/leg",
    name: "Leg",
    was: "routing/stretch",
    from: "Stretch",
    to: "Leg",
  });
  const neither = model([term("Itinerary", { relations: [has("Leg")] }), term("Leg")]);
  assert.deepEqual(kinds(compare(before, neither).changes).toSorted(), [
    "relation-added",
    "relation-removed",
    "term-added",
    "term-removed",
  ]);
});

test("a term under the same name in another context has moved", () => {
  const before = model([term("Voyage")]);
  const after = model([term("Voyage", { context: "voyages" })]);
  const [moved, ...rest] = compare(before, after).changes;
  assert.deepEqual(rest, []);
  assert.deepEqual(moved, {
    kind: "term-moved",
    term: "voyages/voyage",
    name: "Voyage",
    was: "routing/voyage",
    from: "routing",
    to: "voyages",
  });
});

test("a new verb between the same two terms is the relation reworded, and a new quantity is said apart", () => {
  const before = model([term("Itinerary", { relations: [has("Leg", { cardinality: "1" })] }), term("Leg")]);
  const after = model([
    term("Itinerary", { relations: [{ type: "verb", label: "is made of", target: "Leg", cardinality: "1..*" }] }),
    term("Leg"),
  ]);
  const changes = compare(before, after).changes;
  assert.deepEqual(kinds(changes), ["relation-reworded", "quantity-changed"]);
  assert.deepEqual(
    [changes[0].kind === "relation-reworded" && [changes[0].from, changes[0].to]],
    [["has", "is made of"]],
  );
});

test("a relation written before its term existed is the same relation once the term is there", () => {
  const before = model([term("Itinerary", { relations: [has("Leg")] })]);
  const after = model([term("Itinerary", { relations: [has("Leg")] }), term("Leg")]);
  assert.deepEqual(kinds(compare(before, after).changes), ["term-added"]);
});

test("status, definition and everything else about a term are each their own change", () => {
  const before = model([term("Leg", { status: "proposed", avoid: ["Hop"] }), term("Stretch")]);
  const after = model([
    term("Leg", { status: "accepted", definition: "One part.", kind: "value", avoid: ["Hop", "Segment"] }),
    term("Stretch", { status: "deprecated", replacedBy: "Leg" }),
  ]);
  const changes = compare(before, after).changes;
  assert.deepEqual(kinds(changes), [
    "term-redefined",
    "status-changed",
    "term-amended",
    "status-changed",
    "term-amended",
  ]);
  const amended = changes.filter((c) => c.kind === "term-amended");
  assert.deepEqual(
    amended[0].fields.map((f) => f.field),
    ["kind", "avoided words"],
  );
  assert.deepEqual(amended[1].fields, [{ field: "replacement", from: "", to: "Leg" }]);
});

test("renaming the term that replaces another does not amend the other", () => {
  const before = model([term("Hop", { status: "deprecated", replacedBy: "Stretch" }), term("Stretch")]);
  const after = model([
    term("Hop", { status: "deprecated", replacedBy: "Leg" }),
    term("Leg", { definition: "What a Stretch is." }),
  ]);
  assert.deepEqual(kinds(compare(before, after).changes), ["term-renamed"]);
});

test("the context map's contexts, external systems and relationships are compared", () => {
  const before = model([]);
  const after = model([], {
    contexts: [
      { id: "routing", name: "Routing", role: "supporting" },
      { id: "booking", name: "Booking", role: "core" },
    ],
    externalSystems: [{ id: "customs", name: "Customs" }],
    contextRelationships: [{ upstream: "customs", downstream: "booking", pattern: "conformist" }],
  });
  const changes = compare(before, after).changes.filter((c) => c.kind === "context-map-changed");
  assert.deepEqual(
    changes.map((c) => `${c.what} ${c.subject} ${c.change}`),
    [
      "context Routing changed",
      "context Booking added",
      "context Voyages removed",
      "external-system Customs added",
      "relationship Customs → Booking (conformist) added",
      "relationship Voyages → Routing (customer-supplier) removed",
    ],
  );
});
