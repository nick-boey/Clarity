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
export const PATTERNS: readonly string[] = [
  "customer-supplier",
  "conformist",
  "anticorruption-layer",
  "open-host-service",
  "published-language",
  "shared-kernel",
  "partnership",
  "separate-ways",
  "unknown",
];
export const SYMMETRIC_PATTERNS: readonly string[] = ["shared-kernel", "partnership", "separate-ways", "unknown"];
/** The patterns that say what the upstream end offers. A relationship may have either, or both. */
export const UPSTREAM_PATTERNS: readonly string[] = ["open-host-service", "published-language"];
/** The patterns that say how the downstream end receives it. A relationship has at most one. */
export const DOWNSTREAM_PATTERNS: readonly string[] = ["conformist", "anticorruption-layer"];
/**
 * The patterns that tie two contexts so closely that neither can change alone. Each is reported
 * until the model says it is allowed.
 */
export const GUARDED_PATTERNS: readonly string[] = ["shared-kernel", "partnership"];
/** The pattern that says two contexts are connected and nobody has yet decided how. */
export const UNKNOWN_PATTERN = "unknown";
/** The pattern that records a decision not to connect two contexts. It relates nothing. */
export const SEPARATE_WAYS = "separate-ways";

// What people write when they mean one of the patterns, once case and punctuation are set aside.
const PATTERN_SPELLINGS: Record<string, string> = {
  acl: "anticorruption-layer",
  "anti-corruption-layer": "anticorruption-layer",
  "anti-corruption": "anticorruption-layer",
  anticorruption: "anticorruption-layer",
  ohs: "open-host-service",
  "open-host": "open-host-service",
  pl: "published-language",
  "customer-and-supplier": "customer-supplier",
  "supplier-customer": "customer-supplier",
  "separate-way": "separate-ways",
};
// Words that name no pattern, and the pattern nearest to what each usually means.
const PATTERN_NEAR: Record<string, string> = {
  translation: "anticorruption-layer",
  translator: "anticorruption-layer",
  translating: "anticorruption-layer",
  adapter: "anticorruption-layer",
  mapping: "anticorruption-layer",
  api: "open-host-service",
  "public-api": "open-host-service",
  "shared-model": "shared-kernel",
  "shared-code": "shared-kernel",
  independent: "separate-ways",
  none: "separate-ways",
};

function editDistance(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let previous = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const current = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, previous + (a[i - 1] === b[j - 1] ? 0 : 1));
      previous = current;
    }
  }
  return row[b.length];
}

/** The pattern a word that is not one of PATTERNS probably stands for. */
export interface PatternMeant {
  /** One of PATTERNS. */
  pattern: string;
  /** "spelling": the same pattern written another way. "meaning": another word, and the nearest pattern to it. */
  how: "spelling" | "meaning";
}

/**
 * The pattern probably meant by a word that is not one of PATTERNS: "Customer–Supplier", "shared
 * kernel" and "ACL" are spellings of a pattern; "translation" is no pattern, and the nearest is an
 * anticorruption layer. Null when nothing is near.
 */
export function patternMeant(written: string): PatternMeant | null {
  const plain = slug(written);
  if (!plain) return null;
  const spelt = PATTERNS.includes(plain)
    ? plain
    : Object.hasOwn(PATTERN_SPELLINGS, plain)
      ? PATTERN_SPELLINGS[plain]
      : null;
  if (spelt) return { pattern: spelt, how: "spelling" };
  if (Object.hasOwn(PATTERN_NEAR, plain)) return { pattern: PATTERN_NEAR[plain], how: "meaning" };
  // A slip of the hand: a letter or two out, with or without the hyphen.
  let best: { pattern: string; d: number } | null = null;
  for (const pattern of PATTERNS) {
    const d = editDistance(plain.replaceAll("-", ""), pattern.replaceAll("-", ""));
    if (d <= 2 && (!best || d < best.d)) best = { pattern, d };
  }
  return best ? { pattern: best.pattern, how: "spelling" } : null;
}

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
  source?: Source;
}

export interface ContextRelationship {
  /** The id of a context or an external system. */
  upstream: string;
  downstream: string;
  /**
   * Each one of PATTERNS, in the order written and without repeats. One pattern may speak for the
   * upstream end and another for the downstream end. Empty when none was written.
   */
  patterns: string[];
  description: string;
  source?: Source;
}

/** Whether a relationship has an upstream end: it has a pattern, and none of them is symmetric. */
export const isOneWay = (r: ContextRelationship): boolean =>
  r.patterns.length > 0 && !r.patterns.some((p) => SYMMETRIC_PATTERNS.includes(p));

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

