import assert from "node:assert/strict";
import { test } from "node:test";
import type { Finding, RawModel, RawTerm } from "@clarity/model";
import { check } from "../src/check.ts";

const CONTEXTS = ["Billing", "Booking", "Handling", "Routing", "Tracking"];

/** A model as a glossary brought in from elsewhere gives it: many terms, each defined, and no relations. */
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

test("a model of several hundred terms and no relations reports its orphans once for each context", () => {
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
    assert.match(finding.message, /states no relation yet, and no definition mentions 90 of its terms/);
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

test("a context with no relations whose terms all mention one another has no orphans", () => {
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
function twoContexts(patterns: string[], extra: Partial<RawModel> = {}): RawModel {
  return {
    name: "Shipping",
    contexts: [{ name: "Voyages" }, { name: "Routing" }],
    contextRelationships: [{ upstream: "Voyages", downstream: "Routing", patterns }],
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

test("a relationship may have one pattern for each end", () => {
  for (const patterns of [
    ["open-host-service", "conformist"],
    ["open-host-service", "published-language", "anticorruption-layer"],
    ["published-language"],
    ["customer-supplier", "published-language"],
  ]) {
    const { model, diagnostics } = check({ model: twoContexts(patterns), diagnostics: [] });
    assert.deepEqual(model.contextRelationships[0].patterns, patterns);
    assert.deepEqual(
      diagnostics.filter((d) => d.severity !== "info"),
      [],
      patterns.join(", "),
    );
  }
});

test("a Translator that gives one pattern is still read", () => {
  const raw = twoContexts([]);
  raw.contextRelationships = [{ upstream: "Voyages", downstream: "Routing", pattern: "conformist" }];
  const { model } = check({ model: raw, diagnostics: [] });
  assert.deepEqual(model.contextRelationships[0].patterns, ["conformist"]);
});

test("patterns that do not fit together are reported", () => {
  const severities = (patterns: string[]): string[] =>
    found(twoContexts(patterns, { allowedPatterns: ["partnership", "shared-kernel"] }), "patterns-disagree").map(
      (d) => d.severity,
    );
  assert.deepEqual(severities(["conformist", "anticorruption-layer"]), ["error"]);
  assert.deepEqual(severities(["partnership", "conformist"]), ["error"]);
  assert.deepEqual(severities(["shared-kernel", "partnership"]), ["error"]);
  assert.deepEqual(severities(["customer-supplier", "conformist"]), ["error"]);
  assert.deepEqual(severities(["customer-supplier", "open-host-service"]), ["warning"]);
  assert.deepEqual(severities(["customer-supplier", "anticorruption-layer"]), ["warning"]);
  const [finding] = found(twoContexts(["conformist", "anticorruption-layer"]), "patterns-disagree");
  assert.match(finding.message, /^Voyages and Routing: "conformist" says Routing takes the language of Voyages/);
});

test("each pattern of a relationship is checked for its spelling", () => {
  const [finding] = found(twoContexts(["open-host-service", "ACL"]), "invalid-value");
  assert.match(finding.message, /has pattern "ACL"; write it "anticorruption-layer"/);
});

test("shared kernel and partnership are reported until the model allows them", () => {
  for (const pattern of ["shared-kernel", "partnership"]) {
    const [finding, ...rest] = found(twoContexts([pattern]), "pattern-not-allowed");
    assert.equal(finding.severity, "warning");
    assert.match(finding.message, new RegExp(`allow-patterns: ${pattern}`));
    assert.deepEqual(rest, []);
    assert.deepEqual(found(twoContexts([pattern], { allowedPatterns: [pattern] }), "pattern-not-allowed"), []);
  }
  // Allowing one does not allow the other.
  assert.equal(
    found(twoContexts(["partnership"], { allowedPatterns: ["shared-kernel"] }), "pattern-not-allowed").length,
    1,
  );
  assert.deepEqual(found(twoContexts(["customer-supplier"]), "pattern-not-allowed"), []);
});

test("a relation that crosses a boundary points upstream", () => {
  const downstream = (patterns: string[], extra: Partial<RawModel> = {}): Finding[] => {
    const raw = twoContexts(patterns, { allowedPatterns: ["partnership", "shared-kernel"], ...extra });
    // The upstream term now states a relation to the downstream one.
    raw.terms![0].relations = [{ type: "verb", label: "carries", target: "Routing/Leg" }];
    return found(raw, "relation-points-downstream");
  };
  // Pointing upstream is what every one-way pattern expects.
  assert.deepEqual(found(twoContexts(["customer-supplier"]), "relation-points-downstream"), []);

  for (const patterns of [["customer-supplier"], ["conformist"], ["open-host-service", "anticorruption-layer"]]) {
    const [finding, ...rest] = downstream(patterns);
    assert.equal(finding.severity, "warning");
    assert.equal(finding.term, "voyages/voyage");
    assert.match(finding.message, /the Context Map has Voyages upstream of Routing/);
    assert.match(finding.message, /State the relation from "Leg"/);
    assert.deepEqual(rest, []);
  }
  // Where neither end is upstream, a relation may point either way.
  for (const pattern of ["partnership", "shared-kernel", "unknown"]) assert.deepEqual(downstream([pattern]), []);
  // So it may where each context is upstream of the other, in a relationship of its own.
  assert.deepEqual(
    downstream(["customer-supplier"], {
      contextRelationships: [
        { upstream: "Voyages", downstream: "Routing", patterns: ["customer-supplier"] },
        { upstream: "Routing", downstream: "Voyages", patterns: ["customer-supplier"] },
      ],
    }),
    [],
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
