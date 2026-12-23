// Model Changes: every difference between two Clarity Domain Models, each named for what it is.
// Comparing is pure: it knows nothing of Git, and works on any two models. Nothing here needs
// Node, so a browser can use all of it.

import type { Model, OpenQuestion, Relation, Term } from "@clarity/model";

/** What every change to a Term, or to a Relation of a Term, says about that Term. */
interface OfTerm {
  /** The id of the Term after the change, or before it for a Term that was removed. */
  term: string;
  /** The Term's name after the change. */
  name: string;
  /** The Lineage of the Term. A History gives one; a comparison on its own does not. */
  lineage?: string;
}

export interface TermAdded extends OfTerm {
  kind: "term-added";
  /** The id of the context it was added to. */
  context: string;
}

export interface TermRemoved extends OfTerm {
  kind: "term-removed";
  context: string;
}

export interface TermRenamed extends OfTerm {
  kind: "term-renamed";
  /** The id of the Term before the change. */
  was: string;
  from: string;
  to: string;
}

export interface TermMoved extends OfTerm {
  kind: "term-moved";
  was: string;
  /** The ids of the contexts it moved between. */
  from: string;
  to: string;
}

export interface TermRedefined extends OfTerm {
  kind: "term-redefined";
  from: string;
  to: string;
}

export interface StatusChanged extends OfTerm {
  kind: "status-changed";
  from: string;
  to: string;
}

export type AmendedField = "kind" | "group" | "avoided words" | "replacement" | "former names";

export interface TermAmended extends OfTerm {
  kind: "term-amended";
  fields: { field: AmendedField; from: string; to: string }[];
  /** The Lineage this Term had until a Former Name joined it to an older one. */
  joined?: string;
}

/** A Relation as a change tells of it. */
export interface RelationRef {
  /** One of RELATION_TYPES. */
  type: string;
  /** The verb as it was written. Only a relation of type "verb" has one. */
  label?: string;
  /** The id of the Term it points at, or null when what was written names no Term. */
  target: string | null;
  /** The name of the Term it points at, or what was written when it names none. */
  targetName: string;
  cardinality?: string;
}

interface OfRelation extends OfTerm {
  relation: RelationRef;
  /** The Lineage of the Term the Relation points at. */
  targetLineage?: string;
}

export interface RelationAdded extends OfRelation {
  kind: "relation-added";
}

export interface RelationRemoved extends OfRelation {
  kind: "relation-removed";
}

export interface RelationReworded extends OfRelation {
  kind: "relation-reworded";
  /** The verbs, as they were written. `relation` is the Relation as it reads now. */
  from: string;
  to: string;
}

export interface QuantityChanged extends OfRelation {
  kind: "quantity-changed";
  /** One of CARDINALITIES, or null where no quantity is given. */
  from: string | null;
  to: string | null;
}

export interface ContextMapChanged {
  kind: "context-map-changed";
  what: "model" | "context" | "external-system" | "relationship";
  change: "added" | "removed" | "changed";
  /** The name of the context or external system, or the relationship written out. */
  subject: string;
  /** What about it changed, where it was changed and not added or removed. */
  fields?: { field: string; from: string; to: string }[];
}

/** One Term that an Open Question mentions, as a change to the Open Question tells of it. */
export interface MentionedTerm {
  /** The id of the Term after the change, or before it for a Term that was removed. */
  term: string;
  /** How the question writes it. */
  text: string;
  /** The Lineage of the Term. A History gives one; a comparison on its own does not. */
  lineage?: string;
}

interface OfQuestion {
  /** The id of the context whose Open Question it is. */
  context: string;
  /** The question as it reads now, or as it last read. */
  question: string;
  /** Every Term it mentions, or mentioned before. The change belongs to the Lineage of each. */
  mentions: MentionedTerm[];
}

export interface QuestionAsked extends OfQuestion {
  kind: "question-asked";
}

export interface QuestionSettled extends OfQuestion {
  kind: "question-settled";
}

