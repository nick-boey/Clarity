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
//
//   ## Relationships
//   - **Booking → Routing** (customer-supplier): Cargo and its Route Specification.
//   - **Locations ↔ Booking** (shared-kernel): Location.
//
//   - **Catalogue → Booking** (open-host-service, conformist): Products.
//
// The upstream end is written first. Several downstream ends may be listed with commas, and so may
// several patterns: one for what the upstream end offers, one for how the downstream end receives it.

const CONTEXT_ITEM = /^[-*]\s+\[(.+?)\]\((.+?)\)\s+`([^`]+)`(?:\s+\(([^)]+)\))?\s*(?:[—–-]+\s*(.*))?$/;
const SYSTEM_ITEM = /^[-*]\s+\*\*(.+?)\*\*\s+`([^`]+)`\s*(?:[—–-]+\s*(.*))?$/;
const FORMAT_VERSION_LINE = /^(?:[-*+]\s+)?_Format version_\s*:\s*(.*)$/i;
/** The words that stand, as one end of a relationship, for every Bounded Context but the other end. */
export const EVERY_OTHER_CONTEXT = "every other context";
// What people write when they mean those words.
const EVERY_OTHER_SLIP = /^(\*|everything|everyone|(all|every|each|any)( (the|of the))?( other)? contexts?)$/i;
const RELATIONSHIP_ITEM = /^[-*]\s+\*\*(.+?)\s*(→|->|↔|<->)\s*(.+?)\*\*\s+\(([^)]+)\)\s*:?\s*(.*)$/;

/** A context as the map lists it, with the path of its glossary. */
export interface MapContext {
  name: string;
  path: string;
  id: string;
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
  source: LineSource;
}

export interface MapContextRelationship {
  upstream: string;
  downstream: string;
  patterns: string[];
  description: string;
  source: LineSource;
}

export interface ParsedGlossaryMap {
  name: string | null;
  summary: string;
  /** A format version written as a line of the map and not in its front matter, where it belongs. */
  versionInBody?: { value: string; line: number };
  contexts: MapContext[];
  externalSystems: MapExternalSystem[];
  contextRelationships: MapContextRelationship[];
  diagnostics: Finding[];
}

export function parseGlossaryMap(text: string, file: string): ParsedGlossaryMap {
  const diagnostics: Finding[] = [];
  const result: ParsedGlossaryMap = {
    name: null,
    summary: "",
    contexts: [],
    externalSystems: [],
    contextRelationships: [],
    diagnostics,
  };
  const summary: string[] = [];
  let section: string | null = null;
  text.split(/\r?\n/).forEach((raw, i) => {
    const line = i + 1;
    const trimmed = raw.trim();
    if (!trimmed) return;
    const heading = /^(#{1,6})\s+(.*)$/.exec(trimmed);
    if (heading) {
      if (heading[1].length === 1) result.name = heading[2].trim();
      else section = heading[2].trim().toLowerCase();
      return;
    }
    if (!section) {
      const version = FORMAT_VERSION_LINE.exec(trimmed);
      if (version) result.versionInBody = { value: version[1].trim(), line };
      else summary.push(trimmed);
      return;
    }
    if (!/^[-*]\s/.test(trimmed)) return; // prose between lists is allowed
    const source: LineSource = { file, line };
    if (section === "contexts" || section === "to review") {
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
        role: m[4] ?? null,
        summary: m[5] ?? "",
        ...(section === "to review" ? { underReview: true as const } : {}),
        source,
      });
    } else if (section === "external systems") {
      const m = SYSTEM_ITEM.exec(trimmed);
      if (!m) {
        diagnostics.push({
          severity: "error",
          code: "syntax",
          message: "An external system is written: - **Name** `id` — summary.",
          file,
          line,
        });
        return;
      }
      result.externalSystems.push({ name: m[1], id: m[2], summary: m[3] ?? "", source });
    } else if (section === "relationships") {
      const m = RELATIONSHIP_ITEM.exec(trimmed);
      if (!m) {
        diagnostics.push({
          severity: "error",
          code: "syntax",
          message: "A relationship is written: - **Upstream → Downstream** (pattern): what crosses the boundary.",
          file,
          line,
        });
        return;
      }
      for (const downstream of m[3]
        .split(",")
        .map((d) => d.trim())
        .filter(Boolean)) {
        result.contextRelationships.push({
          upstream: m[1].trim(),
          downstream,
          patterns: m[4]
            .split(",")
            .map((p) => p.trim())
            .filter(Boolean),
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
