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
    contextRelationships: [{ upstream: "voyages", downstream: "routing" }],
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

test("a new verb between the same two terms is the term relationship reworded, and a new quantity is said apart", () => {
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
    contextRelationships: [{ upstream: "customs", downstream: "booking" }],
  });
  const changes = compare(before, after).changes.filter((c) => c.kind === "context-map-changed");
  assert.deepEqual(
    changes.map((c) => `${c.what} ${c.subject} ${c.change}`),
    [
      "context Routing changed",
      "context Booking added",
      "context Voyages removed",
      "external-system Customs added",
      "relationship Booking -> Customs added",
      "relationship Routing -> Voyages removed",
    ],
  );
});

const renamed = { renamedFrom: [{ name: "Leg" }] };
const redefined = (before: Model, after: Model): string[] =>
  compare(before, after)
    .changes.filter((c) => c.kind === "term-redefined")
    .map((c) => c.name);

test("a definition that differs only by the name of a renamed term is not redefined", () => {
  const before = model([
    term("Itinerary", { definition: "An ordered chain of **Leg**s for one cargo." }),
    term("Leg", { definition: "One part of an **Itinerary**. A Leg may span several movements." }),
    term("Transshipment", { definition: "Where one **Leg** ends and the next begins. A journey of one Leg has none." }),
  ]);
  const after = model([
    term("Itinerary", { definition: "An ordered chain of **Stretch**es for one cargo." }),
    term("Stretch", {
      definition: "One part of an **Itinerary**. A Stretch may span several movements.",
      ...renamed,
    }),
    term("Transshipment", {
      definition: "Where one **Stretch** ends and the next begins. A journey of one Stretch has none.",
    }),
  ]);
  assert.deepEqual(kinds(compare(before, after).changes), ["term-renamed", "term-amended"]);
});

test("a definition that changed in another way beside a rename is still redefined", () => {
  const before = model([
    term("Itinerary", { definition: "An ordered chain of **Leg**s for one cargo." }),
    term("Leg", { definition: "One part of an **Itinerary**." }),
    term("Transshipment", { definition: "Where one **Leg** ends." }),
    term("Voyage", { definition: "A sailing that carries each **Leg**." }),
  ]);
  const after = model([
    term("Itinerary", { definition: "A planned chain of **Stretch**es for one cargo." }),
    term("Stretch", { definition: "One part of an **Itinerary**.", ...renamed }),
    // One Stretch where there were many, and a mention no longer in bold, are changes too.
    term("Transshipment", { definition: "Where one **Stretch**es ends." }),
    term("Voyage", { definition: "A sailing that carries each Stretch." }),
  ]);
  const change = compare(before, after).changes.find((c) => c.kind === "term-redefined");
  assert.deepEqual(change, {
    kind: "term-redefined",
    term: "routing/itinerary",
    name: "Itinerary",
    from: "An ordered chain of **Leg**s for one cargo.",
    to: "A planned chain of **Stretch**es for one cargo.",
  });
  assert.deepEqual(redefined(before, after), ["Itinerary", "Transshipment", "Voyage"]);
});

test("a renamed term is read in its plural, in plain words and after a or an", () => {
  const before = model([
    term("Entry", { definition: "What an Entry is." }),
    term("Leg", { definition: "What a Leg is." }),
    term("Plan", {
      definition:
        "A Leg, some Legs, **Legs** and **Leg**s, a **Leg**, the Leg's end; an **Entry**, Entries and **Entries**.",
    }),
    term("Legend", { definition: "A Legend is not a Leg, and Legless is no word of ours." }),
  ]);
  const after = (legend: string): Model =>
    model([
      term("Record", { definition: "What a Record is.", renamedFrom: [{ name: "Entry" }] }),
      term("Itinerary Part", { definition: "What an Itinerary Part is.", ...renamed }),
      term("Plan", {
        definition:
          "An Itinerary Part, some Itinerary Parts, **Itinerary Parts** and **Itinerary Part**s, an **Itinerary Part**, the Itinerary Part's end; a **Record**, Records and **Records**.",
      }),
      term("Legend", { definition: legend }),
    ]);
  assert.deepEqual(redefined(before, after("A Legend is not an Itinerary Part, and Legless is no word of ours.")), []);
  // The name inside another word is not the term.
  assert.deepEqual(redefined(before, after("A Legend is not an Itinerary Part, and Itinerary Partless is no word.")), [
    "Legend",
  ]);
});