export interface QuestionAmended extends OfQuestion {
  kind: "question-amended";
  fields: { field: "wording" | "context" | "asked of" | "options"; from: string; to: string }[];
}

export type QuestionChange = QuestionAsked | QuestionSettled | QuestionAmended;

export type TermChange =
  | TermAdded
  | TermRemoved
  | TermRenamed
  | TermMoved
  | TermRedefined
  | StatusChanged
  | TermAmended;
export type RelationChange = RelationAdded | RelationRemoved | RelationReworded | QuantityChanged;
export type ModelChange = TermChange | RelationChange | QuestionChange | ContextMapChanged;

export const CHANGE_KINDS: readonly ModelChange["kind"][] = [
  "term-added",
  "term-removed",
  "term-renamed",
  "term-moved",
  "term-redefined",
  "status-changed",
  "term-amended",
  "relation-added",
  "relation-removed",
  "relation-reworded",
  "quantity-changed",
  "question-asked",
  "question-settled",
  "question-amended",
  "context-map-changed",
];

/** One Term on both sides of a comparison. `before` is null for a Term added, `after` for one removed. */
export interface Pair {
  before: Term | null;
  after: Term | null;
}

export interface Comparison {
  changes: ModelChange[];
  /** Every Term of either model, paired with itself on the other side where it is there. */
  pairs: Pair[];
}

/** A model with nothing in it: what the first Revision of a History is compared with. */
export const EMPTY_MODEL: Model = {
  name: "",
  summary: "",
  contexts: [],
  externalSystems: [],
  contextRelationships: [],
  outsideTerms: [],
  openQuestions: [],
  terms: [],
};

const lower = (text: string): string => text.trim().toLowerCase();
const listed = (items: string[]): string => items.toSorted().join(", ");

/** Pair the Terms that left with the Terms that arrived, where one is the other under a new name or in a new place. */
function match(removed: Term[], added: Term[]): Map<Term, Term> {
  const pairs = new Map<Term, Term>();
  const taken = new Set<Term>();
  const pair = (before: Term, after: Term): void => {
    pairs.set(after, before);
    taken.add(before);
  };
  const free = (terms: Term[]): Term[] => terms.filter((t) => !taken.has(t) && !pairs.has(t));

  // A Former Name says so outright.
  for (const after of added) {
    for (const former of after.renamedFrom) {
      const before = free(removed).find(
        (t) => lower(t.name) === lower(former.name) && t.context === (former.context ?? after.context),
      );
      if (before) {
        pair(before, after);
        break;
      }
    }
  }
  // The same name in another context is a move, where only one Term could be meant.
  for (const after of free(added)) {
    const same = (t: Term): boolean => lower(t.name) === lower(after.name);
    const candidates = free(removed).filter((t) => same(t) && t.context !== after.context);
    if (candidates.length === 1 && free(added).filter(same).length === 1) pair(candidates[0], after);
  }
  // The same definition, word for word, in the same context is a rename.
  for (const after of free(added)) {
    if (!after.definition) continue;
    const same = (t: Term): boolean => t.context === after.context && t.definition === after.definition;
    const candidates = free(removed).filter(same);
    if (candidates.length === 1 && free(added).filter(same).length === 1) pair(candidates[0], after);
  }
  return pairs;
}

/** Every way prose writes a name: "Leg", "Legs", "**Leg**s", "**Legs**", and "Itineraries" for "Itinerary". */
function written(name: string): RegExp {
  const exact = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const ies = /[^aeiou]y$/i.test(name) ? `${exact(name.slice(0, -1))}(ies)|` : "()";
  return new RegExp(`(?<![\\p{L}\\p{N}])(?:${ies}${exact(name)}(\\*\\*)?(es|s)?)(?![\\p{L}\\p{N}])`, "gu");
}

/** The contexts a piece of prose belongs to, or null when it belongs to the whole model. */
type Place = string[] | null;

/**
 * Tells whether two pieces of prose say the same thing. They do when they are the same word for
 * word, and when they differ only by the names of Terms renamed between the two models. A name
 * stands for the renamed Term unless another Term where the prose is written has that name.
 */
