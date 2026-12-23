import assert from "node:assert/strict";
import { test } from "node:test";
import type { Finding, RawModel, RawTerm } from "@clarity/model";
import { crossings, outsideTermsOf } from "@clarity/model";
import { check } from "../src/check.ts";

const CONTEXTS = ["Billing", "Booking", "Handling", "Routing", "Tracking"];

/** A model as a glossary brought in from elsewhere gives it: many terms, each defined, and no term relationship. */
function withoutRelations(termsInEach: number): RawModel {
  const terms: RawTerm[] = CONTEXTS.flatMap((context) =>
    Array.from({ length: termsInEach }, (_, i) => ({
      context,
      name: `${context} Term ${i + 1}`,
      definition: `What term ${i + 1} of ${context} means.`,
    })),
  );
  return { name: "Shipping", contexts: CONTEXTS.map((name) => ({ name })), terms };
}

const orphans = (diagnostics: Finding[]): Finding[] => diagnostics.filter((d) => d.code === "orphan-term");

test("a model of several hundred terms and no term relationships reports its orphans once for each context", () => {
  const raw = withoutRelations(90);
  // The warnings that matter must not be buried: one word to avoid is itself a term.
  raw.terms![0].avoid = ["Billing Term 2"];
  const { model, diagnostics } = check({ model: raw, diagnostics: [] });
  assert.equal(model.terms.length, 450);

  const warnings = diagnostics.filter((d) => d.severity === "warning");
  assert.equal(orphans(diagnostics).length, CONTEXTS.length);
  assert.equal(warnings.length, CONTEXTS.length + 1);
  assert.ok(warnings.some((d) => d.code === "avoid-collides"));
  for (const finding of orphans(diagnostics)) {
    assert.equal(finding.severity, "warning");
    assert.equal(finding.term, undefined);
    assert.match(finding.message, /states no term relationship yet, and no definition mentions 90 of its terms/);
  }
});

test("once a context states a relation, each of its orphans is reported on its own", () => {
  const raw = withoutRelations(4);
  raw.terms![0].relations = [{ type: "verb", label: "has", target: "Billing Term 2" }];
  const { diagnostics } = check({ model: raw, diagnostics: [] });

  const billing = orphans(diagnostics).filter((d) => d.term?.startsWith("billing/"));
  assert.deepEqual(
    billing.map((d) => d.term),
    ["billing/billing-term-3", "billing/billing-term-4"],
  );
  // The other contexts still state none, and are still reported once each.
  assert.equal(orphans(diagnostics).length, 2 + CONTEXTS.length - 1);
});

test("a context with no term relationships whose terms all mention one another has no orphans", () => {
  const { diagnostics } = check({
    model: {
      contexts: [{ name: "Routing" }],
      terms: [
        { context: "Routing", name: "Itinerary", definition: "A list of **Leg**s." },
        { context: "Routing", name: "Leg", definition: "One stretch of an **Itinerary**." },
      ],
    },
    diagnostics: [],
  });
  assert.deepEqual(orphans(diagnostics), []);
});

/** Two contexts, a relationship between them, and one term in each for relations to join. */
function twoContexts(extra: Partial<RawModel> = {}): RawModel {
  return {
    name: "Shipping",
    contexts: [{ name: "Voyages" }, { name: "Routing" }],
    // Routing needs Voyages.
    contextRelationships: [{ upstream: "Voyages", downstream: "Routing" }],
    terms: [
      { context: "Voyages", name: "Voyage", definition: "One sailing of a ship." },
      {
        context: "Routing",
        name: "Leg",
        definition: "One stretch of a route.",
        relations: [{ type: "verb", label: "is sailed on", target: "Voyages/Voyage" }],
      },
    ],
    ...extra,
  };
}

const found = (raw: RawModel, code: string): Finding[] =>
  check({ model: raw, diagnostics: [] }).diagnostics.filter((d) => d.code === code);

