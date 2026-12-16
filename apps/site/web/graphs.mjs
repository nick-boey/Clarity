// What each diagram shows. A graph here is plain data: { nodes, edges }. diagram.mjs lays it out
// and draws it. The scoping follows contextMapMermaid and termGraphMermaid in the Viewing package,
// so the picture in the browser and the Mermaid text from the CLI show the same things.

import { SYMMETRIC_PATTERNS } from "@clarity/model";
import { contextRelationshipSentence, relationSentence } from "@clarity/viewing";

export const contextHref = (id) => `#/context/${encodeURIComponent(id)}`;
export const termHref = (id) => `#/term/${id.split("/").map(encodeURIComponent).join("/")}`;

/**
 * The Context Map, or with `focus` just one context and the ends it is directly related to.
 * Arrows run from upstream to downstream; the symmetric patterns have no arrowhead.
 */
export function contextMapGraph(model, { focus } = {}) {
  const relationships = model.contextRelationships.filter((r) => !focus || r.upstream === focus || r.downstream === focus);
  const shown = new Set(focus ? [focus] : [...model.contexts, ...model.externalSystems].map((x) => x.id));
  for (const r of relationships) {
    shown.add(r.upstream);
    shown.add(r.downstream);
  }
  const nodes = [];
  for (const c of model.contexts) {
    if (!shown.has(c.id)) continue;
    nodes.push({
      id: c.id,
      label: c.name,
      sub: c.role ?? null,
      href: contextHref(c.id),
      classes: ["context", c.role === "core" ? "core" : null, c.id === focus ? "focus" : null],
      title: c.summary,
    });
  }
  for (const x of model.externalSystems) {
    if (!shown.has(x.id)) continue;
    nodes.push({ id: x.id, label: x.name, sub: "external system", classes: ["external"], title: x.summary });
  }
  const known = new Set(nodes.map((n) => n.id));
  const edges = [];
  for (const r of relationships) {
    // An end that is neither a context nor an external system is a lint error; draw it so it is seen.
    for (const end of [r.upstream, r.downstream]) {
      if (!known.has(end)) {
        known.add(end);
        nodes.push({ id: end, label: String(end), sub: "unknown", classes: ["missing"], title: "Not a context or an external system" });
      }
    }
    edges.push({
      from: r.upstream,
      to: r.downstream,
      label: r.pattern ?? "?",
      arrow: !SYMMETRIC_PATTERNS.includes(r.pattern),
      classes: [r.pattern === "anticorruption-layer" || r.pattern === "separate-ways" ? "dashed" : null],
      title: contextRelationshipSentence(model, r),
    });
  }
  return { nodes, edges };
}

/**
 * Terms and the relations between them: the terms of one group of a context, or with `around`
 * one term and what it is directly related to. Terms from outside the scope are drawn dashed.
 */
export function termGraph(model, ix, { context, group, around } = {}) {
  let terms = model.terms.filter((t) => !context || t.context === context);
  if (group !== undefined) terms = terms.filter((t) => (t.group ?? null) === group);
  if (around) {
    const near = new Set([around]);
    for (const t of model.terms) {
      for (const r of t.relations) {
        if (t.id === around && r.target) near.add(r.target);
        if (r.target === around) near.add(t.id);
      }
    }
    terms = model.terms.filter((t) => near.has(t.id));
  }
  const home = around ? ix.termsById.get(around)?.context : context;
  const inside = new Set(terms.map((t) => t.id));
  const nodes = [];
  const declared = new Set();
  const declare = (t, outside) => {
    if (declared.has(t.id)) return;
    declared.add(t.id);
    const elsewhere = t.context !== home;
    nodes.push({
      id: t.id,
      label: t.name,
      sub: elsewhere ? (ix.contextsById.get(t.context)?.name ?? t.context) : outside && t.group ? t.group : null,
      href: termHref(t.id),
      classes: ["term", t.status !== "accepted" ? t.status : null, elsewhere || outside ? "outside" : null, t.id === around ? "focus" : null],
      title: `${t.name} (${t.kind}${t.status !== "accepted" ? `, ${t.status}` : ""})\n${t.definition.replace(/\*\*/g, "")}`,
    });
  };
  for (const t of terms) declare(t, Boolean(around) && t.context !== home);
  const edges = [];
  let missing = 0;
  for (const t of terms) {
    for (const r of t.relations) {
      const target = ix.termsById.get(r.target);
      if (around && t.id !== around && target?.id !== around) continue;
      let to = target?.id;
      if (!target) {
        // A relation that points at nothing is a lint error; draw the gap rather than hide it.
        to = `?${missing++}`;
        nodes.push({ id: to, label: r.targetText ?? "?", sub: "not a term", classes: ["missing"], title: "This relation's target does not resolve to a term." });
      } else if (!inside.has(target.id)) {
        declare(target, true);
      }
      edges.push({
        from: t.id,
        to,
        label: [r.label ?? r.type, r.cardinality].filter(Boolean).join(" "),
        arrow: true,
        classes: [r.type === "is-a" ? "dashed" : null, target ? null : "broken"],
        title: relationSentence(model, t, r),
      });
    }
  }
  return { nodes, edges };
}