function sameProse(
  before: Model,
  after: Model,
  pairs: Pair[],
): (from: string, to: string, was: Place, is: Place) => boolean {
  const renames = pairs
    .flatMap(({ before: b, after: a }) => (b && a && b.name !== a.name ? [{ b, a }] : []))
    // Each renamed Term is written as one character that no prose holds.
    .map(({ b, a }, i) => ({
      b,
      a,
      mark: String.fromCharCode(0xe000 + i),
      old: written(b.name),
      new: written(a.name),
    }));
  const plural = "\uf8ff";
  const taken = (model: Model, term: Term, place: Place): boolean =>
    model.terms.some(
      (t) => t !== term && lower(t.name) === lower(term.name) && (place === null || place.includes(t.context)),
    );
  const read = (text: string, side: "b" | "a", place: Place): string => {
    let out = text;
    // The longest name on this side first, so that one name inside another is not read in its place.
    for (const rename of renames.toSorted((x, y) => y[side].name.length - x[side].name.length)) {
      if (taken(side === "b" ? before : after, rename[side], place)) continue;
      out = out.replace(
        side === "b" ? rename.old : rename.new,
        (_, ies: string | undefined, bold: string | undefined, s: string | undefined) =>
          `${rename.mark}${bold ?? ""}${ies || s ? plural : ""}`,
      );
    }
    // "a Leg" may become "an Itinerary Part".
    return out.replace(/\b([Aa])n(?=\s+(?:\*\*)?[\ue000-\uf8fe])/g, "$1");
  };
  return (from, to, was, is) =>
    from === to || (renames.length > 0 && renames.length < 0x1800 && read(from, "b", was) === read(to, "a", is));
}

/** The context maps of the two models, compared. */
function mapChanges(
  before: Model,
  after: Model,
  same: (from: string, to: string, was: Place, is: Place) => boolean,
): ContextMapChanged[] {
  const changes: ContextMapChanged[] = [];
  /** Each field with what it was and is, and where it is written when it is prose that may name Terms. */
  type Field = [string, string, string, Place?];
  const differences = (pairs: Field[]): { field: string; from: string; to: string }[] =>
    pairs
      .filter(([, from, to, place]) => (place === undefined ? from !== to : !same(from, to, place, place)))
      .map(([field, from, to]) => ({ field, from, to }));
  const compareAll = <T>(
    what: ContextMapChanged["what"],
    olds: T[],
    news: T[],
    key: (item: T) => string,
    subject: (item: T, model: Model) => string,
    fields: (a: T, b: T) => Field[],
  ): void => {
    const oldByKey = new Map(olds.map((item) => [key(item), item]));
    const newByKey = new Map(news.map((item) => [key(item), item]));
    for (const [k, item] of newByKey) {
      const old = oldByKey.get(k);
      if (!old) changes.push({ kind: "context-map-changed", what, change: "added", subject: subject(item, after) });
      else {
        const changed = differences(fields(old, item));
        if (changed.length) {
          changes.push({
            kind: "context-map-changed",
            what,
            change: "changed",
            subject: subject(item, after),
            fields: changed,
          });
        }
      }
    }
    for (const [k, item] of oldByKey) {
      if (!newByKey.has(k)) {
        changes.push({ kind: "context-map-changed", what, change: "removed", subject: subject(item, before) });
      }
    }
  };

  // A model that has only just come to be, or has gone, says so through its contexts and terms.
  if (before.contexts.length && after.contexts.length) {
    const changed = differences([
      ["name", before.name, after.name],
      ["summary", before.summary, after.summary, null],
    ]);
    if (changed.length) {
      changes.push({
        kind: "context-map-changed",
        what: "model",
        change: "changed",
        subject: after.name,
        fields: changed,
      });
    }
  }
  compareAll(
    "context",
    before.contexts,
    after.contexts,
    (c) => c.id,
    (c) => c.name,
    (a, b) => [
      ["name", a.name, b.name],
      ["role", a.role ?? "", b.role ?? ""],
      ["parent", a.parent ?? "", b.parent ?? ""],
      ["summary", a.summary, b.summary, [b.id]],
    ],
  );
  compareAll(
    "external-system",
    before.externalSystems,
    after.externalSystems,
    (s) => s.id,
    (s) => s.name,
    (a, b) => [
      ["name", a.name, b.name],
      ["summary", a.summary, b.summary, null],
    ],
  );
  const end = (id: string, model: Model): string =>
    model.contexts.find((c) => c.id === id)?.name ?? model.externalSystems.find((s) => s.id === id)?.name ?? id;
  compareAll(
    "relationship",
    before.contextRelationships,
    after.contextRelationships,
    // Where each end needs the other, the order the two are written in says nothing.
    (r) => (r.mutual ? `${[r.downstream, r.upstream].toSorted().join("|")}|both` : `${r.downstream}|${r.upstream}|one`),
    (r, model) => `${end(r.downstream, model)} ${r.mutual ? "<->" : "->"} ${end(r.upstream, model)}`,
    (a, b) => [["description", a.description, b.description, [b.upstream, b.downstream]]],
  );
  return changes;
}

