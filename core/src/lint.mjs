// The generic lint rules: the ones that hold for any on-disk format, because they are about the
// model and not its syntax. Each is listed in docs/model.md.

import { CARDINALITIES, KINDS, LEGACY_RELATION_TYPES, PATTERNS, RELATION_TYPES, ROLES, STATUSES } from "./model.mjs";

const says = (relation) => (relation.type === "verb" ? relation.verb : relation.type);

export function lint(model, areRelated) {
  const diagnostics = [];
  const report = (severity, code, message, term, at) =>
    diagnostics.push({
      severity,
      code,
      message,
      ...((at ?? term?.source)?.file ? { file: (at ?? term.source).file } : {}),
      ...((at ?? term?.source)?.line ? { line: (at ?? term.source).line } : {}),
      ...(term?.id ? { term: term.id } : {}),
    });

  const byId = new Map(model.terms.map((t) => [t.id, t]));
  const contextName = (id) => model.contexts.find((c) => c.id === id)?.name ?? id;

  for (const context of model.contexts) {
    if (context.role && !ROLES.includes(context.role)) {
      report("error", "invalid-value", `Context "${context.name}" has role "${context.role}"; use one of ${ROLES.join(", ")}.`, null, context.source);
    }
  }
  for (const r of model.contextRelationships) {
    if (!PATTERNS.includes(r.pattern)) {
      report("error", "invalid-value", `The relationship ${r.upstream} -> ${r.downstream} has pattern "${r.pattern}"; use one of ${PATTERNS.join(", ")}.`, null, r.source);
    }
  }

  const touched = new Set();
  for (const term of model.terms) {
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
    if (!KINDS.includes(term.kind)) report("error", "invalid-value", `"${term.name}" has kind "${term.kind}"; use one of ${KINDS.join(", ")}.`, term);
    if (!STATUSES.includes(term.status)) report("error", "invalid-value", `"${term.name}" has status "${term.status}"; use one of ${STATUSES.join(", ")}.`, term);

    if (term.status === "deprecated" && !term.replacedBy) {
      report("warning", "deprecated-without-replacement", `"${term.name}" is deprecated and names no term to use instead.`, term);
    }
    if (term.status === "proposed") {
      report("info", "proposed-term", `"${term.name}" (${contextName(term.context)}) is proposed and not yet accepted.`, term);
    }

    for (const relation of term.relations) {
      const at = relation.source ?? term.source;
      if (!RELATION_TYPES.includes(relation.type) && !(relation.type in LEGACY_RELATION_TYPES)) {
        report("error", "invalid-value", `"${term.name}" has a relation of type "${relation.type}"; use one of ${RELATION_TYPES.join(", ")}.`, term, at);
      }
      if (relation.type === "verb" && !relation.verb) {
        report("error", "invalid-value", `"${term.name}" -> "${relation.targetText}" has no verb to say how the two are related.`, term, at);
      }
      if (relation.cardinality != null && !CARDINALITIES.includes(relation.cardinality)) {
        report("error", "invalid-value", `"${term.name}" -> "${relation.targetText}" has cardinality "${relation.cardinality}"; use one of ${CARDINALITIES.join(", ")}.`, term, at);
      }
      const target = byId.get(relation.target);
      if (!target) continue;
      if (target.status === "deprecated" && term.status !== "deprecated") {
        report("warning", "uses-deprecated", `"${term.name}" ${says(relation)} "${target.name}", which is deprecated.`, term, at);
      }
      if (!areRelated(term.context, target.context)) {
        report("warning", "unrelated-mention", `"${term.name}" (${contextName(term.context)}) ${says(relation)} "${target.name}" (${contextName(target.context)}), but the Context Map does not relate the two contexts.`, term, at);
      }
    }

    for (const mention of term.mentions) {
      const target = byId.get(mention.target);
      if (!target) {
        report("warning", "undefined-mention", `The definition of "${term.name}" mentions **${mention.text}**, which is not a term.`, term);
        continue;
      }
      if (target.status === "deprecated" && term.status !== "deprecated") {
        report("warning", "uses-deprecated", `The definition of "${term.name}" mentions "${target.name}", which is deprecated.`, term);
      }
      if (!areRelated(term.context, target.context)) {
        report("warning", "unrelated-mention", `The definition of "${term.name}" (${contextName(term.context)}) mentions "${target.name}" (${contextName(target.context)}), but the Context Map does not relate the two contexts.`, term);
      }
    }

    const ownNames = new Set(model.terms.filter((t) => t.context === term.context && t !== term).map((t) => t.name.toLowerCase()));
    for (const word of term.avoid) {
      if (ownNames.has(String(word).toLowerCase())) {
        report("warning", "avoid-collides", `"${term.name}" says to avoid "${word}", but "${word}" is a term in the same context.`, term);
      }
    }

    if (!touched.has(term.id) && term.status !== "deprecated") {
      report("warning", "orphan-term", `"${term.name}" (${contextName(term.context)}) takes part in no relation and no definition mentions it.`, term);
    }
  }

  // is-a must not loop.
  const parents = new Map(model.terms.map((t) => [t.id, t.relations.filter((r) => r.type === "is-a" && r.target).map((r) => r.target)]));
  const state = new Map();
  const visit = (id, path) => {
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
  const byName = new Map();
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
      report("info", "shared-name", `"${sharing[0].name}" is defined in ${contexts.map(contextName).join(" and ")}, each with its own meaning.`, sharing[0]);
    }
  }

  return diagnostics;
}
