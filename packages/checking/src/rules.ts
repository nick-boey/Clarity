// The Rules: the tests that hold for any Authored Format, because they are about the model and
// not its files. Each is listed in docs/model.md.

import {
  CARDINALITIES,
  KINDS,
  RELATION_TYPES,
  ROLES,
  STATUSES,
  UNREVIEWED,
  homeName,
  narrativeOrder,
} from "@clarity/model";
import type { Finding, Model, Relation, Severity, Source, Term } from "@clarity/model";

type Between = (a: string, b: string) => boolean;

const says = (relation: Relation): string => (relation.type === "verb" ? relation.verb : null) ?? relation.type;

export function applyRules(model: Model, areRelated: Between): Finding[] {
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
  const contextName = (id: string): string => homeName(model, id);
  const unrelated = "the Context Map does not relate the two contexts";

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
  // A relationship is stated by the context that needs the other's words, so it points upstream.
  // Contexts joined only one way, with these two the other way round, are listed here.
  const flows = new Set<string>();
  const bothWays = new Set<string>();
  for (const r of model.contextRelationships) {
    if (r.mutual) bothWays.add(`${r.upstream}|${r.downstream}`).add(`${r.downstream}|${r.upstream}`);
    else flows.add(`${r.upstream}|${r.downstream}`);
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
          `"${term.name}" has a term relationship of type "${relation.type}"; use one of ${RELATION_TYPES.join(", ")}.`,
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
          `"${term.name}" (${contextName(term.context)}) ${says(relation)} "${target.name}" (${contextName(target.context)}), but ${unrelated}.`,
          term,
          at,
        );
      }
      if (pointsDownstream(term.context, target.context)) {
        report(
          "warning",
          "relationship-points-downstream",
          `"${term.name}" (${contextName(term.context)}) ${says(relation)} "${target.name}" (${contextName(target.context)}), but the Context Map says ${contextName(target.context)} needs ${contextName(term.context)} and not the other way round, so ${contextName(term.context)} should not need that context's words. State the relationship from "${target.name}", or say in the Context Map that each context needs the other.`,
          term,
          at,
        );
      }
    }

    for (const mention of term.mentions) {
      const target = mention.target ? byId.get(mention.target) : undefined;
      // A name the context has not declared as an Outside Term is reported where names are resolved.
      if (!target && mention.undeclared?.length) continue;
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
          `The definition of "${term.name}" (${contextName(term.context)}) mentions "${target.name}" (${contextName(target.context)}), but ${unrelated}.`,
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
          `"${term.name}" (${contextName(term.context)}) takes part in no term relationship and no definition mentions it.`,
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
      `${contextName(context)} states no term relationship yet, and no definition mentions ${terms.length === 1 ? names[0] : `${terms.length} of its terms (${names.join(", ")}${more ? ` and ${more} more` : ""})`}. Each is reported on its own once the context states a relation.`,
      null,
      model.contexts.find((c) => c.id === context)?.source ?? terms[0].source,
      context,
    );
  }

  // A Question is reported so that it is not lost, and never as something wrong.
  const titles = new Set<string>();
  for (const question of model.openQuestions) {
    if (!question.title)
      report(
        "warning",
        "untitled-question",
        `An Open Question of ${contextName(question.context)} has no title. Write a brief one before it, with a colon after, so that the History can follow it when its wording changes.`,
        null,
        question.source,
        question.context,
      );
    else if (titles.has(`${question.context}/${question.id}`))
      report(
        "warning",
        "duplicate-question",
        `${contextName(question.context)} has two Open Questions with the title "${question.title.replaceAll("**", "")}". Give each its own, so that the History can tell them apart.`,
        null,
        question.source,
        question.context,
      );
    titles.add(`${question.context}/${question.id}`);
    report(
      "info",
      "open-question",
      `${contextName(question.context)} has an Open Question${question.askedOf === question.context ? "" : ` for ${contextName(question.askedOf)}`}: ${question.text.replaceAll("**", "")}`,
      null,
      question.source,
      question.context,
    );
    for (const mention of question.mentions) {
      if (mention.target || mention.undeclared?.length) continue;
      report(
        "warning",
        "undefined-mention",
        `An Open Question of ${contextName(question.context)} mentions **${mention.text}**, which is not a term. If the term was taken out, the question may be settled: take it out too.`,
        null,
        question.source,
        question.context,
      );
    }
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
      report("error", "is-a-cycle", `is-a term relationships form a loop: ${loop}.`, byId.get(id));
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
