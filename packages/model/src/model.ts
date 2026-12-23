// The Clarity Domain Model: the one form every Authored Format is read into (see docs/model.md).
// `normalise` takes what a Translator hands over, fills defaults and resolves what terms point at.
// This module imports nothing, so the browser loads it as it is.

// The values below are what a model may use. A model read from files can hold others, which is
// why the fields that take them are plain strings: the Rules report a value that is not listed.
export const KINDS: readonly string[] = ["entity", "value", "event", "action", "state", "role", "policy", "concept"];
export const STATUSES: readonly string[] = ["accepted", "proposed", "deprecated", "unreviewed"];
/** The Status of a Term brought in by Migrate and not yet considered by a Domain Owner. */
export const UNREVIEWED = "unreviewed";
// A relation says one of three things: a term is a kind of another, is a state of another, or is
// related to another in the way a verb says. The verb is the model's own and any verb may be used.
export const RELATION_TYPES: readonly string[] = ["is-a", "state-of", "verb"];
export const CARDINALITIES: readonly string[] = ["1", "0..1", "0..*", "1..*"];
export const ROLES: readonly string[] = ["core", "supporting", "generic"];
/** Where one part of a model was read from. */
export interface Source {
  file: string;
  line?: number;
}

export type Severity = "error" | "warning" | "info";

/** One thing that is wrong, or that a person should look at, and where it applies. */
export interface Finding {
  severity: Severity;
  code: string;
  message: string;
  file?: string;
  line?: number;
  /** The id of the term it is about. */
  term?: string;
  /** The id of the context it is about, where it is about one. */
  context?: string;
}

export interface Context {
  /** Immediate enclosing Bounded Context. This grants no access to its Terms. */
  parent?: string;
  /** Written under a heading in a shared Glossary. */
  inline?: true;
  id: string;
  name: string;
  summary: string;
  role: string | null;
  groups: string[];
  /** What a group's heading says of it, by the group's name, for the groups that open with a description. */
  groupDescriptions?: Record<string, string>;
  /** Listed under "To review": its Design Warnings are held back until Review has finished with it. */
  underReview?: true;
  source?: Source;
}

export interface ExternalSystem {
  id: string;
  name: string;
  summary: string;
  /** The groups its terms are written under. Empty for an external system that has no terms. */
  groups: string[];
  /** What a group's heading says of it, by the group's name, for the groups that open with a description. */
  groupDescriptions?: Record<string, string>;
  source?: Source;
}

/** A statement that one context needs words of another, or of an external system. */
export interface ContextRelationship {
  /** The end that is needed: the id of a context or an external system. */
  upstream: string;
  /** The end that needs it, which is the end that states the relationship. */
  downstream: string;
  /** Present when each end needs the other. */
  mutual?: true;
  /** The note of what crosses the boundary. */
  description: string;
  source?: Source;
}

/** A term of another context, or of an external system, that a context declares it uses. */
export interface OutsideTerm {
  /** The id of the context that declares it. */
  context: string;
  /** The id of the context or external system it is said to come from, or what was written when that names neither. */
  from: string;
  /** The name as it was written. */
  name: string;
  /** The id of the term, or null when the context it comes from has no such term. */
  target: string | null;
  /** How the word is narrowed in the context that declares it, where that is said. */
  note?: string;
  source?: Source;
}

export interface Relation {
  /** One of RELATION_TYPES. */
  type: string;
  /** The id of the term it points at, or null when what was written does not resolve. */
  target: string | null;
  /** The target as it was written. */
  targetText: string;
  /** The verb as it was written. */
  label?: string;
  /** The verb in lower case, to group relations by. Only a relation of type "verb" has one. */
  verb?: string;
  /** One of CARDINALITIES. */
  cardinality?: string;
  source?: Source;
}

/** A use of another term's name, in bold, inside a definition. */
export interface Mention {
  text: string;
  target: string | null;
  ambiguous?: true;
  /**
   * The ids of the terms of other contexts that go by this name, where the context declares its
   * Outside Terms and has not declared this one. Such a mention points at nothing.
   */
  undeclared?: string[];
}

/** A name a term used to go by, and the context it was in then. */
export interface FormerName {
  name: string;
  context: string | null;
}

export interface Term {
  /** "<context id>/<slug of the name>". */
  id: string;
  context: string;
  name: string;
  group: string | null;
  kind: string;
  status: string;
  definition: string;
  avoid: string[];
  replacedBy: string | null;
  renamedFrom: FormerName[];
  relations: Relation[];
  mentions: Mention[];
  source?: Source;
}

/** Something about the language of a context that is not settled, until a Domain Owner answers it. */
export interface OpenQuestion {
  /** "<context id>/<hash of its title>", as a term has its context and its name. Of the whole text where it has no title. */
  id: string;
  /** The id of the context that holds it. */
  context: string;
  /** The brief name before the first colon, as it was written. Left out where there is none. */
  title?: string;
  /** The whole of it as it was written, title included, with the terms it mentions in bold. */
  text: string;
  /** The id of the context whose Domain Owner can answer it: the one that holds it, unless another is named. */
  askedOf: string;
  /** The answers put forward, where there are any. */
  options?: string[];
  mentions: Mention[];
  source?: Source;
}

export interface Model {
  name: string;
  summary: string;
  contexts: Context[];
  externalSystems: ExternalSystem[];
  contextRelationships: ContextRelationship[];
  /** The Outside Terms each context declares, in the order written. Empty where the Authored Format declares none. */
  outsideTerms: OutsideTerm[];
  /** In the order their contexts are listed, and then as written. */
  openQuestions: OpenQuestion[];
  terms: Term[];
}

