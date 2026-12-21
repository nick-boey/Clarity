// The standard GLOSSARY.md format, as the glossary-writing skills in common use produce it:
//
//   # Context name
//   A paragraph saying what the context holds.
//
//   ## Language
//
//   ### Group heading
//
//   **Term**: Definition, which may run over several lines.
//   It mentions other **Term**s in bold.
//   _Avoid_: synonym, another synonym
//
// This parser reads that and nothing more opinionated. Any `_Key_: value` line under a term is
// kept as an annotation, so a prototype can give further keys a meaning (relations, say) without
// a second parser. Four keys are understood here: Avoid, Status, Kind and Replaced by.

import type { Finding } from "@clarity/model";

const TERM = /^\*\*(.+?)\*\*\s*:\s*(.*)$/;
const ANNOTATION = /^_([^_]+)_\s*:\s*(.*)$/;
const INLINE_AVOID = /\s+_Avoid_\s*:\s*(.*)$/;

/** Where a line of a file was read from. Unlike a Source of the model, it always has its line. */
export interface LineSource {
  file: string;
  line: number;
}

/** A `_Key_: value` line under a term, with a key this parser gives no meaning. */
export interface Annotation {
  key: string;
  value: string;
  line: number;
}

/** A term as the shared parser reads it. */
export interface ParsedTerm {
  name: string;
  group: string | null;
  definition: string;
  avoid: string[];
  status?: string;
  kind?: string;
  replacedBy?: string;
  renamedFrom?: string[];
  annotations: Annotation[];
  source: LineSource;
}

/** One line of a section, as it was written. */
export interface SectionLine {
  text: string;
  line: number;
}

/** A `##` section other than "Language", kept as its lines. */
export interface Section {
  title: string;
  line: number;
  lines: SectionLine[];
}

export interface ParsedGlossary {
  title: string | null;
  summary: string;
  groups: string[];
  /** The text written under a group's heading, before its first term, and the line it starts on. */
  groupDescriptions: Record<string, { text: string; line: number }>;
  terms: ParsedTerm[];
  sections: Section[];
  diagnostics: Finding[];
}

const list = (value: string): string[] =>
  value
    .split(",")
    .map((v) => v.trim().replace(/^\*\*|\*\*$/g, ""))
    .filter(Boolean);

/** The key that states the format version, in the front matter of the map. */
export const FORMAT_VERSION_KEY = "glossary-format";

/** The block of "key: value" lines between two lines of "---" at the very top of a file. */
export interface FrontMatter {
  /** Each plain "key: value" line, by its key in lower case. Anything nested is another tool's and is not read. */
  entries: Map<string, { value: string; line: number }>;
  /** The file with the lines of the front matter emptied, so that every other line keeps its number. */
  body: string;
  diagnostics: Finding[];
}