/** What a question opens with, up to its first colon, where that names the Terms it is about. */
const opening = (question: OpenQuestion): string | null => /^(\*\*[^:]*):/.exec(question.text)?.[1] ?? null;

/** How alike two questions that open with the same Terms must be to be one question in other words. */
const REWORDED = 0.6;
/** The same, where they open with different Terms: the same words asked of another Term are another question. */
const REWORDED_ELSEWHERE = 0.8;

/**
 * How alike two texts are, from 0 to 1: the share of their pairs of neighbouring letters that both
 * have. A slip in one word costs little, and so does moving words about.
 */
function likeness(one: string, other: string): number {
  const pairsOf = (text: string): string[] =>
    (text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).flatMap((word) => {
      const padded = ` ${word} `;
      return Array.from({ length: padded.length - 1 }, (_, i) => padded.slice(i, i + 2));
    });
  const [a, b] = [pairsOf(one), pairsOf(other)];
  const left = new Map<string, number>();
  for (const pair of b) left.set(pair, (left.get(pair) ?? 0) + 1);
  let shared = 0;
  for (const pair of a) {
    const n = left.get(pair) ?? 0;
    if (!n) continue;
    left.set(pair, n - 1);
    shared += 1;
  }
  return a.length + b.length ? (2 * shared) / (a.length + b.length) : 1;
}

/**
 * The Open Questions of the two models, compared. One that is worded the same is the same one. So
 * is one that is worded nearly the same in the same context.
 */