test("a rename does not hide a change where another term has the old name", () => {
  const models = (own: RawTerm[]): [Model, Model] => [
    model([
      term("Leg"),
      term("Itinerary", { definition: "A chain of **Leg**s." }),
      ...own,
      term("Voyage", { context: "voyages", definition: "A run of **Leg**s." }),
    ]),
    model([
      term("Stretch", { definition: "What a Stretch is.", ...renamed }),
      term("Itinerary", { definition: "A chain of **Stretch**es." }),
      ...own,
      term("Voyage", { context: "voyages", definition: "A run of **Stretch**es." }),
    ]),
  ];
  // Voyages has a Leg of its own, which was not renamed, so its Voyage now names another term.
  const own = term("Leg", { context: "voyages", definition: "One sailing between two ports." });
  assert.deepEqual(redefined(...models([own])), ["Voyage"]);
  // Where the other context has no such term, its mention is of the renamed one.
  assert.deepEqual(redefined(...models([])), []);
});

test("a description in the context map that differs only by the name of a renamed term has not changed", () => {
  const map = (name: string, note = ""): Partial<RawModel> => ({
    summary: `Moving cargo, one ${name} at a time.`,
    contexts: [
      { id: "routing", name: "Routing", role: "core", summary: `Plans each ${name}.` },
      { id: "voyages", name: "Voyages", role: "supporting" },
    ],
    contextRelationships: [
      {
        upstream: "voyages",
        downstream: "routing",
        description: `Routing builds every ${name} on a Voyage.${note}`,
      },
    ],
  });
  const before = model([term("Leg")], map("Leg"));
  const terms = [term("Stretch", { definition: "What a Stretch is.", ...renamed })];
  assert.deepEqual(kinds(compare(before, model(terms, map("Stretch"))).changes), ["term-renamed", "term-amended"]);
  const changes = compare(before, model(terms, map("Stretch", " Voyages owns the times."))).changes;
  assert.deepEqual(changes[0], {
    kind: "context-map-changed",
    what: "relationship",
    change: "changed",
    subject: "Routing -> Voyages",
    fields: [
      {
        field: "description",
        from: "Routing builds every Leg on a Voyage.",
        to: "Routing builds every Stretch on a Voyage. Voyages owns the times.",
      },
    ],
  });
  assert.equal(changes.filter((c) => c.kind === "context-map-changed").length, 1);
});

test("changing a context's parent appears in History without moving its Terms", () => {
  const before = model([term("Leg")]);
  const after = model([term("Leg")], { contexts: [{ ...before.contexts[0], parent: "voyages" }, before.contexts[1]] });
  const { changes } = compare(before, after);
  assert.equal(changes.length, 1);
  assert.equal(changes[0].kind, "context-map-changed");
  assert.deepEqual(changes[0].fields, [{ field: "parent", from: "", to: "voyages" }]);
});

const asks = (text: string, more: object = {}) => ({ context: "routing", text, ...more });
const about = (change: ModelChange): string[] => ("mentions" in change ? change.mentions.map((m) => m.term) : []);

test("an Open Question is asked when it appears and settled when it goes, and names every term it mentions", () => {
  const terms = [term("Itinerary"), term("Leg"), term("Port")];
  const without = model(terms);
  const withOne = model(terms, { openQuestions: [asks("**Leg**: whether an **Itinerary** can have none.")] });
  const [asked, ...more] = compare(without, withOne).changes;
  assert.deepEqual(more, []);
  assert.equal(asked.kind, "question-asked");
  assert.deepEqual(about(asked), ["routing/leg", "routing/itinerary"]);
  const [settled, ...rest] = compare(withOne, without).changes;
  assert.deepEqual(rest, []);
  assert.equal(settled.kind, "question-settled");
  assert.deepEqual(about(settled), ["routing/leg", "routing/itinerary"]);
});

