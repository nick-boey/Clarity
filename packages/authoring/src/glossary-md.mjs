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

const TERM = /^\*\*(.+?)\*\*\s*:\s*(.*)$/;
const ANNOTATION = /^_([^_]+)_\s*:\s*(.*)$/;
const INLINE_AVOID = /\s+_Avoid_\s*:\s*(.*)$/;

const list = (value) => value.split(",").map((v) => v.trim().replace(/^\*\*|\*\*$/g, "")).filter(Boolean);

/**
 * @param {string} text   The file's contents.
 * @param {string} file   Its path, for diagnostics and sources.
 * @returns {{
 *   title: string|null, summary: string, groups: string[],
 *   terms: { name: string, group: string|null, definition: string, avoid: string[], status?: string, kind?: string,
 *            replacedBy?: string, annotations: {key: string, value: string, line: number}[], source: {file: string, line: number} }[],
 *   sections: { title: string, line: number, lines: {text: string, line: number}[] }[],
 *   diagnostics: object[]
 * }}
 */
export function parseGlossary(text, file) {
  const diagnostics = [];
  const result = { title: null, summary: "", groups: [], terms: [], sections: [], diagnostics };
  const summary = [];
  let section = null; // the current `##` section; "Language" is the one that holds terms
  let group = null;
  let term = null;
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
        diagnostics.push({ severity: "error", code: "syntax", message: `"_${annotation[1]}_" belongs under a term, and there is none above it.`, file, line });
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
      diagnostics.push({ severity: "warning", code: "syntax", message: `Text after the annotations of "${term.name}" is not part of its definition; move it above them.`, file, line });
    } else {
      diagnostics.push({ severity: "warning", code: "syntax", message: "Text under ## Language that belongs to no term.", file, line });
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
//   ## External systems
//   - **Port Terminal System** `port-terminal-system` — what it is.
//
//   ## Relationships
//   - **Booking → Routing** (customer-supplier): Cargo and its Route Specification.
//   - **Locations ↔ Booking** (shared-kernel): Location.
//
// The upstream end is written first. Several downstream ends may be listed with commas.

const CONTEXT_ITEM = /^[-*]\s+\[(.+?)\]\((.+?)\)\s+`([^`]+)`(?:\s+\(([^)]+)\))?\s*(?:[—–-]+\s*(.*))?$/;
const SYSTEM_ITEM = /^[-*]\s+\*\*(.+?)\*\*\s+`([^`]+)`\s*(?:[—–-]+\s*(.*))?$/;
const FORMAT_VERSION_LINE = /^(?:[-*+]\s+)?_Format version_\s*:\s*(.*)$/i;
const RELATIONSHIP_ITEM = /^[-*]\s+\*\*(.+?)\s*(→|->|↔|<->)\s*(.+?)\*\*\s+\(([^)]+)\)\s*:?\s*(.*)$/;

export function parseGlossaryMap(text, file) {
  const diagnostics = [];
  const result = { name: null, summary: "", contexts: [], externalSystems: [], contextRelationships: [], diagnostics };
  const summary = [];
  let section = null;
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
      if (version) result.formatVersion = { value: version[1].trim(), line };
      else summary.push(trimmed);
      return;
    }
    if (!/^[-*]\s/.test(trimmed)) return; // prose between lists is allowed
    const source = { file, line };
    if (section === "contexts") {
      const m = CONTEXT_ITEM.exec(trimmed);
      if (!m) return void diagnostics.push({ severity: "error", code: "syntax", message: "A context is written: - [Name](path/GLOSSARY.md) `id` (role) — summary.", file, line });
      result.contexts.push({ name: m[1], path: m[2], id: m[3], role: m[4] ?? null, summary: m[5] ?? "", source });
    } else if (section === "external systems") {
      const m = SYSTEM_ITEM.exec(trimmed);
      if (!m) return void diagnostics.push({ severity: "error", code: "syntax", message: "An external system is written: - **Name** `id` — summary.", file, line });
      result.externalSystems.push({ name: m[1], id: m[2], summary: m[3] ?? "", source });
    } else if (section === "relationships") {
      const m = RELATIONSHIP_ITEM.exec(trimmed);
      if (!m) return void diagnostics.push({ severity: "error", code: "syntax", message: "A relationship is written: - **Upstream → Downstream** (pattern): what crosses the boundary.", file, line });
      for (const downstream of m[3].split(",").map((d) => d.trim()).filter(Boolean)) {
        result.contextRelationships.push({ upstream: m[1].trim(), downstream, pattern: m[4].trim(), description: m[5].trim(), source });
      }
    }
  });
  result.summary = summary.join(" ");
  return result;
}