export interface Model {
  name: string;
  summary: string;
  contexts: Context[];
  externalSystems: ExternalSystem[];
  contextRelationships: ContextRelationship[];
  /** The GUARDED_PATTERNS the model says it allows, as written. */
  allowedPatterns: string[];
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
  source?: Source;
}

export interface RawContextRelationship {
  upstream?: string;
  downstream?: string;
  /** The patterns, where there may be several. */
  patterns?: string[];
  /** The one pattern, where a Translator has only one to give. Read when `patterns` is not given. */
  pattern?: string | null;
  description?: string;
  source?: Source;
}

export interface RawModel {
  name?: string;
  summary?: string;
  contexts?: RawContext[];
  externalSystems?: RawExternalSystem[];
  contextRelationships?: RawContextRelationship[];
  allowedPatterns?: string[];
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
}

export interface Normalised {
  model: Model;
  diagnostics: Finding[];
  /** Whether the Context Map joins two contexts directly, in either direction. */
  areRelated: (a: string, b: string) => boolean;
  /** Whether the Context Map says two contexts go separate ways. */
  areApart: (a: string, b: string) => boolean;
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
  const externalSystems: ExternalSystem[] = (raw.externalSystems ?? []).map((s) => ({
    id: s.id ?? slug(s.name ?? ""),
    name: s.name ?? s.id ?? "",
    summary: (s.summary ?? "").trim(),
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
      patterns: [...new Set(r.patterns ?? (r.pattern ? [r.pattern] : []))],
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
  // Two that go separate ways are recorded as deliberately unconnected, which relates nothing.
  const related = new Set<string>();
  const apart = new Set<string>();
  for (const r of contextRelationships) {
    const pairs = r.patterns.includes(SEPARATE_WAYS) ? apart : related;
    pairs.add(`${r.upstream}|${r.downstream}`);
    pairs.add(`${r.downstream}|${r.upstream}`);
  }
  const areRelated = (a: string, b: string): boolean => a === b || related.has(`${a}|${b}`);
  const areApart = (a: string, b: string): boolean => apart.has(`${a}|${b}`);

  const terms: Term[] = [];
  const byContext = new Map<string, Map<string, Term>>(contexts.map((c) => [c.id, new Map()]));
  for (const t of raw.terms ?? []) {
    const contextId = contextIds.get(key(t.context ?? ""));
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
          : { name: r.name, context: contextIds.get(key(r.context ?? "")) ?? contextId ?? null },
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
    const context = contexts.find((c) => c.id === contextId)!;
    if (term.group && !context.groups.includes(term.group)) context.groups.push(term.group);
  }

  /** Resolve a loosely written target from a term's point of view. */
  const resolve = (text: string, from: Term): { term?: Term; ambiguous?: Term[] } => {
    const whole = key(text);
    const slash = text.indexOf("/");
    if (slash > 0) {
      const contextId = contextIds.get(key(text.slice(0, slash)));
      const found = contextId && byContext.get(contextId)?.get(key(text.slice(slash + 1)));
      if (found) return { term: found };
    }
    const own = byContext.get(from.context)?.get(whole);
    if (own) return { term: own };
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

    // The terms a definition mentions in bold: own context first, then related contexts, then any.
    const seen = new Set<string>();
    for (const match of term.definition.matchAll(/\*\*([^*]+)\*\*/g)) {
      const text = match[1].trim();
      if (seen.has(key(text))) continue;
      seen.add(key(text));
      let target: Term | null = null;
      let ambiguous = false;
      for (const form of singulars(text)) {
        const own = byContext.get(term.context)?.get(key(form));
        if (own) {
          target = own;
          break;
        }
        const others = terms.filter(
          (o) =>
            o.context !== term.context && key(o.name) === key(form) && byContext.get(o.context)?.get(key(form)) === o,
        );
        const near = others.filter((o) => areRelated(term.context, o.context));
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
      if (target === term) continue;
      term.mentions.push({
        text,
        target: target ? target.id : null,
        ...(ambiguous ? { ambiguous: true as const } : {}),
      });
    }
  }

  const model: Model = {
    name: raw.name ?? "Domain model",
    summary: (raw.summary ?? "").trim(),
    contexts,
    externalSystems,
    contextRelationships,
    allowedPatterns: [...new Set((raw.allowedPatterns ?? []).map(key).filter(Boolean))],
    terms,
  };
  return { model, diagnostics, areRelated, areApart };
}

/** Look-ups the views share. */
export interface Index {
  termsById: Map<string, Term>;
  contextsById: Map<string, Context>;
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
  return { termsById, contextsById, incoming, mentionedBy, replaces };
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
    const context = model.contexts.find((x) => key(x.id) === c || key(x.name) === c);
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
  const groups = model.contexts.find((c) => c.id === scope.context)?.groups ?? [];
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
