// Plain-text and Mermaid renderings of the model, shared by the CLI and the local site.
// The central idea: every relation can be read back as a sentence a domain expert can dispute.

import { ORDERS, SEPARATE_WAYS, SYMMETRIC_PATTERNS, index, isOneWay, step, termsInOrder } from "@clarity/model";
import type { ModelChange, RelationRef } from "@clarity/history/changes";
import type { ContextRelationship, Model, Relation, Step, Term } from "@clarity/model";

/** One piece of a sentence. A piece that names a term or an end of a relationship says which. */
export interface SentencePart {
  text: string;
  /** The id of the term this piece names. */
  term?: string;
  /** The id of the context or external system this piece names. */
  end?: string;
  /** True for the piece that holds a relationship's description. */
  description?: boolean;
}

export interface TermGraphScope {
  /** The id of the context to draw. */
  context?: string;
  group?: string;
  /** The id of a term: draw it and its neighbours only. */
  around?: string;
}

const CARDINALITY_WORDS: Record<string, string> = {
  "1": "exactly one",
  "0..1": "at most one",
  "0..*": "any number of",
  "1..*": "one or more",
};
const PLURAL_CARDINALITIES = ["0..*", "1..*"];
const NOUN_KINDS = ["entity", "value", "event", "role", "concept"];

function plural(name: string): string {
  if (/(s|x|ch|sh)$/i.test(name)) return `${name}es`;
  if (/[^aeiou]y$/i.test(name)) return name.replace(/y$/i, "ies");
  return `${name}s`;
}
const article = (name: string): string => (/^[aeiou]/i.test(name) ? "an" : "a");
const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/** "An Itinerary has one or more Legs." */
export function relationSentence(
  model: Model,
  term: Term,
  relation: Relation,
  { qualify = true }: { qualify?: boolean } = {},
): string {
  const target = model.terms.find((t) => t.id === relation.target);
  if (!target) return `${term.name} ${relation.type} ${relation.targetText ?? "?"} (unresolved).`;
  const contextOf = (id: string): string => model.contexts.find((c) => c.id === id)?.name ?? id;
  const elsewhere = qualify && target.context !== term.context ? ` (${contextOf(target.context)})` : "";
  const subject = NOUN_KINDS.includes(term.kind) ? `${capital(article(term.name))} ${term.name}` : term.name;
  // A label that ends in its own determiner ("joins two", "is read from the last") already says
  // how many, so nothing is added between it and the name.
  // A label ending in "of" ("is made of", "describes a kind of") takes no article, but still takes
  // a quantity when one is given.
  const determiner =
    /\b(a|an|the|its|each|every|one|two|three|several|all|some|any|no|last|first|next|new|same|another|other)$/i.exec(
      relation.label ?? "",
    ) ?? (relation.cardinality ? null : /\b(of)$/i.exec(relation.label ?? ""));
  const many = determiner
    ? /^(two|three|several|all|some)$/i.test(determiner[1] ?? "")
    : PLURAL_CARDINALITIES.includes(relation.cardinality ?? "");
  const quantity = !determiner && relation.cardinality ? (CARDINALITY_WORDS[relation.cardinality] ?? null) : null;
  const object = (): string => {
    const name = many ? plural(target.name) : target.name;
    if (quantity) return `${quantity} ${name}${elsewhere}`;
    return `${!determiner && NOUN_KINDS.includes(target.kind) ? `${article(target.name)} ` : ""}${name}${elsewhere}`;
  };
  switch (relation.type) {
    case "is-a":
      return `${subject} is a kind of ${target.name}${elsewhere}.`;
    case "state-of":
      return `${term.name} is a state of ${article(target.name)} ${target.name}${elsewhere}.`;
    default:
      return `${subject} ${relation.label ?? relation.type} ${object()}.`;
  }
}

