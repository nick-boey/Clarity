// The Rules: the tests that hold for any Authored Format, because they are about the model and
// not its files. Each is listed in docs/model.md.

import {
  CARDINALITIES,
  DOWNSTREAM_PATTERNS,
  GUARDED_PATTERNS,
  KINDS,
  PATTERNS,
  RELATION_TYPES,
  ROLES,
  SEPARATE_WAYS,
  STATUSES,
  SYMMETRIC_PATTERNS,
  UNKNOWN_PATTERN,
  UNREVIEWED,
  isOneWay,
  narrativeOrder,
  patternMeant,
} from "@clarity/model";
import type { Finding, Model, Relation, Severity, Source, Term } from "@clarity/model";

type Between = (a: string, b: string) => boolean;

const says = (relation: Relation): string => (relation.type === "verb" ? relation.verb : null) ?? relation.type;

export function applyRules(model: Model, areRelated: Between, areApart: Between = () => false): Finding[] {
  const diagnostics: Finding[] = [];
  const report = (
    severity: Severity,
    code: string,
    message: string,
    term?: Term | null,
    at?: Source | null,
    context?: string,
  ): void => {
    const where = at ?? term?.source;
    const about = context ?? term?.context;
    diagnostics.push({
      severity,
      code,
      message,
      ...(where?.file ? { file: where.file } : {}),
      ...(where?.line ? { line: where.line } : {}),
      ...(term?.id ? { term: term.id } : {}),
      ...(about ? { context: about } : {}),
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
  const endName = (id: string): string => model.externalSystems.find((x) => x.id === id)?.name ?? contextName(id);
  for (const r of model.contextRelationships) {
    const has = (pattern: string): boolean => r.patterns.includes(pattern);
    const up = endName(r.upstream);
    const down = endName(r.downstream);
    if (
      has(SEPARATE_WAYS) &&
      model.contextRelationships.some(
        (o) =>
          !o.patterns.includes(SEPARATE_WAYS) &&
          [o.upstream, o.downstream].includes(r.upstream) &&
          [o.upstream, o.downstream].includes(r.downstream),
      )
    ) {
      report(
        "warning",
        "contradictory-relationship",
        `${up} and ${down} are said to go separate ways, and another relationship joins them. One of the two is wrong.`,
        null,
        r.source,
      );
    }
    if (has(UNKNOWN_PATTERN)) {
      report(
        "warning",
        "unknown-pattern",
        `${up} and ${down} are related, and how they work together is marked unknown. A Domain Owner has yet to choose the pattern.`,
        null,
        r.source,
      );
    }
    for (const pattern of r.patterns.length ? r.patterns : [null]) {
      if (pattern && PATTERNS.includes(pattern)) continue;
      const meant = pattern ? patternMeant(pattern) : null;
      // A word that names no pattern is kept as the owners wrote it, for a Domain Owner to settle in a
      // Review. Only a slip in spelling, or a pattern left out, is an Error.
      if (pattern && meant?.how !== "spelling") {
        report(
          "warning",
          "unrecognised-pattern",
          `${up} and ${down} work together by "${pattern}", which is not a pattern. A Domain Owner has yet to choose the one it stands for${meant ? `: the nearest is "${meant.pattern}"` : ""}. The patterns are ${PATTERNS.join(", ")}.`,
          null,
          r.source,
        );
        continue;
      }
      const advice =
        meant?.how === "spelling"
          ? `write it "${meant.pattern}". Each pattern is spelt one way: ${PATTERNS.join(", ")}.`
          : meant
            ? `that is not a pattern. The nearest is "${meant.pattern}"; if that is not what is meant, use one of ${PATTERNS.join(", ")}.`
            : `use one of ${PATTERNS.join(", ")}.`;
      report(
        "error",
        "invalid-value",
        `The relationship ${r.upstream} -> ${r.downstream} has pattern "${pattern}"; ${advice}`,
        null,
        r.source,
      );
    }

    // The patterns of one relationship must fit together: each speaks for a different part of it.
    const disagree = (severity: "error" | "warning", message: string): void => {
      const text = `${up} and ${down}: ${message}`;
      if (severity === "error") report("error", "patterns-disagree", text, null, r.source);
      else report("warning", "patterns-disagree", text, null, r.source);
    };
    const symmetric = r.patterns.filter((p) => SYMMETRIC_PATTERNS.includes(p));
    const receiving = r.patterns.filter((p) => DOWNSTREAM_PATTERNS.includes(p));
    if (symmetric.length && r.patterns.length > 1) {
      disagree(
        "error",
        `"${symmetric[0]}" speaks for both ends and stands alone, and the relationship also has "${r.patterns.find((p) => p !== symmetric[0])}". Keep one or the other.`,
      );
    }
    if (receiving.length > 1) {
      disagree(
        "error",
        `"conformist" says ${down} takes the language of ${up} as it is, and "anticorruption-layer" says it translates it. Keep the one that is true.`,
      );
    }
    if (has("customer-supplier") && has("conformist")) {
      disagree(
        "error",
        `"customer-supplier" says ${down} has a say in what ${up} provides, and "conformist" says it has none. Keep the one that is true.`,
      );
    }
    if (has("customer-supplier") && has("open-host-service")) {
      disagree(
        "warning",
        `"open-host-service" says ${up} offers the same to everyone, and "customer-supplier" says it plans around what ${down} needs. Check that both are true.`,
      );
    }
    if (has("customer-supplier") && has("anticorruption-layer")) {
      disagree(
        "warning",
        `"customer-supplier" says ${down} has a say in what ${up} provides, and "anticorruption-layer" says it must still translate it. Check that both are true.`,
      );
    }
    for (const pattern of r.patterns) {
      if (!GUARDED_PATTERNS.includes(pattern) || model.allowedPatterns.includes(pattern)) continue;
      report(
        "warning",
        "pattern-not-allowed",
        `${up} and ${down} have the pattern "${pattern}", which ties the two so closely that neither can change alone. If that is meant, the model says so once: this format writes "allow-patterns: ${[...model.allowedPatterns, pattern].join(", ")}" in the front matter of its map. Otherwise choose a pattern that has an upstream end.`,
        null,
        r.source,
      );
    }
  }

  // A relation is stated by the context that needs the other's word, so it points upstream.
  // Contexts joined only one way, with these two the other way round, are listed here.
  const flows = new Set<string>();
  const bothWays = new Set<string>();
  for (const r of model.contextRelationships) {
    if (r.patterns.includes(SEPARATE_WAYS)) continue;
    if (isOneWay(r)) flows.add(`${r.upstream}|${r.downstream}`);
    else bothWays.add(`${r.upstream}|${r.downstream}`).add(`${r.downstream}|${r.upstream}`);
  }
  /** Whether the Context Map has `from` only upstream of `to`, so that `from` should not need the words of `to`. */
  const pointsDownstream = (from: string, to: string): boolean =>
    flows.has(`${from}|${to}`) && !flows.has(`${to}|${from}`) && !bothWays.has(`${from}|${to}`);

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
    if (term.status === UNREVIEWED && !model.contexts.find((c) => c.id === term.context)?.underReview) {
      report(
        "warning",
        "unreviewed-term",
        `"${term.name}" is unreviewed, and ${contextName(term.context)} is not under Review. Review it with a Domain Owner, or list ${contextName(term.context)} under "To review" in the map until it has been.`,
        term,
      );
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
      if (pointsDownstream(term.context, target.context)) {
        report(
          "warning",
          "relation-points-downstream",
          `"${term.name}" (${contextName(term.context)}) ${says(relation)} "${target.name}" (${contextName(target.context)}), but the Context Map has ${contextName(term.context)} upstream of ${contextName(target.context)}, so it should not need that context's words. State the relation from "${target.name}", or change the pattern if each context does depend on the other.`,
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
      context,
    );
  }

  // Narrative Order cannot be worked out, but a break in it can be seen: a term, or a group, that
  // is tied to nothing read before it and is not used by what comes straight after it.
  for (const context of model.contexts) {
    const written = narrativeOrder(model, { context: context.id });
    const position = new Map(written.map((t, i) => [t.id, i]));
    /** For each term, the terms of this context it is tied to, by a mention or a relation either way. */
    const ties = new Map(written.map((t) => [t.id, new Set<string>()]));
    for (const term of written) {
      for (const id of [...term.mentions.map((m) => m.target), ...term.relations.map((r) => r.target)]) {
        if (!id || id === term.id || !ties.has(id)) continue;
        ties.get(term.id)!.add(id);
        ties.get(id)!.add(term.id);
      }
    }
    written.forEach((term, i) => {
      const tied = [...ties.get(term.id)!].toSorted((a, b) => position.get(a)! - position.get(b)!);
      // The first term of a group starts the group. The group is tested as a whole below.
      if (!tied.length || i === 0 || written[i - 1].group !== term.group) return;
      if (position.get(tied[0])! <= i + 1) return;
      report(
        "warning",
        "narrative-break",
        `"${term.name}" (${context.name}) is written before every term it is tied to, and the term after it does not use it, so a reader meets it with nothing to attach it to. In Narrative Order it comes after a term it is tied to, or straight before one. The first is "${byId.get(tied[0])?.name}".`,
        term,
      );
    });
    const groups = [...new Set(written.map((t) => t.group))];
    groups.forEach((group, g) => {
      const members = written.filter((t) => t.group === group);
      const tied = members.flatMap((t) => [...ties.get(t.id)!]).map((id) => groups.indexOf(byId.get(id)!.group));
      const others = tied.filter((at) => at !== g);
      if (g === 0 || group === null || !others.length || others.some((at) => at <= g + 1)) return;
      report(
        "warning",
        "narrative-break",
        `The group "${group}" (${context.name}) is written before every group its terms are tied to, and the group after it does not use it. In Narrative Order it comes after a group it is tied to, or straight before one. The first is "${groups[Math.min(...others)]}".`,
        members[0],
      );
    });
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