// What a Translator hands over: the model above with defaults left out and targets written loosely.

export interface RawRelation {
  type: string;
  /** A term name, or "<context id or name>/<term name>". */
  target: string;
  label?: string;
  cardinality?: string | number;
  source?: Source;
}

export interface RawTerm {
  /** The id or the name of its context. */
  context?: string;
  name?: string;
  group?: string | null;
  kind?: string;
  status?: string;
  definition?: string;
  avoid?: string[];
  replacedBy?: string | null;
  renamedFrom?: (string | { name: string; context?: string })[];
  relations?: RawRelation[];
  source?: Source;
}

export interface RawContext {
  /** Immediate enclosing Bounded Context. This grants no access to its Terms. */
  parent?: string;
  /** Written under a heading in a shared Glossary. */
  inline?: true;
  id?: string;
  name?: string;
  summary?: string;
  role?: string | null;
  groups?: string[];
  groupDescriptions?: Record<string, string>;
  underReview?: boolean;
  source?: Source;
}

export interface RawExternalSystem {
  id?: string;
  name?: string;
  summary?: string;
  groups?: string[];
  groupDescriptions?: Record<string, string>;
  source?: Source;
}

export interface RawContextRelationship {
  /** The end that is needed. */
  upstream?: string;
  /** The end that needs it. */
  downstream?: string;
  /** True when each end needs the other. */
  mutual?: boolean;
  description?: string;
  source?: Source;
}

export interface RawOutsideTerm {
  /** The id or the name of the context that declares it. */
  context?: string;
  /** The id or the name of the context or external system it comes from. */
  from?: string;
  name?: string;
  note?: string;
  source?: Source;
}

export interface RawOpenQuestion {
  /** The id or the name of the context that holds it. */
  context?: string;
  text?: string;
  /** The id or the name of the context it is asked of, where that is another. */
  askedOf?: string;
  options?: string[];
  source?: Source;
}

export interface RawModel {
  name?: string;
  summary?: string;
  contexts?: RawContext[];
  externalSystems?: RawExternalSystem[];
  contextRelationships?: RawContextRelationship[];
  /**
   * The Outside Terms each context declares. Given, even when empty, a name resolves in its own
   * context and then among the Outside Terms its context declares, and nowhere else. Left out, as by
   * an Authored Format that declares none, a name is looked for in every context.
   */
  outsideTerms?: RawOutsideTerm[];
  openQuestions?: RawOpenQuestion[];
  terms?: RawTerm[];
}

/** The code that the language of one context applies to: a directory, and everything below it. */
export interface ContextScope {
  /** The id of the context. */
  context: string;
  /** The directory, relative to the model's directory, with "/" between its parts. "" is the model's directory itself. */
  dir: string;
}

/** A Check that the model's files ask to be run, by name, with whatever they say about how. */
export interface CheckAsked {
  check: string;
  /** What the files say about how to run it, as they wrote it. The Check gives each option its meaning. */
  options: Record<string, string>;
  source?: Source;
}

/** What a Translator's `load` returns. */
export interface Translated {
  model: RawModel;
  diagnostics: Finding[];
  /** The files that were read, relative to the model's directory. */
  files?: string[];
  formatVersion?: string;
  /** The Context Scope of each context, for a Check to know which code to hold to which words. */
  scopes?: ContextScope[];
  /** The Checks the model's files ask for. None are run unless asked for. */
  checks?: CheckAsked[];
  /** Paths below the model's directory that are no part of it, and that no Check should read. */
  leftOut?: string[];
}

/** Reads the files of one Authored Format below `dir`. */
export type Load = (dir: string) => Promise<Translated>;

/**
 * The files a model is read from, wherever they are kept: a directory on disk, or the files of
 * one commit. Paths are relative to the model's directory, with "/" between their parts.
 */
export interface ModelFiles {
  /** The paths of the files that hold the model, in order. */
  paths(): string[];
  /** The text of one file, or null when there is no such file. */
  read(path: string): string | null;
}

/** A Translator: the reader of one Authored Format. */
export interface Translator {
  /** The name of the Authored Format. */
  format: string;
  /** Reads the model kept below a directory on disk. */
  load: Load;
  /** Reads the model kept in any set of files. */
  read: (files: ModelFiles) => Promise<Translated>;
  /** Whether a path is one of the files this format keeps a model in. */
  holdsModel: (path: string) => boolean;
  /**
   * The directories a model is kept in, among the paths of model files: "" for the directory the
   * paths are relative to, otherwise ending in "/". It is what lets History follow a model whose
   * directory has moved. A Translator need not have it.
   */
  modelRoots?: (paths: string[]) => string[];
  /** Writes changes to a model back into its files. A Translator need not have one. */
  writer?: Writer;
  /** The Format Versions this Translator reads, newest first. */
  versions?: readonly string[];
  /**
   * The files that would start a model in a directory, beside the files already there. Nothing
   * is written here: whoever asks writes them. Null when a model has already been started.
   */
  start?: (dir: string, options: StartOptions) => NewFile[] | null;
}

/** What a Translator is told when it is asked to start a model. */
export interface StartOptions {
  /** What to call the model. Words run together with hyphens are set apart. */
  name: string;
  /** The directory, relative to the model's, that holds the code of a first Bounded Context. */
  contextDir?: string;
}

/** A file that is to be written, and is not there yet. */
export interface NewFile {
  /** Relative to the model's directory, with "/" between its parts. */
  path: string;
  text: string;
}

/** A new name for one term. */
export interface Rename {
  /** The id of the term to rename. */
  term: string;
  /** The name it is to have. */
  to: string;
}