test("a relationship that crosses a boundary points at the context that is needed", () => {
  const downstream = (extra: Partial<RawModel> = {}): Finding[] => {
    const raw = twoContexts(extra);
    // The term of the needed context now states a relationship to a term of the one that needs it.
    raw.terms![0].relations = [{ type: "verb", label: "carries", target: "Routing/Leg" }];
    return found(raw, "relationship-points-downstream");
  };
  // Pointing at what is needed is what the Context Map expects.
  assert.deepEqual(found(twoContexts(), "relationship-points-downstream"), []);

  const [finding, ...rest] = downstream();
  assert.equal(finding.severity, "warning");
  assert.equal(finding.term, "voyages/voyage");
  assert.match(finding.message, /the Context Map says Routing needs Voyages and not the other way round/);
  assert.match(finding.message, /State the relationship from "Leg"/);
  assert.deepEqual(rest, []);

  // Where each needs the other, a relationship may point either way.
  assert.deepEqual(
    downstream({ contextRelationships: [{ upstream: "Voyages", downstream: "Routing", mutual: true }] }),
    [],
  );
  // So it may where each context needs the other in a relationship of its own.
  assert.deepEqual(
    downstream({
      contextRelationships: [
        { upstream: "Voyages", downstream: "Routing" },
        { upstream: "Routing", downstream: "Voyages" },
      ],
    }),
    [],
  );
});

test("where a model declares its Outside Terms, a name resolves in its own context and among those, and nowhere else", () => {
  const model = (
    outsideTerms: RawModel["outsideTerms"],
    definition = "One stretch of a route, on one **Voyage**.",
  ): RawModel =>
    twoContexts({
      outsideTerms,
      terms: [
        { context: "Voyages", name: "Voyage", definition: "One sailing of a ship." },
        { context: "Routing", name: "Leg", definition },
      ],
    });
  const told = (raw: RawModel): string[] =>
    check({ model: raw, diagnostics: [] })
      .diagnostics.filter((d) => d.severity !== "info" && d.code !== "orphan-term")
      .map((d) => d.code);
  const target = (raw: RawModel): string | null | undefined =>
    check({ model: raw, diagnostics: [] }).model.terms.find((t) => t.name === "Leg")?.mentions[0]?.target;

  // An Authored Format that declares none: the name is looked for in every context.
  assert.equal(target(model(undefined)), "voyages/voyage");
  assert.deepEqual(told(model(undefined)), []);

  // One that declares them, and has declared this one.
  const declared = model([{ context: "Routing", from: "Voyages", name: "Voyage", note: "Only one with cargo." }]);
  assert.equal(target(declared), "voyages/voyage");
  assert.deepEqual(told(declared), []);
  assert.deepEqual(check({ model: declared, diagnostics: [] }).model.outsideTerms, [
    { context: "routing", from: "voyages", name: "Voyage", target: "voyages/voyage", note: "Only one with cargo." },
  ]);

  // One that declares them, and has not: the mention points at nothing, and no second finding says so again.
  assert.equal(target(model([])), null);
  assert.deepEqual(told(model([])), ["undeclared-outside-term"]);

  // Declared and not used.
  assert.deepEqual(told(model([{ context: "Routing", from: "Voyages", name: "Voyage" }], "One stretch of a route.")), [
    "unused-outside-term",
  ]);
});

test("what crosses a boundary is gathered by the two contexts and the way it points", () => {
  const raw = twoContexts({
    terms: [
      { context: "Voyages", name: "Voyage", definition: "One sailing of a ship." },
      { context: "Voyages", name: "Port Call", definition: "A stop on a **Voyage**." },
      {
        context: "Routing",
        name: "Leg",
        definition: "One stretch of a route, on one **Voyage** between two **Port Call**s.",
        relations: [{ type: "verb", label: "is sailed on", target: "Voyages/Voyage" }],
      },
    ],
  });
  const { model } = check({ model: raw, diagnostics: [] });
  assert.deepEqual(
    crossings(model).map((c) => [
      c.from,
      c.to,
      c.relationships.map((r) => `${r.from.name} ${r.relation.verb} ${r.target.name}`),
      // A mention of a term the same term states a relationship to is not counted twice.
      c.mentions.map((m) => `${m.from.name} mentions ${m.target.name}`),
    ]),
    [["routing", "voyages", ["Leg is sailed on Voyage"], ["Leg mentions Port Call"]]],
  );
  assert.deepEqual(
    outsideTermsOf(model, "routing").map((o) => [o.term.name, o.declared]),
    [
      ["Voyage", false],
      ["Port Call", false],
    ],
  );
});

