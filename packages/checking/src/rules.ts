// The Rules: the tests that hold for any Authored Format, because they are about the model and
// not its files. Each is listed in docs/model.md.

import {
  CARDINALITIES,
  KINDS,
  PATTERNS,
  RELATION_TYPES,
  ROLES,
  SEPARATE_WAYS,
  STATUSES,
  UNKNOWN_PATTERN,
  patternMeant,
} from "@clarity/model";
import type { Finding, Model, Relation, Severity, Source, Term } from "@clarity/model";

type Between = (a: string, b: string) => boolean;

const says = (relation: Relation): string => (relation.type === "verb" ? relation.verb : null) ?? relation.type;

export function applyRules(model: Model, areRelated: Between, areApart: Between = () => false): Finding[] {
  const diagnostics: Finding[] = [];
  const report = (severity: Severity, code: string, message: string, term?: Term | null, at?: Source | null): void => {
    const where = at ?? term?.source;
    diagnostics.push({
      severity,
      code,
      message,
      ...(where?.file ? { file: where.file } : {}),
      ...(where?.line ? { line: where.line } : {}),
      ...(term?.id ? { term: term.id } : {}),
    });
  };

  const byId = new Map(model.terms.map((t) => [t.id, t]));
  const contextName = (id: string): string => model.contexts.find((c) => c.id === id)?.name ?? id;
  const unrelated = (a: string, b: string): string =>
    areApart(a, b)
      ? "the Context Map says the two contexts go separate ways"
      : "the Context Map does not relate the two contexts";

  for (const context of model.contexts) {
    if (context.role && !ROLES.includes(context.role)) {
      report(
        "error",
        "invalid-value",
        `Context "${context.name}" has role "${context.role}"; use one of ${ROLES.join(", ")}.`,
        null,
        context.source,
      );
    }
  }
  for (const r of model.contextRelationships) {
    if (
      r.pattern === SEPARATE_WAYS &&
      model.contextRelationships.some(
        (o) =>
          o.pattern !== SEPARATE_WAYS &&
          [o.upstream, o.downstream].includes(r.upstream) &&
          [o.upstream, o.downstream].includes(r.downstream),
      )
    ) {
      report(
        "warning",
        "contradictory-relationship",
        `${contextName(r.upstream)} and ${contextName(r.downstream)} are said to go separate ways, and another relationship joins them. One of the two is wrong.`,
        null,
        r.source,
      );
    }
    if (r.pattern === UNKNOWN_PATTERN) {
      report(
        "warning",
        "unknown-pattern",
        `${contextName(r.upstream)} and ${contextName(r.downstream)} are related, and how they work together is marked unknown. A Domain Owner has yet to choose the pattern.`,
        null,
        r.source,
      );
    }
    if (!r.pattern || !PATTERNS.includes(r.pattern)) {
      const meant = r.pattern ? patternMeant(r.pattern) : null;
      const advice =
        meant?.how === "spelling"
          ? `write it "${meant.pattern}". Each pattern is spelt one way: ${PATTERNS.join(", ")}.`
          : meant
            ? `that is not a pattern. The nearest is "${meant.pattern}"; if that is not what is meant, use one of ${PATTERNS.join(", ")}.`
            : `use one of ${PATTERNS.join(", ")}.`;
      report(
        "error",
        "invalid-value",
        `The relationship ${r.upstream} -> ${r.downstream} has pattern "${r.pattern}"; ${advice}`,
        null,
        r.source,
      );
    }
  }

  const touched = new Set<string>();
  /** The contexts in which some term states a relation. */
  const stating = new Set<string>();
  const orphans = new Map<string, Term[]>();
  for (const term of model.terms) {
    if (term.relations.length) stating.add(term.context);
    for (const relation of term.relations) {
      if (relation.target) {
        touched.add(term.id);
        touched.add(relation.target);
      }
    }
    for (const mention of term.mentions) if (mention.target) touched.add(mention.target);
    if (term.replacedBy) {
      touched.add(term.id);
      touched.add(term.replacedBy);
    }
  }

  for (const term of model.terms) {
    if (!term.definition) report("error", "missing-definition", `"${term.name}" has no definition.`, term);
    if (!KINDS.includes(term.kind))
      report("error", "invalid-value", `"${term.name}" has kind "${term.kind}"; use one of ${KINDS.join(", ")}.`, term);
    if (!STATUSES.includes(term.status))
      report(
        "error",
        "invalid-value",
        `"${term.name}" has status "${term.status}"; use one of ${STATUSES.join(", ")}.`,
        term,
      );

    if (term.status === "deprecated" && !term.replacedBy) {
      report(
        "warning",
        "deprecated-without-replacement",
        `"${term.name}" is deprecated and names no term to use instead.`,
        term,
      );
    }
    for (const former of term.renamedFrom) {
      const still = model.terms.find(
        (t) => t !== term && t.context === former.context && t.name.toLowerCase() === former.name.toLowerCase(),
      );
      if (still) {
        report(
          "warning",
          "renamed-from-current",
          `"${term.name}" says it was renamed from "${former.name}", but "${former.name}" is still a term in ${contextName(still.context)}. If one gave way to the other, deprecate "${former.name}" and name "${term.name}" as its replacement.`,
          term,
        );
      }
    }
    if (term.status === "proposed") {
      report(
        "info",
        "proposed-term",
        `"${term.name}" (${contextName(term.context)}) is proposed and not yet accepted.`,
        term,
      );
    }

    for (const relation of term.relations) {
      const at = relation.source ?? term.source;
      if (!RELATION_TYPES.includes(relation.type)) {
        report(
          "error",
          "invalid-value",
          `"${term.name}" has a relation of type "${relation.type}"; use one of ${RELATION_TYPES.join(", ")}.`,
          term,
          at,
        );
      }
      if (relation.type === "verb" && !relation.verb) {
        report(
          "error",
          "invalid-value",
          `"${term.name}" -> "${relation.targetText}" has no verb to say how the two are related.`,
          term,
          at,
        );
      }
      if (relation.cardinality != null && !CARDINALITIES.includes(relation.cardinality)) {
        report(
          "error",
          "invalid-value",
          `"${term.name}" -> "${relation.targetText}" has cardinality "${relation.cardinality}"; use one of ${CARDINALITIES.join(", ")}.`,
          term,
          at,
        );
      }
      const target = relation.target ? byId.get(relation.target) : undefined;
      if (!target) continue;
      if (target.status === "deprecated" && term.status !== "deprecated") {
        report(
          "warning",
          "uses-deprecated",
          `"${term.name}" ${says(relation)} "${target.name}", which is deprecated.`,
          term,
          at,
        );
      }
      if (!areRelated(term.context, target.context)) {
        report(
          "warning",
          "unrelated-mention",
          `"${term.name}" (${contextName(term.context)}) ${says(relation)} "${target.name}" (${contextName(target.context)}), but ${unrelated(term.context, target.context)}.`,
          term,
          at,
        );
      }
    }

    for (const mention of term.mentions) {
      const target = mention.target ? byId.get(mention.target) : undefined;
      if (!target) {
        report(
          "warning",
          "undefined-mention",
          `The definition of "${term.name}" mentions **${mention.text}**, which is not a term.`,
          term,
        );
        continue;
      }
      if (target.status === "deprecated" && term.status !== "deprecated") {
        report(
          "warning",
          "uses-deprecated",
          `The definition of "${term.name}" mentions "${target.name}", which is deprecated.`,
          term,
        );
      }
      if (!areRelated(term.context, target.context)) {
        report(
          "warning",
          "unrelated-mention",
          `The definition of "${term.name}" (${contextName(term.context)}) mentions "${target.name}" (${contextName(target.context)}), but ${unrelated(term.context, target.context)}.`,
          term,
        );
      }
    }

    const ownNames = new Set(
      model.terms.filter((t) => t.context === term.context && t !== term).map((t) => t.name.toLowerCase()),
    );
    for (const word of term.avoid) {
      if (ownNames.has(word.toLowerCase())) {
        report(
          "warning",
          "avoid-collides",
          `"${term.name}" says to avoid "${word}", but "${word}" is a term in the same context.`,
          term,
        );
      }
    }

    if (!touched.has(term.id) && term.status !== "deprecated") {
      if (stating.has(term.context)) {
        report(
          "warning",
          "orphan-term",
          `"${term.name}" (${contextName(term.context)}) takes part in no relation and no definition mentions it.`,
          term,
        );
      } else orphans.set(term.context, [...(orphans.get(term.context) ?? []), term]);
    }
  }

  // A context that states no relation yet has not been given its relations, so every term nothing
  // mentions would be an orphan. They are reported once, for the context, until it states its first.
  for (const [context, terms] of orphans) {
    const names = terms.slice(0, 3).map((t) => `"${t.name}"`);
    const more = terms.length - names.length;
    report(
      "warning",
      "orphan-term",
      `${contextName(context)} states no relation yet, and no definition mentions ${terms.length === 1 ? names[0] : `${terms.length} of its terms (${names.join(", ")}${more ? ` and ${more} more` : ""})`}. Each is reported on its own once the context states a relation.`,
      null,
      model.contexts.find((c) => c.id === context)?.source ?? terms[0].source,
    );
  }

  // is-a must not loop.
  const parents = new Map(
    model.terms.map(
      (t) => [t.id, t.relations.flatMap((r) => (r.type === "is-a" && r.target ? [r.target] : []))] as const,
    ),
  );
  const state = new Map<string, "open" | "done">();
  const visit = (id: string, path: string[]): void => {
    if (state.get(id) === "done") return;
    if (state.get(id) === "open") {
      const loop = [...path.slice(path.indexOf(id)), id].map((x) => byId.get(x)?.name ?? x).join(" -> ");
      report("error", "is-a-cycle", `is-a relations form a loop: ${loop}.`, byId.get(id));
      return;
    }
    state.set(id, "open");
    for (const parent of parents.get(id) ?? []) visit(parent, [...path, id]);
    state.set(id, "done");
  };
  for (const id of parents.keys()) visit(id, []);

  // The same name in several contexts is normal in DDD; list each so a person can confirm it.
  const byName = new Map<string, Term[]>();
  for (const term of model.terms) {
    const k = term.name.toLowerCase();
    byName.set(k, [...(byName.get(k) ?? []), term]);
  }
  for (const sharing of byName.values()) {
    const contexts = [...new Set(sharing.map((t) => t.context))];
    if (contexts.length > 1) {
      // Reported once, against the same term whatever order the files were read in.
      contexts.sort();
      sharing.sort((a, b) => a.context.localeCompare(b.context));
      report(
        "info",
        "shared-name",
        `"${sharing[0].name}" is defined in ${contexts.map(contextName).join(" and ")}, each with its own meaning.`,
        sharing[0],
      );
    }
  }

  return diagnostics;
}