/** "Booking supplies Routing (customer-supplier): Cargo and its Route Specification." */
export function contextRelationshipSentence(model: Model, r: ContextRelationship): string {
  const name = (id: string): string =>
    model.contexts.find((c) => c.id === id)?.name ?? model.externalSystems.find((s) => s.id === id)?.name ?? id;
  const what = r.description ? `: ${r.description}` : "";
  const up = name(r.upstream);
  const down = name(r.downstream);
  if (r.patterns.length > 1) return severalPatternsSentence(r.patterns, up, down, what);
  switch (r.patterns[0]) {
    case "customer-supplier":
      return `${up} supplies ${down} (customer-supplier)${what}`;
    case "conformist":
      return `${down} conforms to ${up} (conformist)${what}`;
    case "anticorruption-layer":
      return `${down} translates what ${up} provides (anticorruption layer)${what}`;
    case "open-host-service":
      return `${up} offers an open host service that ${down} uses${what}`;
    case "published-language":
      return `${up} publishes a language that ${down} reads${what}`;
    case "shared-kernel":
      return `${up} and ${down} share a kernel${what}`;
    case "partnership":
      return `${up} and ${down} are partners${what}`;
    case "separate-ways":
      return `${up} and ${down} go separate ways${what}`;
    case "unknown":
      return `${up} and ${down} are related in a way not yet decided${what}`;
    default:
      return `${up} -> ${down} (${r.patterns[0] ?? null})${what}`;
  }
}

/** "Viewing offers an open host service and publishes a language, and Stewardship conforms to it: …" */
function severalPatternsSentence(patterns: string[], up: string, down: string, what: string): string {
  const offered = [
    patterns.includes("customer-supplier") ? `supplies ${down}` : null,
    patterns.includes("open-host-service") ? "offers an open host service" : null,
    patterns.includes("published-language") ? "publishes a language" : null,
  ].filter((part) => part !== null);
  const received = [
    patterns.includes("conformist") ? `${down} conforms to it` : null,
    patterns.includes("anticorruption-layer") ? `${down} translates what it provides` : null,
  ].filter((part) => part !== null);
  // Patterns that do not fit together are a Finding. They are shown as written.
  const fits =
    !patterns.some((p) => SYMMETRIC_PATTERNS.includes(p)) &&
    received.length <= 1 &&
    offered.length + received.length === patterns.length;
  if (!fits || !offered.length) return `${up} -> ${down} (${patterns.join(", ")})${what}`;
  if (received.length) return `${up} ${offered.join(" and ")}, and ${received[0]}${what}`;
  const used = patterns.includes("customer-supplier") ? "" : ` that ${down} uses`;
  return `${up} ${offered.join(" and ")}${used}${what}`;
}

/** What each of ORDERS is called. */
export const ORDER_NAMES: Record<string, string> = { narrative: "Narrative Order", dependency: "Dependency Order" };

/** "Narrative Order, 5 of 29 in Domain Modelling: after Role, before Definition." */
export function orderLine(order: string, at: Step, scope: string): string {
  const around = [at.previous ? `after ${at.previous.name}` : null, at.next ? `before ${at.next.name}` : null];
  const where = around.filter(Boolean).join(", ") || "the only term";
  return `${ORDER_NAMES[order] ?? order}, ${at.position} of ${at.of} in ${scope}: ${where}.`;
}

