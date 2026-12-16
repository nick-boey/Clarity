// The Clarity Domain Model: the one shape every on-disk format is read into (see docs/model.md).
// `check` takes what an adapter hands over, normalises it and applies the generic lint rules.

import { lint } from "./lint.mjs";

export const KINDS = ["entity", "value", "event", "action", "state", "role", "policy", "concept"];
export const STATUSES = ["accepted", "proposed", "deprecated"];
// A relation says one of three things: a term is a kind of another, is a state of another, or is
// related to another in the way a verb says. The verb is the model's own and any verb may be used.
export const RELATION_TYPES = ["is-a", "state-of", "verb"];
// The prototypes were built on five types. These three are still read: each is a relation told
// by a verb, and the type's own words are the verb when none is written.
export const LEGACY_RELATION_TYPES = { has: "has", references: "refers to", produces: "produces" };
export const CARDINALITIES = ["1", "0..1", "0..*", "1..*"];
export const ROLES = ["core", "supporting", "generic"];
export const PATTERNS = [
  "customer-supplier",
  "conformist",
  "anticorruption-layer",
  "open-host-service",
  "published-language",
  "shared-kernel",
  "partnership",
];
export const SYMMETRIC_PATTERNS = ["shared-kernel", "partnership"];

/** "Route Specification" -> "route-specification"; "UN/LOCODE" -> "un-locode". */
export function slug(text) {
  return String(text)
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

const key = (text) => String(text).trim().toLowerCase();

/** The forms a word in running prose may stand for: "Legs" -> "Leg", "Itineraries" -> "Itinerary". */
function singulars(text) {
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
export function normalise(raw) {
  const diagnostics = [];
  const report = (severity, code, message, term) =>
    diagnostics.push({
      severity,
      code,
      message,
      ...(term?.source?.file ? { file: term.source.file } : {}),
      ...(term?.source?.line ? { line: term.source.line } : {}),
      ...(term?.id ? { term: term.id } : {}),
    });

  const contexts = (raw.contexts ?? []).map((c) => ({
    id: c.id ?? slug(c.name),
    name: c.name ?? c.id,
    summary: (c.summary ?? "").trim(),
    role: c.role ?? null,
    groups: [...(c.groups ?? [])],
    ...(c.source ? { source: c.source } : {}),
  }));
  const externalSystems = (raw.externalSystems ?? []).map((s) => ({
    id: s.id ?? slug(s.name),
    name: s.name ?? s.id,
    summary: (s.summary ?? "").trim(),
    ...(s.source ? { source: s.source } : {}),
  }));

  // A context may be named by id or by name, in any case.
  const contextIds = new Map();
  for (const c of contexts) {
    contextIds.set(key(c.id), c.id);
    contextIds.set(key(c.name), c.id);
  }
  const endIds = new Map(contextIds);
  for (const s of externalSystems) {
    endIds.set(key(s.id), s.id);
    endIds.set(key(s.name), s.id);
  }

  const contextRelationships = (raw.contextRelationships ?? []).map((r) => {
    const rel = {
      upstream: endIds.get(key(r.upstream ?? "")) ?? r.upstream,
      downstream: endIds.get(key(r.downstream ?? "")) ?? r.downstream,
      pattern: r.pattern ?? null,
      description: (r.description ?? "").trim(),
      ...(r.source ? { source: r.source } : {}),
    };
    for (const end of ["upstream", "downstream"]) {
      if (!endIds.has(key(rel[end] ?? ""))) {
        report("error", "unknown-context", `Context relationship names "${rel[end]}", which is neither a context nor an external system.`, { source: r.source });
      }
    }
    return rel;
  });

  // Two contexts are related when the Context Map joins them directly, in either direction.
  const related = new Set();
  for (const r of contextRelationships) {
    related.add(`${r.upstream}|${r.downstream}`);
    related.add(`${r.downstream}|${r.upstream}`);
  }
  const areRelated = (a, b) => a === b || related.has(`${a}|${b}`);

  const terms = [];
  const byContext = new Map(contexts.map((c) => [c.id, new Map()]));
  for (const t of raw.terms ?? []) {
    const contextId = contextIds.get(key(t.context ?? ""));
    const term = {
      id: `${contextId ?? slug(t.context ?? "unknown")}/${slug(t.name ?? "")}`,
      context: contextId ?? t.context ?? null,
      name: String(t.name ?? "").trim(),
      group: t.group ?? null,
      kind: t.kind ?? "concept",
      status: t.status ?? "accepted",
      definition: String(t.definition ?? "").replace(/\s+/g, " ").trim(),
      avoid: [...(t.avoid ?? [])],
      replacedBy: t.replacedBy ?? null,
      relations: (t.relations ?? []).map((r) => ({
        type: r.type,
        target: r.target,
        ...(r.label ? { label: String(r.label).trim() } : {}),
        ...(r.type === "verb" || r.type in LEGACY_RELATION_TYPES ? { verb: key(r.label || LEGACY_RELATION_TYPES[r.type] || "") } : {}),
        ...(r.cardinality != null ? { cardinality: String(r.cardinality) } : {}),
        ...(r.source ? { source: r.source } : {}),
      })),
      mentions: [],
      ...(t.source ? { source: t.source } : {}),
    };
    terms.push(term);
    if (!contextId) {
      report("error", "unknown-context", `Term "${term.name}" is in context "${t.context}", which does not exist.`, term);
      continue;
    }
    const names = byContext.get(contextId);
    if (names.has(key(term.name))) {
      report("error", "duplicate-term", `"${term.name}" is defined twice in ${contextId}.`, term);
    } else {
      names.set(key(term.name), term);
    }
    const context = contexts.find((c) => c.id === contextId);
    if (term.group && !context.groups.includes(term.group)) context.groups.push(term.group);
  }

  /** Resolve a loosely written target from a term's point of view. */
  const resolve = (text, from) => {
    const whole = key(text);
    const slash = String(text).indexOf("/");
    if (slash > 0) {
      const contextId = contextIds.get(key(String(text).slice(0, slash)));
      const found = contextId && byContext.get(contextId)?.get(key(String(text).slice(slash + 1)));
      if (found) return { term: found };
    }
    const own = byContext.get(from.context)?.get(whole);
    if (own) return { term: own };
    const elsewhere = [];
    for (const names of byContext.values()) if (names.has(whole)) elsewhere.push(names.get(whole));
    if (elsewhere.length === 1) return { term: elsewhere[0] };
    if (elsewhere.length > 1) return { ambiguous: elsewhere };
    return {};
  };

  for (const term of terms) {
    for (const relation of term.relations) {
      const at = relation.source ? { ...term, source: relation.source } : term;
      const { term: target, ambiguous } = resolve(relation.target, term);
      relation.targetText = String(relation.target);
      if (target) {
        relation.target = target.id;
      } else {
        relation.target = null;
        if (ambiguous) {
          report("error", "ambiguous-target", `"${term.name}" ${relation.type === "verb" ? relation.verb : relation.type} "${relation.targetText}", which ${ambiguous.map((a) => a.context).join(" and ")} both define. Write it as "<context>/${relation.targetText}".`, at);
        } else {
          report("error", "dangling-relation", `"${term.name}" ${relation.type === "verb" ? relation.verb : relation.type} "${relation.targetText}", which is not a term.`, at);
        }
      }
    }
    if (term.replacedBy) {
      const text = String(term.replacedBy);
      const { term: target } = resolve(text, term);
      term.replacedBy = target ? target.id : null;
      if (!target) report("error", "dangling-relation", `"${term.name}" is replaced by "${text}", which is not a term.`, term);
    }

    // The terms a definition mentions in bold: own context first, then related contexts, then any.
    const seen = new Set();
    for (const match of term.definition.matchAll(/\*\*([^*]+)\*\*/g)) {
      const text = match[1].trim();
      if (seen.has(key(text))) continue;
      seen.add(key(text));
      let target = null;
      let ambiguous = false;
      for (const form of singulars(text)) {
        const own = byContext.get(term.context)?.get(key(form));
        if (own) {
          target = own;
          break;
        }
        const others = terms.filter((o) => o.context !== term.context && key(o.name) === key(form) && byContext.get(o.context)?.get(key(form)) === o);
        const near = others.filter((o) => areRelated(term.context, o.context));
        if (near.length === 1 || (near.length === 0 && others.length === 1)) {
          target = near[0] ?? others[0];
          break;
        }
        if (others.length > 1) {
          ambiguous = true;
          target = near[0] ?? others[0];
          break;
        }
      }
      if (target === term) continue;
      term.mentions.push({ text, target: target ? target.id : null, ...(ambiguous ? { ambiguous: true } : {}) });
    }
  }

  const model = {
    name: raw.name ?? "Domain model",
    summary: (raw.summary ?? "").trim(),
    contexts,
    externalSystems,
    contextRelationships,
    terms,
  };
  return { model, diagnostics, areRelated };
}

const SEVERITY_ORDER = { error: 0, warning: 1, info: 2 };

/** Normalise what an adapter loaded and apply the generic rules. The one entry point for views. */
export function check({ model: raw, diagnostics: fromAdapter = [] }) {
  const { model, diagnostics, areRelated } = normalise(raw);
  const all = [...fromAdapter, ...diagnostics, ...lint(model, areRelated)];
  all.sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] || (a.file ?? "").localeCompare(b.file ?? "") || (a.line ?? 0) - (b.line ?? 0));
  return { model, diagnostics: all };
}