function questionChanges(
  before: Model,
  after: Model,
  now: Map<string, string>,
  same: (from: string, to: string, was: Place, is: Place) => boolean,
): QuestionChange[] {
  const arrived = new Set(after.openQuestions);
  const gone = new Set(before.openQuestions);
  const kept: [OpenQuestion, OpenQuestion][] = [];
  const alike = (b: OpenQuestion, a: OpenQuestion): boolean => same(b.text, a.text, [b.context], [a.context]);
  const keep = (b: OpenQuestion, a: OpenQuestion): void => {
    kept.push([b, a]);
    gone.delete(b);
    arrived.delete(a);
  };
  for (const here of [true, false]) {
    for (const a of arrived) {
      const b = [...gone].find((q) => (q.context === a.context) === here && alike(q, a));
      if (b) keep(b, a);
    }
  }
  // Then the closest in wording, best first, so that each question goes to the one most like it.
  const names = new Map(after.terms.map((t) => [t.id, t.name]));
  /** The words of a question before the change, with each Term it mentions called what it is called now. */
  const asNow = (q: OpenQuestion, text: string): string =>
    text.replace(/\*\*([^*]+)\*\*/g, (whole, name: string) => {
      const target = q.mentions.find((m) => m.text.toLowerCase() === name.trim().toLowerCase())?.target;
      return names.get((target && now.get(target)) ?? "") ?? whole;
    });
  const close: { b: OpenQuestion; a: OpenQuestion; score: number }[] = [];
  for (const b of gone) {
    for (const a of arrived) {
      if (b.context !== a.context) continue;
      const [was, is] = [opening(b), opening(a)];
      const opensAlike = was === null || is === null ? was === is : same(was, is, [b.context], [a.context]);
      // The Terms both open with say nothing of whether the same thing is asked of them.
      const rest = (q: OpenQuestion): string => (opensAlike ? q.text.slice(opening(q)?.length ?? 0) : q.text);
      const score = likeness(asNow(b, rest(b)), rest(a));
      if (score >= (opensAlike ? REWORDED : REWORDED_ELSEWHERE)) close.push({ b, a, score });
    }
  }
  for (const { b, a } of close.toSorted((x, y) => y.score - x.score)) if (gone.has(b) && arrived.has(a)) keep(b, a);

  const mentioned = (...sides: { question: OpenQuestion; old: boolean }[]): MentionedTerm[] => {
    const found = new Map<string, MentionedTerm>();
    for (const { question, old } of sides) {
      for (const { text, target } of question.mentions) {
        if (!target) continue;
        // A Term that has gone keeps the id it had.
        const is = old ? now.get(target) : target;
        const term = is && !is.startsWith("gone:") ? is : target;
        if (!found.has(term)) found.set(term, { term, text });
      }
    }
    return [...found.values()];
  };
  const contextName = (id: string, model: Model): string =>
    [...model.contexts, ...model.externalSystems].find((c) => c.id === id)?.name ?? id;
  const changes: QuestionChange[] = [];
  for (const q of gone)
    changes.push({
      kind: "question-settled",
      context: q.context,
      question: q.text,
      mentions: mentioned({ question: q, old: true }),
    });
  for (const [b, a] of kept) {
    const fields: QuestionAmended["fields"] = [];
    if (!alike(b, a)) fields.push({ field: "wording", from: b.text, to: a.text });
    if (b.context !== a.context)
      fields.push({ field: "context", from: contextName(b.context, before), to: contextName(a.context, after) });
    // A question that moves with its context is still asked of the context that holds it.
    if (b.askedOf !== a.askedOf && !(b.askedOf === b.context && a.askedOf === a.context))
      fields.push({ field: "asked of", from: contextName(b.askedOf, before), to: contextName(a.askedOf, after) });
    const options = (q: OpenQuestion): string => (q.options ?? []).join("; ");
    if (!same(options(b), options(a), [b.context], [a.context]))
      fields.push({ field: "options", from: options(b), to: options(a) });
    if (fields.length)
      changes.push({
        kind: "question-amended",
        context: a.context,
        question: a.text,
        mentions: mentioned({ question: a, old: false }, { question: b, old: true }),
        fields,
      });
  }
  for (const q of arrived)
    changes.push({
      kind: "question-asked",
      context: q.context,
      question: q.text,
      mentions: mentioned({ question: q, old: false }),
    });
  return changes;
}

/**
 * Every difference between two models, as Model Changes. A Term is the same Term on both sides
 * when it has the same id, when the later one gives the earlier name as a Former Name, when it
 * has moved to another context under the same name, or when it keeps its definition word for word.
 * A definition, or a description in the context map, that differs only by the name of a Term
 * renamed between the two models has not changed.
 */