/** Everything known about one term, as text an agent or a person can read in a terminal. */
export function termCard(model: Model, term: Term): string {
  const { termsById, contextsById, incoming, mentionedBy, replaces } = index(model);
  const context = contextsById.get(term.context);
  const lines: string[] = [];
  const flags = [term.kind, term.status !== "accepted" ? term.status.toUpperCase() : null].filter(Boolean).join(", ");
  lines.push(`${term.name}  [${context?.name ?? term.context}${term.group ? ` / ${term.group}` : ""}]  (${flags})`);
  lines.push("");
  lines.push(`  ${term.definition}`);
  if (term.avoid.length) lines.push("", `  Avoid: ${term.avoid.join(", ")}`);
  if (term.renamedFrom.length)
    lines.push(
      "",
      `  Renamed from: ${term.renamedFrom.map((r) => (r.context === term.context ? r.name : `${r.name} [${(r.context && contextsById.get(r.context)?.name) ?? r.context}]`)).join(", ")}`,
    );
  if (term.replacedBy) lines.push("", `  Replaced by: ${termsById.get(term.replacedBy)?.name} (${term.replacedBy})`);
  const replaced = replaces.get(term.id) ?? [];
  if (replaced.length) lines.push("", `  Replaces: ${replaced.map((t) => t.name).join(", ")}`);
  if (term.relations.length) {
    lines.push("", "  Relations:");
    for (const relation of term.relations) lines.push(`    - ${relationSentence(model, term, relation)}`);
  }
  const inbound = incoming.get(term.id) ?? [];
  if (inbound.length) {
    lines.push("", "  Related from:");
    for (const { from, relation } of inbound) {
      const where = from.context !== term.context ? `  [${contextsById.get(from.context)?.name}]` : "";
      lines.push(`    - ${relationSentence(model, from, relation, { qualify: false })}${where}`);
    }
  }
  const mentioners = (mentionedBy.get(term.id) ?? []).filter((t) => !inbound.some((i) => i.from === t));
  if (mentioners.length) {
    lines.push(
      "",
      `  Also mentioned by: ${mentioners.map((t) => (t.context === term.context ? t.name : `${t.name} [${contextsById.get(t.context)?.name}]`)).join(", ")}`,
    );
  }
  if (context) {
    lines.push("", "  Orders:");
    for (const order of ORDERS) {
      const at = step(termsInOrder(model, order, { context: context.id }), term.id);
      if (at) lines.push(`    - ${orderLine(order, at, context.name)}`);
    }
  }
  if (term.source?.file)
    lines.push("", `  Source: ${term.source.file}${term.source.line ? `:${term.source.line}` : ""}`);
  return lines.join("\n");
}