/** One line a Writer changed, added or took out. */
export interface WrittenLine {
  file: string;
  line: number;
  /** What the line holds, in a few words. */
  what: string;
}

/** What a Writer gives back. It writes nothing to disk itself. */
export interface Written {
  /** The new text of each file that changed, by its path. A file that is not here is as it was. */
  files: Record<string, string>;
  /** Each line that was changed, by its number before the change. */
  changed: WrittenLine[];
  /** Lines that still hold the old words in plain text, which only a person can judge. */
  leftAlone: WrittenLine[];
  /** Why nothing was changed, when the change was refused. */
  refused?: string;
}

/**
 * The Writer of a Translator: the part that writes to the files of its Authored Format. It changes
 * only what it is asked to, so that files it is given and not asked to change come back as they were.
 */
export interface Writer {
  /**
   * Gives a term a new name everywhere the model uses it: its definition, the relations that point
   * at it, the mentions of it in definitions, and a Former Name so that History follows it.
   */
  rename: (files: ModelFiles, rename: Rename) => Promise<Written>;
  /** Rewrites files written in an older Format Version as the newest one. A Writer need not have it. */
  upgrade?: (files: ModelFiles) => Promise<Written>;
  /**
   * Writes into the files the Outside Terms each context uses: those it relates to or mentions and
   * has not declared are added, and those it declares and no longer uses are taken out. What a
   * context says of an Outside Term is kept. A Writer need not have it.
   */
  declareOutsideTerms?: (files: ModelFiles) => Promise<Written>;
}

export interface Normalised {
  model: Model;
  diagnostics: Finding[];
  /** Whether the Context Map joins two contexts directly, in either direction. */
  areRelated: (a: string, b: string) => boolean;
}