export function compare(before: Model, after: Model): Comparison {
  const beforeById = new Map(before.terms.map((t) => [t.id, t]));
  const afterById = new Map(after.terms.map((t) => [t.id, t]));
  const matched = match(
    before.terms.filter((t) => !afterById.has(t.id)),
    after.terms.filter((t) => !beforeById.has(t.id)),
  );
  const earlier = (term: Term): Term | null => beforeById.get(term.id) ?? matched.get(term) ?? null;
  const pairs: Pair[] = after.terms.map((term) => ({ before: earlier(term), after: term }));
  const kept = new Set(pairs.map((p) => p.before));
  for (const term of before.terms) if (!kept.has(term)) pairs.push({ before: term, after: null });
  const sameText = sameProse(before, after, pairs);
  const changes: ModelChange[] = [...mapChanges(before, after, sameText)];

  /** Where a Term of the earlier model is now: its id in the later model, or its old id marked as gone. */
  const now = new Map<string, string>();
  for (const { before: b, after: a } of pairs) if (b) now.set(b.id, a ? a.id : `gone:${b.id}`);

  const ref = (relation: Relation, model: Map<string, Term>): RelationRef => ({
    type: relation.type,
    ...(relation.label ? { label: relation.label } : {}),
    target: relation.target,
    targetName: (relation.target ? model.get(relation.target)?.name : undefined) ?? relation.targetText,
    ...(relation.cardinality ? { cardinality: relation.cardinality } : {}),
  });
  /** What a Relation points at, said the same way on both sides. */
  const pointsAt = (relation: Relation, side: "before" | "after"): string => {
    if (!relation.target) return `?${lower(relation.targetText)}`;
    return side === "before" ? (now.get(relation.target) ?? relation.target) : relation.target;
  };
  const says = (relation: Relation): string => `${relation.type}|${relation.verb ?? ""}`;

  // What left is told before what arrived and what stayed.
  for (const { before: b, after: a } of [...pairs.filter((p) => !p.after), ...pairs.filter((p) => p.after)]) {
    if (!b && a) {
      changes.push({ kind: "term-added", term: a.id, name: a.name, context: a.context });
      for (const relation of a.relations) {
        changes.push({ kind: "relation-added", term: a.id, name: a.name, relation: ref(relation, afterById) });
      }
      continue;
    }
    if (b && !a) {
      for (const relation of b.relations) {
        changes.push({ kind: "relation-removed", term: b.id, name: b.name, relation: ref(relation, beforeById) });
      }
      changes.push({ kind: "term-removed", term: b.id, name: b.name, context: b.context });
      continue;
    }
    if (!a || !b) continue;
    const of = { term: a.id, name: a.name };
    if (b.context !== a.context) changes.push({ kind: "term-moved", ...of, was: b.id, from: b.context, to: a.context });
    if (b.name !== a.name) changes.push({ kind: "term-renamed", ...of, was: b.id, from: b.name, to: a.name });
    if (!sameText(b.definition, a.definition, [b.context], [a.context])) {
      changes.push({ kind: "term-redefined", ...of, from: b.definition, to: a.definition });
    }
    if (b.status !== a.status) changes.push({ kind: "status-changed", ...of, from: b.status, to: a.status });

    const formerNames = (t: Term): string =>
      listed(t.renamedFrom.map((f) => (f.context && f.context !== t.context ? `${f.name} (${f.context})` : f.name)));
    const replacement = (id: string | null, model: Map<string, Term>): string =>
      id ? (model.get(id)?.name ?? id) : "";
    const replacedSame = (b.replacedBy ? (now.get(b.replacedBy) ?? b.replacedBy) : null) === a.replacedBy;
    const fields: TermAmended["fields"] = [];
    if (b.kind !== a.kind) fields.push({ field: "kind", from: b.kind, to: a.kind });
    if ((b.group ?? "") !== (a.group ?? "")) fields.push({ field: "group", from: b.group ?? "", to: a.group ?? "" });
    if (listed(b.avoid) !== listed(a.avoid)) {
      fields.push({ field: "avoided words", from: listed(b.avoid), to: listed(a.avoid) });
    }
    if (!replacedSame) {
      fields.push({
        field: "replacement",
        from: replacement(b.replacedBy, beforeById),
        to: replacement(a.replacedBy, afterById),
      });
    }
    if (formerNames(b) !== formerNames(a)) {
      fields.push({ field: "former names", from: formerNames(b), to: formerNames(a) });
    }
    if (fields.length) changes.push({ kind: "term-amended", ...of, fields });

    // Relations. One counts as the same for as long as it says the same thing of the same two Terms.
    const key = (relation: Relation, side: "before" | "after"): string =>
      `${says(relation)}|${pointsAt(relation, side)}`;
    const olds = new Map(b.relations.map((r) => [key(r, "before"), r]));
    const news = new Map(a.relations.map((r) => [key(r, "after"), r]));
    const quantity = (old: Relation, relation: Relation): void => {
      if ((old.cardinality ?? null) === (relation.cardinality ?? null)) return;
      changes.push({
        kind: "quantity-changed",
        ...of,
        relation: ref(relation, afterById),
        from: old.cardinality ?? null,
        to: relation.cardinality ?? null,
      });
    };
    const gone: Relation[] = [];
    const arrived: Relation[] = [];
    for (const [k, old] of olds) {
      const relation = news.get(k);
      if (relation) quantity(old, relation);
      else gone.push(old);
    }
    for (const [k, relation] of news) if (!olds.has(k)) arrived.push(relation);

    const settled = new Set<Relation>();
    for (const relation of arrived) {
      const target = pointsAt(relation, "after");
      // One that was written before its Term existed, or outlives it, is the same Relation still.
      const text = (r: Relation, model: Map<string, Term>): string =>
        lower((r.target ? model.get(r.target)?.name : undefined) ?? r.targetText.split("/").at(-1) ?? "");
      const same = gone.find(
        (old) =>
          !settled.has(old) &&
          says(old) === says(relation) &&
          !old.target !== !relation.target &&
          text(old, beforeById) === text(relation, afterById),
      );
      if (same) {
        settled.add(same).add(relation);
        quantity(same, relation);
        continue;
      }
      // One taken away and one put in between the same two Terms is the Relation given a new verb.
      const between = (list: Relation[], side: "before" | "after"): Relation[] =>
        list.filter((r) => !settled.has(r) && r.type === "verb" && pointsAt(r, side) === target);
      const others = between(gone, "before");
      if (relation.type === "verb" && others.length === 1 && between(arrived, "after").length === 1) {
        const old = others[0];
        settled.add(old).add(relation);
        changes.push({
          kind: "relation-reworded",
          ...of,
          relation: ref(relation, afterById),
          from: old.label ?? old.verb ?? "",
          to: relation.label ?? relation.verb ?? "",
        });
        quantity(old, relation);
      }
    }
    for (const old of gone) {
      if (!settled.has(old)) changes.push({ kind: "relation-removed", ...of, relation: ref(old, beforeById) });
    }
    for (const relation of arrived) {
      if (!settled.has(relation)) changes.push({ kind: "relation-added", ...of, relation: ref(relation, afterById) });
    }
  }
  changes.push(...questionChanges(before, after, now, sameText));
  return { changes, pairs };
}

