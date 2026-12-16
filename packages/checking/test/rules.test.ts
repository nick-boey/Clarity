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
