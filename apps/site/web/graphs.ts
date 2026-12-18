// What each diagram shows. A graph here is plain data: { nodes, edges }. diagram.ts lays it out
// and draws it. The scoping follows contextMapMermaid and termGraphMermaid in the Viewing package,
// so the picture in the browser and the Mermaid text from the CLI show the same things.

import { SYMMETRIC_PATTERNS } from "@clarity/model";
import type { Index, Model, Term } from "@clarity/model";
import { contextRelationshipSentence, relationSentence, relationSentenceParts } from "@clarity/viewing";

/** One box of a diagram. */
export interface GraphNode {
  id: string;
  label: string;
  /** A second, smaller line beneath the label. */
  sub?: string | null;
  /** Where the box links to. A box without one is not a link. */
  href?: string;
  /** Class names for the stylesheet. */
  classes?: (string | null)[];
  /** What is shown when the box is pointed at. */
  title?: string;
}

/** One line of a diagram, between the nodes with the ids `from` and `to`. */
export interface GraphEdge {
  from: string;
  to: string;
  label: string;
  /** Whether the line ends in an arrowhead at `to`. */
  arrow: boolean;
  classes?: (string | null)[];
  title?: string;
  /** The Relation the line draws: the id of the Term that states it, and its place among that Term's Relations. */
  relation?: { term: string; index: number };
}

export interface Graph {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

/** Which terms a term graph shows. */
export interface TermGraphOptions {
  /** The id of a context: only its terms. */
  context?: string;
  /** The name of a group: only its terms. Null is for the terms that have no group. */
  group?: string | null;
  /** The id of a term: it and what it is directly related to. */
  around?: string;
  sentences?: boolean;
}

export const contextHref = (id: string): string => `#/context/${encodeURIComponent(id)}`;
export const termHref = (id: string): string => `#/term/${id.split("/").map(encodeURIComponent).join("/")}`;

/**
 * The Context Map, or with `focus` just one context and the ends it is directly related to.
 * Arrows run from upstream to downstream; the symmetric patterns have no arrowhead.
 */
export function contextMapGraph(model: Model, { focus }: { focus?: string } = {}): Graph {
  const relationships = model.contextRelationships.filter(
    (r) => !focus || r.upstream === focus || r.downstream === focus,
  );
  const shown = new Set(focus ? [focus] : [...model.contexts, ...model.externalSystems].map((x) => x.id));
  for (const r of relationships) {
    shown.add(r.upstream);
    shown.add(r.downstream);
  }
  const nodes: GraphNode[] = [];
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
  const edges: GraphEdge[] = [];
  for (const r of relationships) {
    // An end that is neither a context nor an external system is a lint error; draw it so it is seen.
    for (const end of [r.upstream, r.downstream]) {
      if (!known.has(end)) {
        known.add(end);
        nodes.push({
          id: end,
          label: end,
          sub: "unknown",
          classes: ["missing"],
          title: "Not a context or an external system",
        });
      }
    }
    edges.push({
      from: r.upstream,
      to: r.downstream,
      label: r.patterns.join(", ") || "?",
      arrow: !r.patterns.some((p) => SYMMETRIC_PATTERNS.includes(p)),
      classes: [
        r.patterns.some((p) => p === "anticorruption-layer" || p === "separate-ways" || p === "unknown")
          ? "dashed"
          : null,
      ],
      title: contextRelationshipSentence(model, r),
    });
  }
  return { nodes, edges };
}

/**
 * Terms and the relations between them: the terms of one group of a context, or with `around`
 * one term and what it is directly related to. Terms from outside the scope are drawn dashed.
 */
export function termGraph(
  model: Model,
  ix: Index,
  { context, group, around, sentences }: TermGraphOptions = {},
): Graph {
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
  const nodes: GraphNode[] = [];
  const declared = new Set<string>();
  const declare = (t: Term, outside: boolean): void => {
    if (declared.has(t.id)) return;
    declared.add(t.id);
    const elsewhere = !!home && t.context !== home;
    nodes.push({
      id: t.id,
      label: t.name,
      sub: elsewhere ? (ix.contextsById.get(t.context)?.name ?? t.context) : outside && t.group ? t.group : null,
      href: termHref(t.id),
      classes: [
        "term",
        t.status !== "accepted" ? t.status : null,
        elsewhere || outside ? "outside" : null,
        t.id === around ? "focus" : null,
      ],
      title: `${t.name} (${t.kind}${t.status !== "accepted" ? `, ${t.status}` : ""})\n${t.definition.replace(/\*\*/g, "")}`,
    });
  };
  for (const t of terms) declare(t, Boolean(around) && t.context !== home);
  const edges: GraphEdge[] = [];
  let missing = 0;
  for (const t of terms) {
    for (const [index, r] of t.relations.entries()) {
      const target = r.target ? ix.termsById.get(r.target) : undefined;
      if (around && t.id !== around && target?.id !== around) continue;
      let to: string;
      if (!target) {
        // A relation that points at nothing is a lint error; draw the gap rather than hide it.
        to = `?${missing++}`;
        nodes.push({
          id: to,
          label: r.targetText ?? "?",
          sub: "not a term",
          classes: ["missing"],
          title: "This relation's target does not resolve to a term.",
        });
      } else {
        to = target.id;
        if (!inside.has(target.id)) declare(target, true);
      }
      const parts =
        sentences && target && (r.cardinality || r.type !== "verb") ? relationSentenceParts(model, t, r) : [];
      const between = parts.find((_, i) => parts[i - 1]?.term === t.id && parts[i + 1]?.term === target?.id);
      edges.push({
        from: t.id,
        to,
        label: between?.text.trim() || [r.label ?? r.type, r.cardinality].filter(Boolean).join(" "),
        arrow: true,
        classes: [r.type === "is-a" ? "dashed" : null, target ? null : "broken"],
        title: relationSentence(model, t, r),
        relation: { term: t.id, index },
      });
    }
  }
  return { nodes, edges };
}