/** Look-ups the views share. */
export function index(model) {
  const termsById = new Map(model.terms.map((t) => [t.id, t]));
  const contextsById = new Map(model.contexts.map((c) => [c.id, c]));
  const incoming = new Map(model.terms.map((t) => [t.id, []]));
  const mentionedBy = new Map(model.terms.map((t) => [t.id, []]));
  const replaces = new Map(model.terms.map((t) => [t.id, []]));
  for (const term of model.terms) {
    for (const relation of term.relations) {
      if (relation.target && incoming.has(relation.target)) incoming.get(relation.target).push({ from: term, relation });
    }
    for (const mention of term.mentions) {
      if (mention.target && mentionedBy.has(mention.target)) mentionedBy.get(mention.target).push(term);
    }
    if (term.replacedBy && replaces.has(term.replacedBy)) replaces.get(term.replacedBy).push(term);
  }
  return { termsById, contextsById, incoming, mentionedBy, replaces };
}

/** Find terms by name ("Cargo"), by id ("booking/cargo") or by "context/Name". */
export function findTerms(model, query, contextQuery) {
  const q = key(query);
  let found = model.terms.filter((t) => t.id === q || key(t.name) === q || key(`${t.context}/${t.name}`) === q);
  if (found.length === 0) found = model.terms.filter((t) => t.avoid.some((a) => key(a) === q));
  if (contextQuery) {
    const c = key(contextQuery);
    const context = model.contexts.find((x) => key(x.id) === c || key(x.name) === c);
    found = found.filter((t) => t.context === context?.id);
  }
  return found;
}

