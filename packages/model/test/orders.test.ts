import assert from "node:assert/strict";
import { test } from "node:test";
import { dependencyOrder, narrativeOrder, normalise, step, termsInOrder } from "../src/model.ts";
import type { Model, RawTerm } from "../src/model.ts";

const term = (name: string, group: string, definition: string, isA?: string): RawTerm => ({
  context: "Shipping",
  name,
  group,
  definition,
  ...(isA ? { relations: [{ type: "is-a", target: isA }] } : {}),
});

/** A context written as a person would explain it: what it is about, what that is made of, what is done with it. */
function shipping(): Model {
  return normalise({
    contexts: [{ name: "Shipping" }],
    terms: [
      term("Cargo", "Booking", "The goods a customer books, which travel by an **Itinerary**."),
      term("Itinerary", "Routes", "An ordered list of **Leg**s."),
      term("Leg", "Routes", "One voyage between two **Location**s."),
      term("Location", "Routes", "A place a ship can call at."),
      term("Handling Event", "Handling", "Something done to a **Cargo** at a **Location**."),
      term("Unload", "Handling", "The taking of goods off a ship.", "Handling Event"),
    ],
  }).model;
}

const names = (terms: { name: string }[]): string[] => terms.map((t) => t.name);

test("the Narrative Order is the groups and their terms as they are written", () => {
  const model = shipping();
  assert.deepEqual(names(narrativeOrder(model, { context: "shipping" })), [
    "Cargo",
    "Itinerary",
    "Leg",
    "Location",
    "Handling Event",
    "Unload",
  ]);
  assert.deepEqual(names(narrativeOrder(model, { context: "shipping", group: "Routes" })), [
    "Itinerary",
    "Leg",
    "Location",
  ]);
});

test("the Narrative Order keeps a group together where its terms were written apart", () => {
  const model = shipping();
  model.terms.push({ ...model.terms[0], id: "shipping/customer", name: "Customer", group: "Booking" });
  assert.deepEqual(names(narrativeOrder(model, { context: "shipping" })).slice(0, 3), [
    "Cargo",
    "Customer",
    "Itinerary",
  ]);
});

test("the Dependency Order puts each term after the terms it mentions and the term it is a kind of", () => {
  const model = shipping();
  assert.deepEqual(names(dependencyOrder(model, { context: "shipping" })), [
    "Location",
    "Leg",
    "Itinerary",
    "Cargo",
    "Handling Event",
    "Unload",
  ]);
  // It is not the Narrative Order turned round: Handling Event is last in both.
  assert.notDeepEqual(
    names(dependencyOrder(model, { context: "shipping" })),
    names(narrativeOrder(model, { context: "shipping" })).toReversed(),
  );
});

test("the Dependency Order of a group is that of its context with the other groups left out", () => {
  const model = shipping();
  assert.deepEqual(names(termsInOrder(model, "dependency", { context: "shipping", group: "Routes" })), [
    "Location",
    "Leg",
    "Itinerary",
  ]);
});

test("where terms depend on each other in a circle, the one written first comes after the others", () => {
  const model = normalise({
    contexts: [{ name: "Shipping" }],
    terms: [
      term("Itinerary", "Routes", "An ordered list of **Leg**s."),
      term("Leg", "Routes", "One stretch of an **Itinerary**."),
      term("Voyage", "Routes", "A sailing that a **Leg** is made on."),
    ],
  }).model;
  assert.deepEqual(names(dependencyOrder(model, { context: "shipping" })), ["Leg", "Itinerary", "Voyage"]);
});

test("a step gives the term either side, and nothing past either end", () => {
  const model = shipping();
  const ordered = dependencyOrder(model, { context: "shipping" });
  const middle = step(ordered, "shipping/leg");
  assert.deepEqual(
    [middle?.previous?.name, middle?.next?.name, middle?.position, middle?.of],
    ["Location", "Itinerary", 2, 6],
  );
  assert.equal(step(ordered, "shipping/location")?.previous, null);
  assert.equal(step(ordered, "shipping/unload")?.next, null);
  assert.equal(step(ordered, "shipping/nothing"), null);
});