/** Takes the file's contents and its path. A file that does not open with "---" has no front matter. */
export function readFrontMatter(text: string, file: string): FrontMatter {
  const entries: FrontMatter["entries"] = new Map();
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/);
  if (lines[0]?.trim() !== "---") return { entries, body: text, diagnostics: [] };
  const close = lines.findIndex((l, i) => i > 0 && /^(---|\.\.\.)\s*$/.test(l));
  if (close < 0) {
    return {
      entries,
      body: text,
      diagnostics: [
        {
          severity: "error",
          code: "syntax",
          message:
            'The file opens its front matter with "---" and never closes it. Close it with a second line of "---".',
          file,
          line: 1,
        },
      ],
    };
  }
  for (let i = 1; i < close; i++) {
    const entry = /^([A-Za-z0-9_-]+)\s*:\s*(.*?)\s*$/.exec(lines[i]);
    if (entry) entries.set(entry[1].toLowerCase(), { value: entry[2].replace(/^(["'])(.*)\1$/, "$2"), line: i + 1 });
  }
  return { entries, body: lines.map((l, i) => (i <= close ? "" : l)).join("\n"), diagnostics: [] };
}

/** Takes the file's contents and its path, for diagnostics and sources. */
export function parseGlossary(text: string, file: string): ParsedGlossary {
  const diagnostics: Finding[] = [];
  const result: ParsedGlossary = {
    title: null,
    summary: "",
    groups: [],
    groupDescriptions: {},
    terms: [],
    sections: [],
    diagnostics,
  };
  const summary: string[] = [];
  let section: Section | null = null; // the current `##` section; "Language" is the one that holds terms
  let group: string | null = null;
  let term: ParsedTerm | null = null;
  let inFence = false;

  const lines = text.split(/\r?\n/);
  lines.forEach((raw, i) => {
    const line = i + 1;
    const trimmed = raw.trim();
    if (trimmed.startsWith("```")) inFence = !inFence;
    if (inFence) {
      if (section && section.title !== "Language") section.lines.push({ text: raw, line });
      return;
    }

    const heading = /^(#{1,6})\s+(.*)$/.exec(trimmed);
    if (heading) {
      term = null;
      const level = heading[1].length;
      const title = heading[2].trim();
      if (level === 1) {
        result.title = title;
      } else if (level === 2) {
        section = { title, line, lines: [] };
        group = null;
        if (title !== "Language") result.sections.push(section);
      } else if (section?.title === "Language") {
        group = title;
        if (!result.groups.includes(title)) result.groups.push(title);
      } else if (section) {
        section.lines.push({ text: raw, line });
      }
      return;
    }

    if (!section) {
      if (trimmed) summary.push(trimmed);
      return;
    }
    if (section.title !== "Language") {
      section.lines.push({ text: raw, line });
      return;
    }

    const startsTerm = TERM.exec(trimmed);
    if (startsTerm) {
      let definition = startsTerm[2];
      term = { name: startsTerm[1].trim(), group, definition: "", avoid: [], annotations: [], source: { file, line } };
      const inline = INLINE_AVOID.exec(definition);
      if (inline) {
        term.avoid.push(...list(inline[1]));
        definition = definition.replace(INLINE_AVOID, "");
      }
      term.definition = definition.trim();
      result.terms.push(term);
      return;
    }
    if (!trimmed) return; // a blank line does not end a term: annotations may follow one

    const annotation = ANNOTATION.exec(trimmed);
    if (annotation) {
      if (!term) {
        diagnostics.push({
          severity: "error",
          code: "syntax",
          message: `"_${annotation[1]}_" belongs under a term, and there is none above it.`,
          file,
          line,
        });
        return;
      }
      const key = annotation[1].trim();
      const value = annotation[2].trim();
      switch (key.toLowerCase()) {
        case "avoid":
          term.avoid.push(...list(value));
          break;
        case "status":
          term.status = value.toLowerCase();
          break;
        case "kind":
          term.kind = value.toLowerCase();
          break;
        case "replaced by":
          term.replacedBy = value.replace(/^\*\*|\*\*$/g, "");
          break;
        case "renamed from":
          term.renamedFrom = [...(term.renamedFrom ?? []), ...list(value)];
          break;
        default:
          term.annotations.push({ key, value, line });
      }
      return;
    }

    if (term && term.annotations.length === 0) {
      term.definition = `${term.definition} ${trimmed}`.trim();
    } else if (term) {
      diagnostics.push({
        severity: "warning",
        code: "syntax",
        message: `Text after the annotations of "${term.name}" is not part of its definition; move it above them.`,
        file,
        line,
      });
    } else if (group !== null) {
      // Text under a group's heading, before its first term, describes the group.
      const held = result.groupDescriptions[group];
      result.groupDescriptions[group] = held ? { ...held, text: `${held.text} ${trimmed}` } : { text: trimmed, line };
    } else {
      diagnostics.push({
        severity: "warning",
        code: "syntax",
        message: "Text under ## Language that belongs to no term.",
        file,
        line,
      });
    }
  });

  result.summary = summary.join(" ");
  return result;
}

// The map of contexts, as a GLOSSARY-MAP.md:
//
//   # Domain name
//   A paragraph on the domain.
//
//   ## Contexts
//   - [Booking](booking/GLOSSARY.md) `booking` (core) — what the context holds.
//
//   ## To review
//   - [Billing](billing/GLOSSARY.md) `billing` — a context brought in by Migrate, still under Review.
//
//   ## External systems
//   - **Port Terminal System** `port-terminal-system` — what it is.
//   - [Customs](external/customs/GLOSSARY.md) `customs` — one that has terms, and the glossary that holds them.
//
//   ## Relationships
//   - **Routing -> Booking**: Cargo and its Route Specification.
//   - **Locations <-> Booking**: Location.
//
// A relationship is written from the end that needs to the end that is needed, so it points the way
// a term's relationships do. Several needed ends may be listed with commas. "<->" says each end
// needs the other.
//
// Format version 1 wrote the needed end first, with one or more patterns in brackets after the two
// ends: "- **Booking → Routing** (customer-supplier): …". It is still read, so that the History of
// a model reaches back past the change. The patterns are no longer part of the model: one that tied
// both ends is read as "<->", and "separate-ways", which related nothing, is read as no relationship.

const CONTEXT_ITEM = /^[-*]\s+\[(.+?)\]\((.+?)\)\s+`([^`]+)`(?:\s+\(([^)]+)\))?\s*(?:[—–-]+\s*(.*))?$/;
const SYSTEM_ITEM = /^[-*]\s+\*\*(.+?)\*\*\s+`([^`]+)`\s*(?:[—–-]+\s*(.*))?$/;
const FORMAT_VERSION_LINE = /^(?:[-*+]\s+)?_Format version_\s*:\s*(.*)$/i;
/** The words that stand, as one end of a relationship, for every Bounded Context but the other end. */
export const EVERY_OTHER_CONTEXT = "every other context";
// What people write when they mean those words.
const EVERY_OTHER_SLIP = /^(\*|everything|everyone|(all|every|each|any)( (the|of the))?( other)? contexts?)$/i;
const SYSTEM_WITH_TERMS = /^[-*]\s+\[(.+?)\]\((.+?)\)\s+`([^`]+)`\s*(?:[—–-]+\s*(.*))?$/;
const RELATIONSHIP_ITEM = /^[-*]\s+\*\*(.+?)\s*(→|->|↔|<->)\s*(.+?)\*\*\s*(?:\(([^)]*)\))?\s*:?\s*(.*)$/;
/** The patterns of format version 1 that had no upstream end, and so tied both ends. */
const V1_BOTH_ENDS: readonly string[] = ["shared-kernel", "partnership", "unknown"];
/** The pattern of format version 1 that recorded a decision not to connect two contexts. */
const V1_SEPARATE_WAYS = "separate-ways";
/** Every pattern versions 1 and 2 had a meaning for. */
const V1_PATTERNS: readonly string[] = [
  "customer-supplier",
  "conformist",
  "anticorruption-layer",
  "open-host-service",
  "published-language",
  ...V1_BOTH_ENDS,
  V1_SEPARATE_WAYS,
];
const plain = (text: string): string =>
  text
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

/**
 * A relationship line of format version 1, written as the newest version writes it: from the end
 * that needs to the end that is needed, with no pattern. Several lines where it listed several ends
 * that need the one, none where it said the two go separate ways, and null when the line is not a
 * relationship of version 1.
 */
export function upgradeRelationshipLine(text: string): string[] | null {
  const m = RELATIONSHIP_ITEM.exec(text.trim());
  if (!m || m[4] === undefined) return null;
  const lead = /^\s*[-*]\s+/.exec(text)?.[0] ?? "- ";
  const patterns = m[4].split(",").map(plain).filter(Boolean);
  if (patterns.includes(V1_SEPARATE_WAYS)) return [];
  const note = m[5].trim();
  const both = patterns.some((p) => V1_BOTH_ENDS.includes(p));
  const downstream = m[3]
    .split(",")
    .map((d) => d.trim())
    .filter(Boolean);
  return downstream.map((down) =>
    both
      ? `${lead}**${m[1].trim()} <-> ${down}**${note ? `: ${note}` : ""}`
      : `${lead}**${down} -> ${m[1].trim()}**${note ? `: ${note}` : ""}`,
  );
}

/** Count leading columns, with Markdown tab stops every four columns. */
export function contextIndent(line: string): number {
  let columns = 0;
  for (const ch of line) {
    if (ch === " ") columns++;
    else if (ch === "\t") columns += 4 - (columns % 4);
    else break;
  }
  return columns;
}

/** A context as the map lists it, with the path of its glossary. */
export interface MapContext {
  name: string;
  path: string;
  id: string;
  /** The enclosing list entry, before the Translator considers directory nesting. */
  parent?: string;
  role: string | null;
  summary: string;
  /** Listed under "To review" and not under "Contexts". */
  underReview?: true;
  source: LineSource;
}

export interface MapExternalSystem {
  name: string;
  id: string;
  summary: string;
  /** The path of its glossary, where it has terms. */
  path?: string;
  source: LineSource;
}

export interface MapContextRelationship {
  /** The end that is needed. */
  upstream: string;
  /** The end that needs it. */
  downstream: string;
  /** True when each end needs the other. */
  mutual: boolean;
  description: string;
  source: LineSource;
}

export interface ParsedGlossaryMap {
  /** The format version the relationships were read as: the one stated, or the one their lines are written in. */
  version: string;
  name: string | null;
  summary: string;
  /** A format version written as a line of the map and not in its front matter, where it belongs. */
  versionInBody?: { value: string; line: number };
  contexts: MapContext[];
  externalSystems: MapExternalSystem[];
  contextRelationships: MapContextRelationship[];
  diagnostics: Finding[];
}

/**
 * Takes the map's text, its path, and the format version it states, if it states one. A map that
 * states none is read as the newest version, unless a relationship has patterns in brackets, which
 * only versions 1 and 2 wrote: it is then read as version 1.
 */
/** Versions 1 and 2 wrote a relationship with the needed end first and its patterns in brackets. */
export const writesPatterns = (version: string): boolean => version === "1" || version === "2";

export function parseGlossaryMap(text: string, file: string, stated?: string): ParsedGlossaryMap {
  const diagnostics: Finding[] = [];
  const lines = text.split(/\r?\n/);
  let inRelationships = false;
  const hasPatterns = lines.some((raw) => {
    const heading = /^#{2,6}\s+(.*)$/.exec(raw.trim());
    if (heading) inRelationships = heading[1].trim().toLowerCase() === "relationships";
    return inRelationships && RELATIONSHIP_ITEM.exec(raw.trim())?.[4] !== undefined;
  });
  const version = stated ?? (hasPatterns ? "1" : "3");
  const result: ParsedGlossaryMap = {
    version,
    name: null,
    summary: "",
    contexts: [],
    externalSystems: [],
    contextRelationships: [],
    diagnostics,
  };
  const summary: string[] = [];
  let section: string | null = null;
  const ancestors: { id: string; indent: number }[] = [];
  lines.forEach((raw, i) => {
    const line = i + 1;
    const trimmed = raw.trim();
    if (!trimmed) return;
    const heading = /^(#{1,6})\s+(.*)$/.exec(trimmed);
    if (heading) {
      ancestors.length = 0;
      if (heading[1].length === 1) result.name = heading[2].trim();
      else section = heading[2].trim().toLowerCase();
      return;
    }
    if (!section) {
      const written = FORMAT_VERSION_LINE.exec(trimmed);
      if (written) result.versionInBody = { value: written[1].trim(), line };
      else summary.push(trimmed);
      return;
    }
    if (!/^[-*]\s/.test(trimmed)) return; // prose between lists is allowed
    const source: LineSource = { file, line };
    if (section === "contexts" || section === "to review") {
      // A sibling or a return to an outer level closes the preceding branch.
      // A flat list, even one indented as a whole, leaves parentage to the folders.
      const indent = contextIndent(raw);
      while (ancestors.length && ancestors.at(-1)!.indent >= indent) ancestors.pop();
      const parent = ancestors.at(-1)?.id;
      const m = CONTEXT_ITEM.exec(trimmed);
      if (!m) {
        diagnostics.push({
          severity: "error",
          code: "syntax",
          message: "A context is written: - [Name](path/GLOSSARY.md) `id` (role) — summary.",
          file,
          line,
        });
        return;
      }
      result.contexts.push({
        name: m[1],
        path: m[2],
        id: m[3],
        ...(parent ? { parent } : {}),
        role: m[4] ?? null,
        summary: m[5] ?? "",
        ...(section === "to review" ? { underReview: true as const } : {}),
        source,
      });
      ancestors.push({ id: m[3], indent });
    } else if (section === "external systems") {
      const withTerms = SYSTEM_WITH_TERMS.exec(trimmed);
      if (withTerms) {
        result.externalSystems.push({
          name: withTerms[1],
          path: withTerms[2],
          id: withTerms[3],
          summary: withTerms[4] ?? "",
          source,
        });
        return;
      }
      const m = SYSTEM_ITEM.exec(trimmed);
      if (!m) {
        diagnostics.push({
          severity: "error",
          code: "syntax",
          message:
            "An external system is written: - **Name** `id` — summary. One that has terms names its glossary: - [Name](path/GLOSSARY.md) `id`.",
          file,
          line,
        });
        return;
      }
      result.externalSystems.push({ name: m[1], id: m[2], summary: m[3] ?? "", source });
    } else if (section === "relationships") {
      const m = RELATIONSHIP_ITEM.exec(trimmed);
      const several = (ends: string): string[] =>
        ends
          .split(",")
          .map((d) => d.trim())
          .filter(Boolean);
      if (writesPatterns(version)) {
        // The needed end first, then the ends that need it, then the patterns.
        if (!m || m[4] === undefined) {
          diagnostics.push({
            severity: "error",
            code: "syntax",
            message:
              "In format versions 1 and 2 a relationship is written: - **Upstream → Downstream** (pattern): what crosses the boundary.",
            file,
            line,
          });
          return;
        }
        const patterns = several(m[4]).map(plain);
        // A word that names no pattern was kept for a Domain Owner to settle. No pattern is read
        // any more, so it is said once and the relationship is read by its ends alone.
        for (const word of several(m[4])) {
          if (V1_PATTERNS.includes(plain(word))) continue;
          diagnostics.push({
            severity: "warning",
            code: "unrecognised-pattern",
            message: `"${word}" is not a pattern of format version ${version}, and no pattern is read. The relationship is taken to say that ${several(m[3]).join(", ")} ${several(m[3]).length === 1 ? "needs" : "need"} ${m[1].trim()}. If each needs the other, say so with "<->" when the map is rewritten as version 3.`,
            file,
            line,
          });
        }
        if (patterns.includes(V1_SEPARATE_WAYS)) return;
        for (const downstream of several(m[3])) {
          result.contextRelationships.push({
            upstream: m[1].trim(),
            downstream,
            mutual: patterns.some((p) => V1_BOTH_ENDS.includes(p)),
            description: m[5].trim(),
            source,
          });
        }
        return;
      }
      if (!m) {
        diagnostics.push({
          severity: "error",
          code: "syntax",
          message:
            "A relationship is written: - **Needs -> Needed**: what crosses the boundary. Where each needs the other: - **One <-> Other**: what crosses.",
          file,
          line,
        });
        return;
      }
      if (m[4] !== undefined) {
        diagnostics.push({
          severity: "error",
          code: "pattern-written",
          message: `A relationship has no pattern: take "(${m[4]})" out. It is written from the end that needs to the end that is needed, as in "- **Needs -> Needed**: what crosses the boundary", which is the other way round from format version 1.`,
          file,
          line,
        });
        return;
      }
      for (const upstream of several(m[3])) {
        result.contextRelationships.push({
          upstream,
          downstream: m[1].trim(),
          mutual: m[2] === "↔" || m[2] === "<->",
          description: m[5].trim(),
          source,
        });
      }
    }
  });
  result.summary = summary.join(" ");

  // "every other context" as an end is written out: one relationship for each Bounded Context but
  // the other end. Nothing after this knows the words were used.
  const named = new Set(result.contexts.flatMap((c) => [c.name.toLowerCase(), c.id.toLowerCase()]));
  const isEvery = (end: string): boolean => end.toLowerCase().replace(/\s+/g, " ") === EVERY_OTHER_CONTEXT;
  result.contextRelationships = result.contextRelationships.flatMap((r) => {
    const refuse = (message: string): MapContextRelationship[] => {
      diagnostics.push({ severity: "error", code: "syntax", message, ...r.source });
      return [];
    };
    for (const end of [r.upstream, r.downstream]) {
      if (!isEvery(end) && !named.has(end.toLowerCase()) && EVERY_OTHER_SLIP.test(end.replace(/\s+/g, " ")))
        return refuse(`"${end}" is not read. To relate a context to all the others, write "${EVERY_OTHER_CONTEXT}".`);
    }
    if (!isEvery(r.upstream) && !isEvery(r.downstream)) return [r];
    if (isEvery(r.upstream) && isEvery(r.downstream))
      return refuse(`Only one end of a relationship may be "${EVERY_OTHER_CONTEXT}". Name a context at the other end.`);
    const one = (isEvery(r.upstream) ? r.downstream : r.upstream).toLowerCase();
    if (!named.has(one))
      return refuse(
        `"${EVERY_OTHER_CONTEXT}" is every Bounded Context but the one at the other end, and "${isEvery(r.upstream) ? r.downstream : r.upstream}" is not a context of this map.`,
      );
    return result.contexts
      .filter((c) => c.name.toLowerCase() !== one && c.id.toLowerCase() !== one)
      .map((c) => (isEvery(r.upstream) ? { ...r, upstream: c.name } : { ...r, downstream: c.name }));
  });
  return result;
}