const breaks = (diagnostics: Finding[]): Finding[] => diagnostics.filter((d) => d.code === "narrative-break");

/** One context whose terms are given as [name, group, definition], in the order they are written. */
function written(terms: [string, string, string][]): RawModel {
  return {
    contexts: [{ name: "Shipping" }],
    terms: terms.map(([name, group, definition]) => ({ context: "Shipping", name, group, definition })),
  };
}

test("a context written from what it is about to what it is made of has no break in its Narrative Order", () => {
  const { diagnostics } = check({
    model: written([
      ["Cargo", "Booking", "The goods a customer books, which travel by an **Itinerary**."],
      ["Itinerary", "Booking", "An ordered list of **Leg**s."],
      ["Leg", "Booking", "One voyage between two **Location**s."],
      ["Location", "Booking", "A place a ship can call at."],
      ["Handling Event", "Handling", "Something done to a **Cargo** at a **Location**."],
    ]),
    diagnostics: [],
  });
  assert.deepEqual(breaks(diagnostics), []);
});

test("a term written before everything it is tied to is a break, unless the term after it uses it", () => {
  const model = written([
    ["Cargo", "Booking", "The goods a customer books, which travel by an **Itinerary**."],
    ["Location", "Booking", "A place a ship can call at."],
    ["Itinerary", "Booking", "An ordered list of **Leg**s."],
    ["Leg", "Booking", "One voyage between two **Location**s."],
  ]);
  const broken = breaks(check({ model, diagnostics: [] }).diagnostics);
  assert.equal(broken.length, 1);
  assert.equal(broken[0].severity, "warning");
  assert.equal(broken[0].term, "shipping/location");
  assert.match(broken[0].message, /"Location".*The first is "Leg"/);

  // Written straight before the term that uses it, the same word is introduced and not stranded.
  const [cargo, location, itinerary, leg] = model.terms!;
  const mended = check({ model: { ...model, terms: [cargo, itinerary, location, leg] }, diagnostics: [] });
  assert.deepEqual(breaks(mended.diagnostics), []);
});

test("a group written before every group its terms are tied to is a break", () => {
  const { diagnostics } = check({
    model: written([
      ["Cargo", "Booking", "The goods a customer books."],
      ["Tariff", "Billing", "The price list a **Charge** is taken from."],
      ["Customer", "People", "Whoever books a **Cargo**."],
      ["Charge", "Money", "An amount owed for a **Cargo**."],
    ]),
    diagnostics: [],
  });
  const broken = breaks(diagnostics);
  assert.equal(broken.length, 1);
  assert.match(broken[0].message, /The group "Billing".*The first is "Money"/);
});

test("an Open Question without a title, or with one that another has, is a Warning", () => {
  const { model, diagnostics } = check({
    model: {
      contexts: [{ name: "Routing" }, { name: "Tracking" }],
      openQuestions: [
        { context: "Routing", text: "**Length**: how long." },
        { context: "Routing", text: "length : who decides." },
        { context: "Tracking", text: "Length: how long." },
        { context: "Routing", text: "What do we sail at 10:30?" },
        { context: "Routing", text: `${"A long way round ".repeat(6)}: is this a title?` },
      ],
      terms: [],
    },
    diagnostics: [],
  });
  const [first, second, third] = model.openQuestions;
  assert.match(first.id, /^routing\/[0-9a-f]{8}$/);
  assert.equal(first.id, second.id);
  // The same title in another context is another question.
  assert.equal(third.id, first.id.replace("routing/", "tracking/"));
  assert.deepEqual(
    diagnostics.map((d) => d.code).filter((code) => code.endsWith("-question") && code !== "open-question"),
    ["duplicate-question", "untitled-question", "untitled-question"],
  );
});