test("a question put in other words is amended, and tells the terms it mentioned before and mentions now", () => {
  const terms = [term("Itinerary"), term("Leg"), term("Port")];
  const before = model(terms, { openQuestions: [asks("**Leg**: whether an **Itinerary** can have none.")] });
  const after = model(terms, {
    openQuestions: [asks("**Leg**: whether an **Itinerary** can have none at a **Port**.")],
  });
  const [amended, ...rest] = compare(before, after).changes;
  assert.deepEqual(rest, []);
  assert.ok(amended.kind === "question-amended");
  assert.deepEqual(
    amended.fields.map((f) => f.field),
    ["wording"],
  );
  assert.deepEqual(about(amended), ["routing/leg", "routing/itinerary", "routing/port"]);
});

test("questions that open alike and ask different things are not one question", () => {
  const terms = [term("Leg")];
  const before = model(terms, { openQuestions: [asks("**Leg**: how long."), asks("**Leg**: how wide.")] });
  const after = model(terms, { openQuestions: [asks("**Leg**: how high.")] });
  assert.deepEqual(kinds(compare(before, after).changes), ["question-settled", "question-settled", "question-asked"]);
});

test("a question is the same one when a term it mentions is renamed, and settled when a term leaves with it", () => {
  const openQuestions = [asks("**Stretch**: how long one can be.")];
  const before = model([term("Itinerary"), term("Stretch")], { openQuestions });
  const after = model([term("Itinerary"), term("Leg", { renamedFrom: [{ name: "Stretch" }] })], {
    openQuestions: [asks("**Leg**: how long one can be.")],
  });
  assert.ok(!kinds(compare(before, after).changes).some((kind) => kind.startsWith("question-")));
  const [removed, settled] = compare(before, model([term("Itinerary")])).changes;
  assert.equal(removed.kind, "term-removed");
  assert.equal(settled.kind, "question-settled");
  assert.deepEqual(about(settled), ["routing/stretch"]);
});

test("a question asked of another context, or given an answer to choose from, is amended", () => {
  const terms = [term("Leg")];
  const before = model(terms, { openQuestions: [asks("**Leg**: how long.")] });
  const after = model(terms, {
    openQuestions: [asks("**Leg**: how long.", { askedOf: "voyages", options: ["A day."] })],
  });
  const [amended] = compare(before, after).changes;
  assert.ok(amended.kind === "question-amended");
  assert.deepEqual(amended.fields, [
    { field: "asked of", from: "Routing", to: "Voyages" },
    { field: "options", from: "", to: "A day." },
  ]);
});

test("a question answered in the commit that asks another of the same term is settled", () => {
  const terms = [term("Leg")];
  const before = model(terms, { openQuestions: [asks("**Leg**: how long is it?")] });
  const after = model(terms, { openQuestions: [asks("**Leg**: who owns one?")] });
  assert.deepEqual(kinds(compare(before, after).changes), ["question-settled", "question-asked"]);
});

test("a slip put right is an amendment, whether or not the question opens with a term", () => {
  const terms = [term("Leg")];
  for (const [was, is] of [
    ["How lng is a **Leg**?", "How long is a **Leg**?"],
    ["**Leg**: how lng?", "**Leg**: how long?"],
  ]) {
    const before = model(terms, { openQuestions: [asks(was)] });
    const after = model(terms, { openQuestions: [asks(is)] });
    assert.deepEqual(kinds(compare(before, after).changes), ["question-amended"]);
  }
});

test("the same words asked of another term are another question", () => {
  const terms = [term("Leg"), term("Port")];
  const before = model(terms, { openQuestions: [asks("**Leg**: how long is it?")] });
  const after = model(terms, { openQuestions: [asks("**Port**: how long is it?")] });
  assert.deepEqual(kinds(compare(before, after).changes), ["question-settled", "question-asked"]);
});

test("each of several reworded questions goes to the one most like it, across a rename", () => {
  const before = model([term("Stretch")], {
    openQuestions: [asks("**Stretch**: how long one can be."), asks("**Stretch**: who may change one.")],
  });
  const after = model([term("Leg", { renamedFrom: [{ name: "Stretch" }] })], {
    openQuestions: [asks("**Leg**: who can change one."), asks("**Leg**: how long one may be.")],
  });
  const amended = compare(before, after).changes.filter((c) => c.kind === "question-amended");
  assert.deepEqual(
    new Map(amended.map((c) => [c.fields[0].from, c.fields[0].to])),
    new Map([
      ["**Stretch**: how long one can be.", "**Leg**: how long one may be."],
      ["**Stretch**: who may change one.", "**Leg**: who can change one."],
    ]),
  );
});
