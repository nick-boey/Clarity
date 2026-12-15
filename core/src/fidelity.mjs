// How faithfully one format holds the canonical example: load both, compare field by field.
// A field a format cannot express shows up here as a mismatch, which is evidence for the assessment.

import { fileURLToPath } from "node:url";
import { check } from "./model.mjs";

export const CANONICAL_DIR = fileURLToPath(new URL("../../prototypes/00-yaml/model/", import.meta.url));

export async function loadCanonical() {
  const { load } = await import("../../prototypes/00-yaml/adapter.mjs");
  return check(await load(CANONICAL_DIR)).model;
}

const text = (value) => String(value ?? "").replace(/\s+/g, " ").trim();
const set = (values) => [...values].map(text).sort().join(" | ");
const relationKey = (r) => [r.type, r.target ?? `?${r.targetText}`, r.label ?? "", r.cardinality ?? ""].join(" · ");

/** @returns {{ fields: number, matched: number, mismatches: {where: string, field: string, expected: string, actual: string}[] }} */
export function compare(canonical, actual) {
  const mismatches = [];
  let fields = 0;
  const field = (where, name, expected, got) => {
    fields += 1;
    if (text(expected) !== text(got)) mismatches.push({ where, field: name, expected: text(expected), actual: text(got) });
  };

  field("model", "name", canonical.name, actual.name);
  field("model", "summary", canonical.summary, actual.summary);

  for (const [label, list, compareOne] of [
    ["context", "contexts", (where, c, a) => {
      field(where, "name", c.name, a?.name);
      field(where, "summary", c.summary, a?.summary);
      field(where, "role", c.role, a?.role);
      field(where, "groups (in order)", c.groups.join(" > "), (a?.groups ?? []).join(" > "));
    }],
    ["external system", "externalSystems", (where, c, a) => {
      field(where, "name", c.name, a?.name);
      field(where, "summary", c.summary, a?.summary);
    }],
  ]) {
    const byId = new Map(actual[list].map((x) => [x.id, x]));
    for (const expected of canonical[list]) compareOne(`${label} ${expected.id}`, expected, byId.get(expected.id));
    const known = new Set(canonical[list].map((x) => x.id));
    for (const extra of actual[list]) if (!known.has(extra.id)) field(`${label} ${extra.id}`, "exists", "(absent)", "(present)");
  }

  const relKey = (r) => {
    const ends = [r.upstream, r.downstream];
    if (["shared-kernel", "partnership"].includes(r.pattern)) ends.sort();
    return `${ends.join(" -> ")} (${r.pattern})`;
  };
  const actualRelationships = new Map(actual.contextRelationships.map((r) => [relKey(r), r]));
  for (const expected of canonical.contextRelationships) {
    const got = actualRelationships.get(relKey(expected));
    field(`context relationship ${relKey(expected)}`, "exists", "(present)", got ? "(present)" : "(absent)");
    field(`context relationship ${relKey(expected)}`, "description", expected.description, got?.description);
    actualRelationships.delete(relKey(expected));
  }
  for (const extra of actualRelationships.keys()) field(`context relationship ${extra}`, "exists", "(absent)", "(present)");

  const actualTerms = new Map(actual.terms.map((t) => [t.id, t]));
  for (const expected of canonical.terms) {
    const where = `term ${expected.id}`;
    const got = actualTerms.get(expected.id);
    field(where, "exists", "(present)", got ? "(present)" : "(absent)");
    if (!got) continue;
    field(where, "name", expected.name, got.name);
    field(where, "group", expected.group, got.group);
    field(where, "kind", expected.kind, got.kind);
    field(where, "status", expected.status, got.status);
    field(where, "definition", expected.definition, got.definition);
    field(where, "avoid", set(expected.avoid), set(got.avoid));
    field(where, "replacedBy", expected.replacedBy, got.replacedBy);
    field(where, "relations", set(expected.relations.map(relationKey)), set(got.relations.map(relationKey)));
  }
  const known = new Set(canonical.terms.map((t) => t.id));
  for (const extra of actual.terms) if (!known.has(extra.id)) field(`term ${extra.id}`, "exists", "(absent)", "(present)");

  return { fields, matched: fields - mismatches.length, mismatches };
}

/** The same lint findings, minus where they were found: a format must not lose or invent any. */
export function compareDiagnostics(canonicalDiagnostics, actualDiagnostics) {
  const keyOf = (d) => `${d.code} ${d.term ?? d.message}`;
  const expected = new Set(canonicalDiagnostics.map(keyOf));
  const got = new Set(actualDiagnostics.map(keyOf));
  return {
    missing: [...expected].filter((k) => !got.has(k)),
    extra: [...got].filter((k) => !expected.has(k)),
  };
}