const mermaidId = (id: string): string => id.replace(/[^a-zA-Z0-9]/g, "_");
const mermaidText = (text: unknown): string => String(text).replace(/"/g, "'");

/** The Context Map as a Mermaid flowchart. */
export function contextMapMermaid(model: Model): string {
  const lines = ["flowchart LR"];
  for (const c of model.contexts) lines.push(`  ${mermaidId(c.id)}["${mermaidText(c.name)}"]:::${c.role ?? "context"}`);
  for (const s of model.externalSystems) lines.push(`  ${mermaidId(s.id)}(["${mermaidText(s.name)}"]):::external`);
  for (const r of model.contextRelationships) {
    const arrow = r.patterns.includes(SEPARATE_WAYS)
      ? "-.-"
      : !isOneWay(r)
        ? "<-->"
        : r.patterns.includes("anticorruption-layer")
          ? "-.->"
          : "-->";
    lines.push(
      `  ${mermaidId(r.upstream)} ${arrow}|"${mermaidText(r.patterns.join(", ") || null)}"| ${mermaidId(r.downstream)}`,
    );
  }
  lines.push("  classDef core stroke-width:3px", "  classDef external stroke-dasharray: 4 3");
  return lines.join("\n");
}

/**
 * The terms of one context (optionally one group, or the neighbourhood of one term) and the
 * relations between them, as a Mermaid flowchart. Terms of other contexts appear as dashed nodes.
 */
export function termGraphMermaid(model: Model, { context, group, around }: TermGraphScope = {}): string {
  const { termsById } = index(model);
  let terms = model.terms.filter((t) => !context || t.context === context);
  if (group) terms = terms.filter((t) => t.group === group);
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
  const inside = new Set(terms.map((t) => t.id));
  const lines = ["flowchart LR"];
  const declared = new Set<string>();
  const declare = (t: Term, foreign: boolean): void => {
    if (declared.has(t.id)) return;
    declared.add(t.id);
    const label = foreign ? `${t.name}<br/><i>${model.contexts.find((c) => c.id === t.context)?.name}</i>` : t.name;
    lines.push(
      `  ${mermaidId(t.id)}["${mermaidText(label)}"]${foreign ? ":::foreign" : t.status !== "accepted" ? `:::${t.status}` : ""}`,
    );
  };
  for (const t of terms) declare(t, false);
  for (const t of terms) {
    for (const r of t.relations) {
      const target = r.target ? termsById.get(r.target) : undefined;
      if (!target) continue;
      if (around && t.id !== around && target.id !== around) continue;
      if (!inside.has(target.id)) declare(target, true);
      const label = [r.label ?? r.type, r.cardinality].filter(Boolean).join(" ");
      const arrow = r.type === "is-a" ? "-.->" : "-->";
      lines.push(`  ${mermaidId(t.id)} ${arrow}|"${mermaidText(label)}"| ${mermaidId(target.id)}`);
    }
  }
  lines.push(
    "  classDef foreign stroke-dasharray: 4 3",
    "  classDef proposed stroke-dasharray: 2 2",
    "  classDef deprecated opacity:0.5",
  );
  return lines.join("\n");
}

/**
 * `relationSentence` cut into parts, so a view can link the two terms it names:
 * [{ text: "An " }, { text: "Itinerary", term: "routing/itinerary" }, { text: " has one or more " },
 *  { text: "Legs", term: "routing/leg" }, { text: "." }]. The parts always join back to the sentence.
 */
export function relationSentenceParts(
  model: Model,
  term: Term,
  relation: Relation,
  { qualify = true }: { qualify?: boolean } = {},
): SentencePart[] {
  const sentence = relationSentence(model, term, relation, { qualify });
  const target = model.terms.find((t) => t.id === relation.target);
  const subjectAt = sentence.indexOf(term.name);
  if (subjectAt < 0 || subjectAt > 3) return [{ text: sentence }];
  const subject: SentencePart[] = [
    ...(subjectAt ? [{ text: sentence.slice(0, subjectAt) }] : []),
    { text: term.name, ...(term.id ? { term: term.id } : {}) },
  ];
  const rest = sentence.slice(subjectAt + term.name.length);
  if (!target) return [...subject, { text: rest }];
  // The sentence ends "<target, perhaps plural>[ (Context)]."
  const contextName = model.contexts.find((c) => c.id === target.context)?.name ?? target.context;
  const tail = `${qualify && target.context !== term.context ? ` (${contextName})` : ""}.`;
  const body = rest.slice(0, rest.length - tail.length);
  const name = [plural(target.name), target.name].find((n) => body.endsWith(n));
  if (!rest.endsWith(tail) || !name) return [...subject, { text: rest }];
  return [
    ...subject,
    { text: body.slice(0, body.length - name.length) },
    { text: name, term: target.id },
    { text: tail },
  ];
}

/**
 * `contextRelationshipSentence` cut into parts, so a view can link the two ends:
 * [{ text: "Booking", end: "booking" }, { text: " supplies " }, { text: "Routing", end: "routing" },
 *  { text: " (customer-supplier)" }, { text: ": Cargo and its Route Specification", description: true }].
 */
export function contextRelationshipSentenceParts(model: Model, r: ContextRelationship): SentencePart[] {
  const sentence = contextRelationshipSentence(model, r);
  const what = r.description ? `: ${r.description}` : "";
  const head = what ? sentence.slice(0, sentence.length - what.length) : sentence;
  const name = (id: string): string =>
    model.contexts.find((c) => c.id === id)?.name ?? model.externalSystems.find((s) => s.id === id)?.name ?? id;
  // Mark each end where its name first stands in the head, the earlier one first.
  const ends: { at: number; text: string; end: string }[] = [];
  for (const id of [r.upstream, r.downstream]) {
    let at = head.indexOf(name(id));
    const first = ends[0];
    if (first && at >= 0 && at < first.at + first.text.length && at + name(id).length > first.at)
      at = head.indexOf(name(id), first.at + first.text.length);
    if (at >= 0) ends.push({ at, text: name(id), end: id });
  }
  ends.sort((a, b) => a.at - b.at);
  const parts: SentencePart[] = [];
  let cursor = 0;
  for (const { at, text, end } of ends) {
    if (at < cursor) continue;
    if (at > cursor) parts.push({ text: head.slice(cursor, at) });
    parts.push({ text, end });
    cursor = at + text.length;
  }
  if (cursor < head.length) parts.push({ text: head.slice(cursor) });
  if (what) parts.push({ text: what, description: true });
  return parts;
}

/** A Relation as a change tells of it, read back: "Itinerary has one or more Leg". */
function relationRead(name: string, relation: RelationRef, label = relation.label): string {
  if (relation.type === "is-a") return `${name} is a kind of ${relation.targetName}`;
  if (relation.type === "state-of") return `${name} is a state of ${relation.targetName}`;
  const quantity = relation.cardinality ? CARDINALITY_WORDS[relation.cardinality] : undefined;
  return [name, label ?? relation.type, quantity, relation.targetName].filter(Boolean).join(" ");
}

const MAP_SUBJECTS: Record<string, string> = {
  model: "The model",
  context: "The context",
  "external-system": "The external system",
  relationship: "The relationship",
};

/**
 * One Model Change as a sentence: "Leg was renamed from Stretch." `contextName` gives the name of
 * a context from its id; without it the id is shown.
 */
export function changeSentence(change: ModelChange, contextName: (id: string) => string = (id) => id): string {
  const quantity = (cardinality: string | null): string =>
    cardinality ? (CARDINALITY_WORDS[cardinality] ?? cardinality) : "no quantity";
  switch (change.kind) {
    case "term-added":
      return `${change.name} was added to ${contextName(change.context)}.`;
    case "term-removed":
      return `${change.name} was removed from ${contextName(change.context)}.`;
    case "term-renamed":
      return `${change.to} was renamed from ${change.from}.`;
    case "term-moved":
      return `${change.name} was moved from ${contextName(change.from)} to ${contextName(change.to)}.`;
    case "term-redefined":
      return `${change.name} was redefined.`;
    case "status-changed":
      return `${change.name} went from ${change.from} to ${change.to}.`;
    case "term-amended":
      return `${change.name} was amended: ${change.fields
        .map((f) => `${f.field} ${f.from ? `"${f.from}"` : "none"} → ${f.to ? `"${f.to}"` : "none"}`)
        .join("; ")}.`;
    case "relation-added":
      return `"${relationRead(change.name, change.relation)}" was added.`;
    case "relation-removed":
      return `"${relationRead(change.name, change.relation)}" was removed.`;
    case "relation-reworded":
      return `"${relationRead(change.name, change.relation, change.from)}" now reads "${relationRead(change.name, change.relation)}".`;
    case "quantity-changed":
      return `"${relationRead(change.name, { ...change.relation, cardinality: undefined })}" went from ${quantity(change.from)} to ${quantity(change.to)}.`;
    case "context-map-changed": {
      const subject = change.what === "model" ? MAP_SUBJECTS.model : `${MAP_SUBJECTS[change.what]} ${change.subject}`;
      if (change.change !== "changed") return `${subject} was ${change.change}.`;
      return `${subject} changed its ${(change.fields ?? []).map((f) => f.field).join(" and ")}.`;
    }
    default:
      return "";
  }
}

const CHANGE_LABELS: Record<ModelChange["kind"], [one: string, many: string]> = {
  "term-added": ["term added", "terms added"],
  "term-removed": ["term removed", "terms removed"],
  "term-renamed": ["term renamed", "terms renamed"],
  "term-moved": ["term moved", "terms moved"],
  "term-redefined": ["term redefined", "terms redefined"],
  "status-changed": ["status changed", "statuses changed"],
  "term-amended": ["term amended", "terms amended"],
  "relation-added": ["relation added", "relations added"],
  "relation-removed": ["relation removed", "relations removed"],
  "relation-reworded": ["relation reworded", "relations reworded"],
  "quantity-changed": ["quantity changed", "quantities changed"],
  "context-map-changed": ["change to the context map", "changes to the context map"],
};

/**
 * How many Model Changes there are of each kind: "3 terms added, 1 term redefined". The kinds come
 * in the order they are listed above, which is the order of CHANGE_KINDS. That list is not imported
 * here because a browser reads this file and is given the types of @clarity/history only.
 */
export function changeCounts(changes: ModelChange[]): string {
  const parts: string[] = [];
  for (const [kind, [one, many]] of Object.entries(CHANGE_LABELS)) {
    const n = changes.filter((c) => c.kind === kind).length;
    if (n) parts.push(`${n} ${n === 1 ? one : many}`);
  }
  return parts.join(", ") || "nothing in the model changed";
}

/** Where a model's directory moved from and to, as a sentence: "The model moved from core/ to the top of the repository." */
export function moveSentence(moved: { from: string; to: string }): string {
  const place = (dir: string): string => dir || "the top of the repository";
  return `The model moved from ${place(moved.from)} to ${place(moved.to)}.`;
}