/** A recorded change to a Repository. The author's address is not kept. */
export interface Commit {
  hash: string;
  author: string;
  /** When it was written, as an ISO date. */
  time: string;
  /** The first line of its message. */
  subject: string;
}

/** One Revision as the store keeps it: its Commit and the Model Changes that led to it. */
export interface StoredRevision {
  commit: Commit;
  /** True when the Translator could not read the files of this Commit in full. It has no changes. */
  unreadable?: true;
  /** The first thing the Translator could not read, in its own words. */
  reason?: string;
  /**
   * The model's directory at this Commit, relative to the top of the repository, when it is not
   * the directory the model is in now: "" at the top, otherwise ending in "/".
   */
  dir?: string;
  /** Where the model's directory moved from and to, when this is the first Revision read from a new place. */
  moved?: { from: string; to: string };
  changes: ModelChange[];
}

/** A Model Change and the Commit it was made in. */
export interface Dated {
  commit: Commit;
  change: ModelChange;
}

/** One Term followed through every Revision, whatever it was called and wherever it was. */
export interface Lineage {
  id: string;
  /** The id of the Term now, or null when the Term is no longer in the model. */
  term: string | null;
  /** The name it has now, or had last. */
  name: string;
  /** Every name it has gone by, oldest first. */
  names: string[];
  /** Its Model Changes, oldest first: those to the Term, to the Relations it starts and to the Open Questions that mention it. */
  changes: Dated[];
}