/** "Route Specification" -> "route-specification"; "UN/LOCODE" -> "un-locode". */
export function slug(text: string): string {
  return text
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

const key = (text: string): string => text.trim().toLowerCase();

/** A Question Title is brief: what comes before a colon further on than this is part of the question. */
const LONGEST_TITLE = 80;

/** The title an Open Question opens with: what is written before its first colon. */
function questionTitle(text: string): string | undefined {
  const title = /^(.+?)\s*:(?=\s|$)/.exec(text)?.[1];
  return title && title.replaceAll("**", "").length <= LONGEST_TITLE ? title : undefined;
}

/**
 * The id an Open Question has by its context and its title, the title as FNV-1a in eight hexadecimal digits. Bold, capitals and
 * spacing make no difference. It is worked out here so that the browser gives the same one.
 */
export function questionId(context: string, title: string): string {
  let hash = 0x811c9dc5;
  for (const character of key(title.replaceAll("**", "")).replace(/\s+/g, " "))
    hash = Math.imul(hash ^ character.codePointAt(0)!, 0x01000193);
  return `${context}/${(hash >>> 0).toString(16).padStart(8, "0")}`;
}

/** The forms a word in running prose may stand for: "Legs" -> "Leg", "Itineraries" -> "Itinerary". */
function singulars(text: string): string[] {
  const t = text.trim().replace(/[’']s$/i, "");
  const forms = [t];
  if (/ies$/i.test(t)) forms.push(t.replace(/ies$/i, "y"));
  if (/es$/i.test(t)) forms.push(t.replace(/es$/i, ""));
  if (/s$/i.test(t)) forms.push(t.replace(/s$/i, ""));
  return forms;
}

/**
 * Normalise a raw model: fill defaults, assign term ids, resolve relation targets and the terms
 * each definition mentions in bold. Problems found on the way are returned as diagnostics.
 */
export function normalise(raw: RawModel): Normalised {
  const diagnostics: Finding[] = [];
  const report = (
    severity: Severity,
    code: string,
    message: string,
    about?: { source?: Source; id?: string },
  ): void => {
    diagnostics.push({
      severity,
      code,
      message,
      ...(about?.source?.file ? { file: about.source.file } : {}),
      ...(about?.source?.line ? { line: about.source.line } : {}),
      ...(about?.id ? { term: about.id } : {}),
    });
  };

  const contexts: Context[] = (raw.contexts ?? []).map((c) => ({
    id: c.id ?? slug(c.name ?? ""),
    ...(c.parent ? { parent: c.parent } : {}),
    ...(c.inline ? { inline: true as const } : {}),
    name: c.name ?? c.id ?? "",
    summary: (c.summary ?? "").trim(),
    role: c.role ?? null,
    groups: [...(c.groups ?? [])],
    ...(c.groupDescriptions && Object.keys(c.groupDescriptions).length
      ? { groupDescriptions: { ...c.groupDescriptions } }
      : {}),
    ...(c.underReview ? { underReview: true as const } : {}),
    ...(c.source ? { source: c.source } : {}),
  }));
  // Directory nesting cannot cycle, but other Translators can supply
  // arbitrary ids. Keep every context reachable even in an invalid model.
  const byId = new Map(contexts.map((c) => [c.id, c]));
  for (const context of contexts) {
    const seen = new Set([context.id]);
    let current = context;
    while (current.parent) {
      const parent = byId.get(current.parent);
      if (!parent || seen.has(parent.id)) {
        const location = { source: current.source };
        if (parent)
          report(
            "error",
            "context-cycle",
            `Nesting "${current.name}" within "${parent.name}" would make a Bounded Context contain itself.`,
            location,
          );
        else
          report(
            "error",
            "unknown-context",
            `The parent "${current.parent}" of "${current.name}" is not a Bounded Context.`,
            location,
          );
        delete current.parent;
        break;
      }
      seen.add(parent.id);
      current = parent;
    }
  }
  const externalSystems: ExternalSystem[] = (raw.externalSystems ?? []).map((s) => ({
    id: s.id ?? slug(s.name ?? ""),
    name: s.name ?? s.id ?? "",
    summary: (s.summary ?? "").trim(),
    groups: [...(s.groups ?? [])],
    ...(s.groupDescriptions && Object.keys(s.groupDescriptions).length
      ? { groupDescriptions: { ...s.groupDescriptions } }
      : {}),
    ...(s.source ? { source: s.source } : {}),
  }));

  // A context may be named by id or by name, in any case.
  const contextIds = new Map<string, string>();
  for (const c of contexts) {
    contextIds.set(key(c.id), c.id);
    contextIds.set(key(c.name), c.id);
  }
  const endIds = new Map(contextIds);
  for (const s of externalSystems) {
    endIds.set(key(s.id), s.id);
    endIds.set(key(s.name), s.id);
  }

  const contextRelationships: ContextRelationship[] = (raw.contextRelationships ?? []).map((r) => {
    const rel: ContextRelationship = {
      upstream: endIds.get(key(r.upstream ?? "")) ?? r.upstream ?? "",
      downstream: endIds.get(key(r.downstream ?? "")) ?? r.downstream ?? "",
      ...(r.mutual ? { mutual: true as const } : {}),
      description: (r.description ?? "").trim(),
      ...(r.source ? { source: r.source } : {}),
    };
    for (const end of [rel.upstream, rel.downstream]) {
      if (!endIds.has(key(end))) {
        report(
          "error",
          "unknown-context",
          `Context relationship names "${end}", which is neither a context nor an external system.`,
          { source: r.source },
        );
      }
    }
    return rel;
  });

  // Two contexts are related when the Context Map joins them directly, in either direction.
  const related = new Set<string>();
  for (const r of contextRelationships) {
    related.add(`${r.upstream}|${r.downstream}`);
    related.add(`${r.downstream}|${r.upstream}`);
  }
  const areRelated = (a: string, b: string): boolean => a === b || related.has(`${a}|${b}`);
  const nameOfHome = (id: string): string =>
    contexts.find((c) => c.id === id)?.name ?? externalSystems.find((s) => s.id === id)?.name ?? id;

  // An external system may have terms too, and for a name it then stands as a context does.
  const terms: Term[] = [];
  const byContext = new Map<string, Map<string, Term>>([...contexts, ...externalSystems].map((c) => [c.id, new Map()]));
  for (const t of raw.terms ?? []) {
    const contextId = endIds.get(key(t.context ?? ""));
    const term: Term = {
      id: `${contextId ?? slug(t.context ?? "unknown")}/${slug(t.name ?? "")}`,
      context: contextId ?? t.context ?? "",
      name: (t.name ?? "").trim(),
      group: t.group ?? null,
      kind: t.kind ?? "concept",
      status: t.status ?? "accepted",
      definition: (t.definition ?? "").replace(/\s+/g, " ").trim(),
      avoid: [...(t.avoid ?? [])],
      replacedBy: t.replacedBy ?? null,
      // Names this term used to go by, each in this context unless another is given.
      renamedFrom: (t.renamedFrom ?? []).map((r) =>
        typeof r === "string"
          ? { name: r, context: contextId ?? null }
          : { name: r.name, context: endIds.get(key(r.context ?? "")) ?? contextId ?? null },
      ),
      relations: (t.relations ?? []).map((r) => ({
        type: r.type,
        target: null,
        targetText: r.target,
        ...(r.label ? { label: r.label.trim() } : {}),
        ...(r.type === "verb" ? { verb: key(r.label ?? "") } : {}),
        ...(r.cardinality != null ? { cardinality: String(r.cardinality) } : {}),
        ...(r.source ? { source: r.source } : {}),
      })),
      mentions: [],
      ...(t.source ? { source: t.source } : {}),
    };
    terms.push(term);
    if (!contextId) {
      report(
        "error",
        "unknown-context",
        `Term "${term.name}" is in context "${t.context}", which does not exist.`,
        term,
      );
      continue;
    }
    const names = byContext.get(contextId)!;
    if (names.has(key(term.name))) {
      report("error", "duplicate-term", `"${term.name}" is defined twice in ${contextId}.`, term);
    } else {
      names.set(key(term.name), term);
    }
    const home = contexts.find((c) => c.id === contextId) ?? externalSystems.find((s) => s.id === contextId)!;
    if (term.group && !home.groups.includes(term.group)) home.groups.push(term.group);
  }

  // The Outside Terms each context declares. Where an Authored Format declares them, a name that is
  // neither a term of its own context nor declared there points at nothing.
  const declares = raw.outsideTerms !== undefined;
  const outsideTerms: OutsideTerm[] = [];
  const declared = new Map<string, Map<string, Term[]>>();
  const isDeclared = (context: string, term: Term): boolean =>
    declared.get(context)?.get(key(term.name))?.includes(term) ?? false;
  for (const o of raw.outsideTerms ?? []) {
    const context = endIds.get(key(o.context ?? "")) ?? o.context ?? "";
    const from = endIds.get(key(o.from ?? ""));
    const name = (o.name ?? "").trim();
    const entry: OutsideTerm = {
      context,
      from: from ?? o.from ?? "",
      name,
      target: null,
      ...(o.note?.trim() ? { note: o.note.trim() } : {}),
      ...(o.source ? { source: o.source } : {}),
    };
    outsideTerms.push(entry);
    if (!from) {
      report(
        "error",
        "unknown-context",
        `${nameOfHome(context)} declares "${name}" from "${o.from}", which is neither a context nor an external system.`,
        entry,
      );
      continue;
    }
    if (from === context) {
      report(
        "warning",
        "redundant-outside-term",
        `${nameOfHome(context)} declares "${name}" from itself. An Outside Term comes from another context: take the line out.`,
        entry,
      );
      continue;
    }
    const found = byContext.get(from)?.get(key(name));
    if (!found) {
      report(
        "error",
        "dangling-outside-term",
        `${nameOfHome(context)} declares "${name}" from ${nameOfHome(from)}, which has no term of that name.`,
        entry,
      );
      continue;
    }
    entry.target = found.id;
    const names = declared.get(context) ?? new Map<string, Term[]>();
    declared.set(context, names);
    const had = names.get(key(name)) ?? [];
    if (had.includes(found)) {
      report(
        "warning",
        "duplicate-outside-term",
        `${nameOfHome(context)} declares "${name}" from ${nameOfHome(from)} twice.`,
        entry,
      );
      continue;
    }
    if (had.length) {
      report(
        "error",
        "ambiguous-outside-term",
        `${nameOfHome(context)} declares "${name}" from ${nameOfHome(had[0].context)} and from ${nameOfHome(from)}, so a definition that mentions it cannot say which is meant. Declare one of them, and give the other meaning a term of ${nameOfHome(context)}'s own.`,
        entry,
      );
    }
    names.set(key(name), [...had, found]);
  }

  /** Resolve a loosely written target from a term's point of view. */
  const resolve = (text: string, from: Term): { term?: Term; ambiguous?: Term[] } => {
    const whole = key(text);
    const slash = text.indexOf("/");
    if (slash > 0) {
      const contextId = endIds.get(key(text.slice(0, slash)));
      const found = contextId && byContext.get(contextId)?.get(key(text.slice(slash + 1)));
      if (found) return { term: found };
    }
    const own = byContext.get(from.context)?.get(whole);
    if (own) return { term: own };
    const listed = declared.get(from.context)?.get(whole);
    if (listed?.length === 1) return { term: listed[0] };
    const elsewhere: Term[] = [];
    for (const names of byContext.values()) {
      const found = names.get(whole);
      if (found) elsewhere.push(found);
    }
    if (elsewhere.length === 1) return { term: elsewhere[0] };
    if (elsewhere.length > 1) return { ambiguous: elsewhere };
    return {};
  };

  for (const term of terms) {
    for (const relation of term.relations) {
      const at = relation.source ? { ...term, source: relation.source } : term;
      const { term: target, ambiguous } = resolve(relation.targetText, term);
      if (target) {
        relation.target = target.id;
        if (declares && target.context !== term.context && !isDeclared(term.context, target)) {
          report(
            "warning",
            "undeclared-outside-term",
            `"${term.name}" (${nameOfHome(term.context)}) ${relation.type === "verb" ? relation.verb : relation.type} "${target.name}" (${nameOfHome(target.context)}), which ${nameOfHome(term.context)} does not declare. Declare "${target.name}" among its Outside Terms, under ${nameOfHome(target.context)}.`,
            at,
          );
        }
      } else {
        const says = relation.type === "verb" ? relation.verb : relation.type;
        if (ambiguous) {
          report(
            "error",
            "ambiguous-target",
            `"${term.name}" ${says} "${relation.targetText}", which ${ambiguous.map((a) => a.context).join(" and ")} both define. Write it as "<context>/${relation.targetText}".`,
            at,
          );
        } else {
          report(
            "error",
            "dangling-relation",
            `"${term.name}" ${says} "${relation.targetText}", which is not a term.`,
            at,
          );
        }
      }
    }
    if (term.replacedBy) {
      const text = term.replacedBy;
      const { term: target } = resolve(text, term);
      term.replacedBy = target ? target.id : null;
      if (!target)
        report("error", "dangling-relation", `"${term.name}" is replaced by "${text}", which is not a term.`, term);
    }

    term.mentions = mentionsIn(term.definition, term.context, `The definition of "${term.name}"`, term, term);
  }

  const openQuestions: OpenQuestion[] = (raw.openQuestions ?? []).map((q) => {
    const context = endIds.get(key(q.context ?? "")) ?? q.context ?? "";
    const text = (q.text ?? "").replace(/\s+/g, " ").trim();
    const title = questionTitle(text);
    const options = (q.options ?? []).map((o) => o.trim()).filter(Boolean);
    const askedOf = q.askedOf === undefined ? context : endIds.get(key(q.askedOf));
    const at = { source: q.source };
    if (!askedOf)
      report(
        "warning",
        "unknown-context",
        `An Open Question of ${nameOfHome(context)} is asked of "${q.askedOf}", which is neither a context nor an external system.`,
        at,
      );
    return {
      id: questionId(context, title ?? text),
      context,
      ...(title ? { title } : {}),
      text,
      askedOf: askedOf ?? context,
      ...(options.length ? { options } : {}),
      mentions: mentionsIn([text, ...options].join("\n"), context, "An Open Question", at),
      ...(q.source ? { source: q.source } : {}),
    };
  });

  /**
   * The terms some prose of a context mentions in bold: its own context first, then the Outside
   * Terms the context declares. Where none are declared by the format: related contexts, then any.
   * A definition does not mention the term it defines, which is `self`.
   */
  function mentionsIn(
    prose: string,
    context: string,
    what: string,
    at: { source?: Source; id?: string },
    self?: Term,
  ): Mention[] {
    const mentions: Mention[] = [];
    const seen = new Set<string>();
    for (const match of prose.matchAll(/\*\*([^*]+)\*\*/g)) {
      const text = match[1].trim();
      if (seen.has(key(text))) continue;
      seen.add(key(text));
      let target: Term | null = null;
      let ambiguous = false;
      let undeclared: Term[] = [];
      for (const form of singulars(text)) {
        const own = byContext.get(context)?.get(key(form));
        if (own) {
          target = own;
          break;
        }
        if (declares) {
          const listed = declared.get(context)?.get(key(form));
          if (listed?.length) {
            target = listed[0];
            ambiguous = listed.length > 1;
            break;
          }
          if (!undeclared.length) {
            undeclared = terms.filter(
              (o) =>
                o.context !== context && key(o.name) === key(form) && byContext.get(o.context)?.get(key(form)) === o,
            );
          }
          continue;
        }
        const others = terms.filter(
          (o) => o.context !== context && key(o.name) === key(form) && byContext.get(o.context)?.get(key(form)) === o,
        );
        const near = others.filter((o) => areRelated(context, o.context));
        if (near.length === 1 || (near.length === 0 && others.length === 1)) {
          target = near[0] ?? others[0] ?? null;
          break;
        }
        if (others.length > 1) {
          ambiguous = true;
          target = near[0] ?? others[0] ?? null;
          break;
        }
      }
      if (target && target === self) continue;
      if (!target && undeclared.length) {
        const homes = undeclared.map((o) => nameOfHome(o.context));
        report(
          "warning",
          "undeclared-outside-term",
          `${what} (${nameOfHome(context)}) mentions **${text}**, which ${homes.join(" and ")} ${homes.length === 1 ? "defines" : "each define"} and ${nameOfHome(context)} does not declare, so the mention points at nothing. Declare "${undeclared[0].name}" among its Outside Terms, under ${homes.length === 1 ? homes[0] : "the context that is meant"}.`,
          at,
        );
      }
      mentions.push({
        text,
        target: target ? target.id : null,
        ...(ambiguous ? { ambiguous: true as const } : {}),
        ...(!target && undeclared.length ? { undeclared: undeclared.map((o) => o.id) } : {}),
      });
    }
    return mentions;
  }

  // What each context uses of the others: the terms its own terms relate to or mention, and those its Open Questions do.
  const used = new Map<string, Set<string>>();
  for (const term of terms) {
    const ids = used.get(term.context) ?? new Set<string>();
    used.set(term.context, ids);
    for (const relation of term.relations) if (relation.target) ids.add(relation.target);
    for (const mention of term.mentions) if (mention.target) ids.add(mention.target);
    if (term.replacedBy) ids.add(term.replacedBy);
  }
  for (const question of openQuestions) {
    const ids = used.get(question.context) ?? new Set<string>();
    used.set(question.context, ids);
    for (const mention of question.mentions) if (mention.target) ids.add(mention.target);
  }
  for (const entry of outsideTerms) {
    if (!entry.target || used.get(entry.context)?.has(entry.target)) continue;
    report(
      "warning",
      "unused-outside-term",
      `${nameOfHome(entry.context)} declares "${entry.name}" from ${nameOfHome(entry.from)}, and none of its terms or Open Questions relates to it or mentions it. Take the line out.`,
      entry,
    );
  }
  // An external system holds only the words the model takes from it.
  const systems = new Set(externalSystems.map((s) => s.id));
  const taken = new Set(contexts.flatMap((c) => [...(used.get(c.id) ?? [])]));
  for (const term of terms) {
    if (!systems.has(term.context) || taken.has(term.id)) continue;
    report(
      "warning",
      "unused-external-term",
      `"${term.name}" is a term of the external system ${nameOfHome(term.context)}, and no term of a Bounded Context relates to it or mentions it. An external system holds only the words the model takes from it: take the term out, or say what uses it.`,
      term,
    );
  }

  const model: Model = {
    name: raw.name ?? "Domain model",
    summary: (raw.summary ?? "").trim(),
    contexts,
    externalSystems,
    contextRelationships,
    outsideTerms,
    openQuestions,
    terms,
  };
  return { model, diagnostics, areRelated };
}

/** The Bounded Context or the External System that has an id, or undefined. */
export function homeOf(model: Model, id: string): Context | ExternalSystem | undefined {
  return model.contexts.find((c) => c.id === id) ?? model.externalSystems.find((s) => s.id === id);
}

/** The name of the Bounded Context or External System that has an id, or the id where there is none. */
export function homeName(model: Model, id: string): string {
  return homeOf(model, id)?.name ?? id;
}

/** What crosses from one context to another: the Crossing Relationships and Crossing Mentions its terms state. */
export interface Crossings {
  /** The id of the context whose terms state them: the one that needs the other's words. */
  from: string;
  /** The id of the context or external system whose terms they point at. */
  to: string;
  relationships: { from: Term; relation: Relation; target: Term }[];
  /** Each mention by a term that states no relationship to the term it mentions. */
  mentions: { from: Term; target: Term }[];
}

/**
 * Everything that crosses a boundary, gathered by the two contexts it runs between and the way it
 * points. A pair that nothing crosses is not listed.
 */
export function crossings(model: Model): Crossings[] {
  const byId = new Map(model.terms.map((t) => [t.id, t]));
  const found = new Map<string, Crossings>();
  const between = (from: string, to: string): Crossings => {
    const k = `${from}|${to}`;
    let entry = found.get(k);
    if (!entry) {
      entry = { from, to, relationships: [], mentions: [] };
      found.set(k, entry);
    }
    return entry;
  };
  for (const term of model.terms) {
    const related = new Set<string>();
    for (const relation of term.relations) {
      const target = relation.target ? byId.get(relation.target) : undefined;
      if (!target) continue;
      related.add(target.id);
      if (target.context !== term.context)
        between(term.context, target.context).relationships.push({ from: term, relation, target });
    }
    for (const mention of term.mentions) {
      const target = mention.target ? byId.get(mention.target) : undefined;
      if (!target || target.context === term.context || related.has(target.id)) continue;
      between(term.context, target.context).mentions.push({ from: term, target });
    }
  }
  const order = [...model.contexts, ...model.externalSystems].map((c) => c.id);
  const place = (id: string): number => (order.includes(id) ? order.indexOf(id) : order.length);
  return [...found.values()].toSorted((a, b) => place(a.from) - place(b.from) || place(a.to) - place(b.to));
}

/** One term a context takes from another, with whether the context declares it and what it says of it. */
export interface OutsideUse {
  term: Term;
  /** True when the context declares it as an Outside Term. */
  declared: boolean;
  /** How the word is narrowed in the context that uses it, where that is said. */
  note?: string;
}

/** Whether an Open Question mentions a term. */
export const mentionsTerm = (question: OpenQuestion, id: string): boolean =>
  question.mentions.some((m) => m.target === id);

/** The Open Questions of one context: those it holds, and those another context asks of its Domain Owner. */
export const questionsOf = (model: Model, context: string): OpenQuestion[] =>
  model.openQuestions.filter((q) => q.context === context || q.askedOf === context);

/**
 * The terms of other contexts that one context relates to or mentions, in the order the Context
 * Map lists the contexts they come from, and then as they are written there.
 */
export function outsideTermsOf(model: Model, context: string): OutsideUse[] {
  const byId = new Map(model.terms.map((t) => [t.id, t]));
  const ids = new Set<string>();
  for (const term of model.terms) {
    if (term.context !== context) continue;
    for (const id of [...term.relations.map((r) => r.target), ...term.mentions.map((m) => m.target)]) {
      if (id && byId.get(id)?.context !== context) ids.add(id);
    }
  }
  for (const question of model.openQuestions) {
    if (question.context !== context) continue;
    for (const { target } of question.mentions) if (target && byId.get(target)?.context !== context) ids.add(target);
  }
  const notes = new Map(
    model.outsideTerms.filter((o) => o.context === context && o.target).map((o) => [o.target!, o] as const),
  );
  const order = [...model.contexts, ...model.externalSystems].map((c) => c.id);
  const place = (id: string): number => (order.includes(id) ? order.indexOf(id) : order.length);
  return model.terms
    .filter((t) => ids.has(t.id))
    .map((term, i) => ({ term, i }))
    .toSorted((a, b) => place(a.term.context) - place(b.term.context) || a.i - b.i)
    .map(({ term }) => ({
      term,
      declared: notes.has(term.id),
      ...(notes.get(term.id)?.note ? { note: notes.get(term.id)!.note } : {}),
    }));
}

/** Look-ups the views share. */
export interface Index {
  termsById: Map<string, Term>;
  contextsById: Map<string, Context>;
  /** Every Bounded Context and External System, by id: whatever a term may belong to. */
  homesById: Map<string, Context | ExternalSystem>;
  /** For each term id, the relations that point at it and the terms they start from. */
  incoming: Map<string, { from: Term; relation: Relation }[]>;
  /** For each term id, the terms whose definitions mention it. */
  mentionedBy: Map<string, Term[]>;
  /** For each term id, the deprecated terms it replaces. */
  replaces: Map<string, Term[]>;
}

export function index(model: Model): Index {
  const termsById = new Map(model.terms.map((t) => [t.id, t]));
  const contextsById = new Map(model.contexts.map((c) => [c.id, c]));
  const homesById = new Map([...model.contexts, ...model.externalSystems].map((c) => [c.id, c] as const));
  const incoming: Index["incoming"] = new Map(model.terms.map((t) => [t.id, []]));
  const mentionedBy: Index["mentionedBy"] = new Map(model.terms.map((t) => [t.id, []]));
  const replaces: Index["replaces"] = new Map(model.terms.map((t) => [t.id, []]));
  for (const term of model.terms) {
    for (const relation of term.relations) {
      if (relation.target) incoming.get(relation.target)?.push({ from: term, relation });
    }
    for (const mention of term.mentions) {
      if (mention.target) mentionedBy.get(mention.target)?.push(term);
    }
    if (term.replacedBy) replaces.get(term.replacedBy)?.push(term);
  }
  return { termsById, contextsById, homesById, incoming, mentionedBy, replaces };
}

/** Find terms by name ("Cargo"), by id ("booking/cargo") or by "context/Name". */
export function findTerms(model: Model, query: string, contextQuery?: string): Term[] {
  const q = key(query);
  let found = model.terms.filter((t) => t.id === q || key(t.name) === q || key(`${t.context}/${t.name}`) === q);
  if (found.length === 0)
    found = model.terms.filter(
      (t) => t.avoid.some((a) => key(a) === q) || t.renamedFrom.some((r) => key(r.name) === q),
    );
  if (contextQuery) {
    const c = key(contextQuery);
    const context = [...model.contexts, ...model.externalSystems].find((x) => key(x.id) === c || key(x.name) === c);
    found = found.filter((t) => t.context === context?.id);
  }
  return found;
}

const AUXILIARIES = ["is", "are", "was", "were", "be", "been", "can", "may", "must", "will", "should"];
const IRREGULAR: Record<string, string> = { has: "have", had: "have", having: "have" };

/** The word a verb turns on: "is sailed on" -> "sailed", "has as an end" -> "have", "holds" -> "hold". */
function headWord(verb: string): string {
  const words = verb.split(/\s+/).filter(Boolean);
  const head = words.find((w) => !AUXILIARIES.includes(w)) ?? words[0] ?? "";
  return IRREGULAR[head] ?? (head.length > 3 ? head.replace(/(es|s)$/, "") : head);
}

/** One verb, the relations that use it, and the other verbs that turn on the same word. */
export interface VerbUse {
  verb: string;
  uses: number;
  /** How many of its relations start in each context, by context id. */
  contexts: Record<string, number>;
  similar: string[];
  relations: { from: string; target: string | null; targetText: string; cardinality?: string; source?: Source }[];
}

/**
 * Every verb the model's relations use, most used first. It is the list to read when verbs are
 * to be merged.
 */
export function verbs(model: Model): VerbUse[] {
  const found = new Map<string, VerbUse>();
  for (const term of model.terms) {
    for (const relation of term.relations) {
      if (!relation.verb) continue;
      let entry = found.get(relation.verb);
      if (!entry) {
        entry = { verb: relation.verb, uses: 0, contexts: {}, similar: [], relations: [] };
        found.set(relation.verb, entry);
      }
      entry.uses += 1;
      entry.contexts[term.context] = (entry.contexts[term.context] ?? 0) + 1;
      const source = relation.source ?? term.source;
      entry.relations.push({
        from: term.id,
        target: relation.target,
        targetText: relation.targetText,
        ...(relation.cardinality ? { cardinality: relation.cardinality } : {}),
        ...(source ? { source } : {}),
      });
    }
  }
  const list = [...found.values()];
  for (const entry of list) {
    entry.similar = list
      .filter((other) => other !== entry && headWord(other.verb) === headWord(entry.verb))
      .map((other) => other.verb)
      .toSorted();
  }
  return list.toSorted((a, b) => b.uses - a.uses || a.verb.localeCompare(b.verb));
}

/** The Orders a reader can step through: the one a model is written in, and the one worked out from it. */
export const ORDERS: readonly string[] = ["narrative", "dependency"];

/** What an Order arranges: the terms of one context, or of one of its groups. */
export interface OrderScope {
  /** The id of the context. */
  context: string;
  /** The name of one group, or null for the terms under no group. Left out, the whole context. */
  group?: string | null;
}

const inScope = (terms: Term[], scope: OrderScope): Term[] =>
  scope.group === undefined ? terms : terms.filter((t) => t.group === scope.group);

/**
 * The Narrative Order: the groups of a context as they are written, and the terms of each as they
 * are written, with the terms under no group last. It is the authors' judgement and is only read here.
 */
export function narrativeOrder(model: Model, scope: OrderScope): Term[] {
  const terms = model.terms.filter((t) => t.context === scope.context);
  const groups = homeOf(model, scope.context)?.groups ?? [];
  const place = (t: Term): number => (t.group !== null && groups.includes(t.group) ? groups.indexOf(t.group) : 1e9);
  // The sort is stable, so the terms of one group stay as they were written.
  return inScope(
    terms.toSorted((a, b) => place(a) - place(b)),
    scope,
  );
}

/**
 * The terms of its own context that a term depends on, by id: those its definition mentions, and
 * the term it is a kind or a state of. A relation with a verb is a statement about the term and
 * is not needed to understand it, so it gives no dependency.
 */
export function dependencies(term: Term): string[] {
  const ids = [
    ...term.mentions.map((m) => m.target),
    ...term.relations.filter((r) => r.type === "is-a" || r.type === "state-of").map((r) => r.target),
  ].filter((id): id is string => id !== null && id !== term.id && id.startsWith(`${term.context}/`));
  return [...new Set(ids)];
}

/**
 * The Dependency Order: each term after the terms it depends on, from the most primitive to the
 * most advanced. The terms are taken in Narrative Order and each is placed once everything it
 * depends on has been, so terms that do not depend on each other keep the order they were written
 * in. Where terms depend on one another in a circle, the one written first is placed after the others.
 * The Order of a group is the Order of its context with the other groups' terms left out.
 */
export function dependencyOrder(model: Model, scope: OrderScope): Term[] {
  const written = narrativeOrder(model, { context: scope.context });
  const position = new Map(written.map((t, i) => [t.id, i]));
  const byId = new Map(written.map((t) => [t.id, t]));
  const state = new Map<string, "open" | "placed">();
  const placed: Term[] = [];
  const place = (term: Term): void => {
    if (state.has(term.id)) return;
    state.set(term.id, "open");
    const needed = dependencies(term)
      .filter((id) => byId.has(id))
      .toSorted((a, b) => position.get(a)! - position.get(b)!);
    for (const id of needed) place(byId.get(id)!);
    state.set(term.id, "placed");
    placed.push(term);
  };
  for (const term of written) place(term);
  return inScope(placed, scope);
}

/** The terms of a scope in one of ORDERS. An order that is not one of them is read as the Narrative Order. */
export function termsInOrder(model: Model, order: string, scope: OrderScope): Term[] {
  return order === "dependency" ? dependencyOrder(model, scope) : narrativeOrder(model, scope);
}

/** Where a term stands in an Order: the term before it, the term after it, and its place counted from 1. */
export interface Step {
  previous: Term | null;
  next: Term | null;
  position: number;
  of: number;
}

/** The step either way from one term in an Order, or null when the term is not in it. */
export function step(ordered: Term[], id: string): Step | null {
  const i = ordered.findIndex((t) => t.id === id);
  if (i < 0) return null;
  return { previous: ordered[i - 1] ?? null, next: ordered[i + 1] ?? null, position: i + 1, of: ordered.length };
}