const AUXILIARIES = ["is", "are", "was", "were", "be", "been", "can", "may", "must", "will", "should"];
const IRREGULAR = { has: "have", had: "have", having: "have" };

/** The word a verb turns on: "is sailed on" -> "sailed", "has as an end" -> "have", "holds" -> "hold". */
function headWord(verb) {
  const words = verb.split(/\s+/).filter(Boolean);
  const head = words.find((w) => !AUXILIARIES.includes(w)) ?? words[0] ?? "";
  return IRREGULAR[head] ?? (head.length > 3 ? head.replace(/(es|s)$/, "") : head);
}

/**
 * Every verb the model's relations use, most used first, each with the relations that use it and
 * the other verbs that turn on the same word. It is the list to read when verbs are to be merged.
 * @returns {{ verb: string, uses: number, contexts: Record<string, number>, similar: string[],
 *             relations: { from: string, target: string|null, targetText: string, cardinality?: string, source?: object }[] }[]}
 */
export function verbs(model) {
  const found = new Map();
  for (const term of model.terms) {
    for (const relation of term.relations) {
      if (!relation.verb) continue;
      if (!found.has(relation.verb)) found.set(relation.verb, { verb: relation.verb, uses: 0, contexts: {}, similar: [], relations: [] });
      const entry = found.get(relation.verb);
      entry.uses += 1;
      entry.contexts[term.context] = (entry.contexts[term.context] ?? 0) + 1;
      entry.relations.push({
        from: term.id,
        target: relation.target,
        targetText: relation.targetText,
        ...(relation.cardinality ? { cardinality: relation.cardinality } : {}),
        ...(relation.source ?? term.source ? { source: relation.source ?? term.source } : {}),
      });
    }
  }
  const list = [...found.values()];
  for (const entry of list) {
    entry.similar = list.filter((other) => other !== entry && headWord(other.verb) === headWord(entry.verb)).map((other) => other.verb).sort();
  }
  return list.sort((a, b) => b.uses - a.uses || a.verb.localeCompare(b.verb));
}
