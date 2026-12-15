// GLOSSARY.md for the terms, Mermaid for the relations.
//
//   model/GLOSSARY-MAP.md           the contexts, the external systems and the Context Map
//   model/<context>/GLOSSARY.md     the terms of one context, grouped under `###` headings, and under
//                                   each heading one ```mermaid classDiagram holding the relations
//                                   whose source term is defined under that heading
//
// The Markdown is read by the shared parser (core/src/glossary-md.mjs). The diagrams are read here by
// a line parser for a strict subset of Mermaid's class diagram syntax: one statement per line, five
// arrows, nothing else. `node clarity.mjs mermaid-check` proves that real Mermaid reads every block
// the same way. Everything this file reports is disagreement between the two sources, or a line of
// Mermaid that is valid Mermaid but is not data.

import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { parseGlossary, parseGlossaryMap } from "../../core/src/glossary-md.mjs";
import { SYMMETRIC_PATTERNS, slug } from "../../core/src/model.mjs";

/** The five arrows of the format. The source term is always on the left. */
export const ARROWS = {
  "--|>": "is-a",
  "*--": "has",
  "-->": "references",
  "..|>": "state-of",
  "..>": "produces",
};

/** Arrows that are valid Mermaid but not part of the format, each with what to write instead. */
const OTHER_ARROWS = {
  "<|--": "Write the source on the left: `Child --|> Parent`.",
  "--*": "Write the whole on the left: `Whole *-- Part`.",
  "<--": "Write the source on the left: `Source --> Target`.",
  "<..": "Write the source on the left: `Action ..> Result`.",
  "<|..": "Write the source on the left: `State ..|> Thing`.",
  "o--": "Aggregation is not a relation type here. Use `*--` (has) or `-->` (references).",
  "--o": "Aggregation is not a relation type here. Use `*--` (has) or `-->` (references).",
  "--": "A plain link has no type. Use one of the five arrows.",
  "..": "A dashed link has no type. Use one of the five arrows.",
  "<-->": "A relation has one direction. Draw it from the term that declares it.",
  "()--": "Lollipop interfaces are not a relation type here.",
  "--()": "Lollipop interfaces are not a relation type here.",
};

// Found by running names through Mermaid 11.17.2 (see the README): these lower-case words are keywords
// of its class diagram grammar, and `note` and `link` fail even inside backticks.
const RESERVED = new Set(["note", "class", "link", "click", "style", "namespace", "callback", "call", "href", "classDef", "cssClass", "o"]);

/** Why Mermaid would not keep this name as written, or null. */
function unsupportedName(name) {
  if (!name.trim()) return "A class name cannot be empty.";
  if (/[<>~]/.test(name)) return `Mermaid does not keep "${name}" as written: it reads ~ as generics and escapes < and >. A term with such a name cannot be drawn.`;
  if (RESERVED.has(name)) return `"${name}" is a keyword of Mermaid's class diagrams and cannot name a class. A term with this exact name cannot be drawn.`;
  return null;
}

const ARROW_LIST = Object.entries(ARROWS).map(([arrow, type]) => `${arrow} (${type})`).join(", ");
const DIRECTIONS = ["LR", "RL", "TB", "BT"];
const BARE_NAME = /^[A-Za-z0-9_]+$/;

/** A term name as Mermaid wants it: bare when it is one plain word, in backticks otherwise. */
export const className = (name) => (BARE_NAME.test(name) ? name : `\`${name}\``);

// ---------------------------------------------------------------------------------------------
// Markdown: only what the shared parser leaves out, which is where each fenced block sits.

/**
 * Find the fenced blocks of a Markdown file and the heading each sits under.
 * Returns the blocks and the text with every block blanked out (line numbers unchanged), which is
 * what the shared parser is given: it does not expect a fenced block between terms.
 */
export function fencedBlocks(text) {
  const lines = text.split(/\r?\n/);
  const blocks = [];
  const blanked = [];
  let block = null;
  let section = null; // the current `##` heading
  let group = null; // the current `###` heading
  lines.forEach((raw, i) => {
    const line = i + 1;
    const trimmed = raw.trim();
    if (block) {
      blanked.push("");
      if (trimmed.startsWith(block.fence) && /^[`~]+$/.test(trimmed)) {
        block.end = line;
        blocks.push(block);
        block = null;
      } else {
        block.lines.push({ text: raw, line });
      }
      return;
    }
    const open = /^(`{3,}|~{3,})\s*([\w-]*)/.exec(trimmed);
    if (open) {
      block = { fence: open[1], language: open[2].toLowerCase(), start: line, end: null, section, group, lines: [] };
      blanked.push("");
      return;
    }
    const heading = /^(#{1,6})\s+(.*)$/.exec(trimmed);
    if (heading && heading[1].length === 2) {
      section = heading[2].trim();
      group = null;
    } else if (heading && heading[1].length === 3) {
      group = heading[2].trim();
    }
    blanked.push(raw);
  });
  if (block) {
    block.end = lines.length;
    block.unterminated = true;
    blocks.push(block);
  }
  return { blocks, blanked: blanked.join("\n") };
}

/** The first statement of a Mermaid block says what kind of diagram it is. */
function diagramKind(block) {
  const first = block.lines.find((l) => l.text.trim());
  if (first && /^%%\s*illustration\b/i.test(first.text.trim())) return { kind: "illustration" };
  let inFrontmatter = false;
  for (const l of block.lines) {
    const t = l.text.trim();
    if (t === "---") {
      inFrontmatter = !inFrontmatter;
      continue;
    }
    if (inFrontmatter || !t || t.startsWith("%%")) continue;
    return { kind: /^[A-Za-z]+/.exec(t)?.[0] ?? "", line: l.line };
  }
  return { kind: "" };
}

// ---------------------------------------------------------------------------------------------
// The class diagram subset.

const NAME = "(`[^`]*`|[A-Za-z0-9_]+)";
const CARDINALITY = '(?:"([^"]*)"\\s+)?';
const RELATION = new RegExp(`^${NAME}\\s+${CARDINALITY}([-.<>|*o()]+)\\s+${CARDINALITY}${NAME}(?:\\s*:\\s*(.*))?$`);
const LONE_CLASS = new RegExp(`^class\\s+${NAME}$`);
const unquote = (name) => (name.startsWith("`") ? name.slice(1, -1) : name);

/**
 * Read one class diagram block.
 * @param {{text: string, line: number}[]} lines   The lines between the fences.
 * @returns {{
 *   classes: {name: string, line: number}[],
 *   relations: {source: string, arrow: string, type: string, target: string, cardinality?: string, label?: string, line: number}[],
 *   problems: {code: string, message: string, line: number}[]
 * }}
 */
export function parseClassDiagram(lines) {
  const classes = [];
  const relations = [];
  const problems = [];
  let started = false;
  for (const { text, line } of lines) {
    const t = text.trim();
    if (!t || t.startsWith("%%")) continue; // a comment, or a `%%{init: …}%%` directive: it can change the picture, never the data
    if (!started) {
      started = true;
      if (t !== "classDiagram") problems.push({ code: "syntax", line, message: `A model diagram starts with the line \`classDiagram\`, not "${t}".` });
      continue;
    }
    const direction = /^direction\s+(\S+)$/.exec(t);
    if (direction) {
      if (!DIRECTIONS.includes(direction[1])) problems.push({ code: "syntax", line, message: `"direction ${direction[1]}": use one of ${DIRECTIONS.join(", ")}.` });
      continue;
    }
    const lone = LONE_CLASS.exec(t);
    if (lone) {
      const bad = unsupportedName(unquote(lone[1]));
      if (bad) problems.push({ code: "unsupported-name", line, message: bad });
      else classes.push({ name: unquote(lone[1]), line });
      continue;
    }
    const m = RELATION.exec(t);
    if (m) {
      const [, source, sourceCardinality, arrow, cardinality, target, label] = m;
      if (!(arrow in ARROWS)) {
        problems.push({ code: "unknown-arrow", line, message: `The arrow \`${arrow}\` is not one of the five the format reads: ${ARROW_LIST}. ${OTHER_ARROWS[arrow] ?? ""}`.trim() });
        continue;
      }
      if (sourceCardinality != null) {
        problems.push({ code: "source-cardinality", line, message: `"${sourceCardinality}" stands on the source end. A relation carries one cardinality, on the target end: \`${source} ${arrow} "${sourceCardinality}" ${target}\`.` });
        continue;
      }
      const bad = unsupportedName(unquote(source)) ?? unsupportedName(unquote(target));
      if (bad) {
        problems.push({ code: "unsupported-name", line, message: bad });
        continue;
      }
      if (label != null && /[:;#`"<>]/.test(label)) {
        problems.push({ code: "unsupported-label", line, message: `The label "${label.trim()}" holds one of : ; # < > " \`, which Mermaid rejects or rewrites. Use words only.` });
        continue;
      }
      relations.push({
        source: unquote(source),
        arrow,
        type: ARROWS[arrow],
        target: unquote(target),
        ...(cardinality != null ? { cardinality } : {}),
        ...(label?.trim() ? { label: label.trim() } : {}),
        line,
      });
      continue;
    }
    problems.push({ code: "syntax", line, message: explain(t) });
  }
  return { classes, relations, problems };
}

/** Say why a line is outside the subset, in terms of what the writer probably meant. */
function explain(t) {
  const shape = "A line is `Source ARROW Target`, `Source ARROW \"1..*\" Target : label` or `class Name`";
  if (/^(note|namespace|click|link|callback|style|classDef|cssClass)\b/.test(t)) return `\`${t.split(/\s/)[0]}\` is valid Mermaid but holds no data the model reads. ${shape}.`;
  if (/<<.*>>/.test(t)) return "Stereotypes are not read: the kind of a term is its `_Kind_:` line in the glossary.";
  if (/^class\s.*[{[]/.test(t) || t === "}" || /^[+#~-]/.test(t)) return "Class bodies, members and `class id[\"Label\"]` are not read: a class is a term, named by the term's own name.";
  if ((t.match(/`/g) ?? []).length % 2) return "A backtick is not closed. A name with a space or punctuation is written in backticks: `Route Specification`.";
  if (/^[^`]*[A-Za-z0-9_`](--|\.\.|<\||\*--|o--)|(--|\.\.|\|>|>)[A-Za-z0-9_`]/.test(t)) return `Put a space on both sides of the arrow. ${shape}.`;
  if (/^[A-Za-z0-9_]+(\s+[A-Za-z0-9_]+)+\s+[-.<>|*o]+\s/.test(t) || /\s[-.<>|*o]+\s+[A-Za-z0-9_]+(\s+[A-Za-z0-9_]+)+\s*(:|$)/.test(t)) {
    return "A name of more than one word is written in backticks: `Route Specification`.";
  }
  return `Not a line the format reads. ${shape}.`;
}

// ---------------------------------------------------------------------------------------------
// The map diagram: a picture drawn from the lists of GLOSSARY-MAP.md, and checked against them.

/**
 * The flowchart that GLOSSARY-MAP.md should show for this model. The edges are listed downstream end
 * by downstream end, which is the order Mermaid's layout untangles best (see the README).
 */
export function mapDiagram(model) {
  const lines = ["flowchart LR"];
  for (const c of model.contexts) lines.push(`  ${c.id}["${c.name}"]`);
  for (const s of model.externalSystems) lines.push(`  ${s.id}(["${s.name}"])`);
  const order = [...model.contexts, ...model.externalSystems].map((end) => end.id);
  const symmetric = (r) => SYMMETRIC_PATTERNS.includes(r.pattern);
  const edges = [...model.contextRelationships].sort(
    (a, b) => order.indexOf(a.downstream) - order.indexOf(b.downstream) || Number(symmetric(b)) - Number(symmetric(a)),
  );
  for (const r of edges) lines.push(`  ${r.upstream} ${symmetric(r) ? "<-->" : "-->"}|${r.pattern}| ${r.downstream}`);
  return lines.join("\n");
}

const NODE = /^([\w-]+)\s*(?:\(\["?(.*?)"?\]\)|\["?(.*?)"?\]|\("?(.*?)"?\))(?::::[\w-]+)?$/;
const EDGE = /^([\w-]+)\s+(<-->|-->|<-\.->|-\.->|<==>|==>)\s*\|\s*"?(.*?)"?\s*\|\s*([\w-]+)$/;

/** Read the nodes and edges of the map flowchart. Styling lines are skipped; anything else is a problem. */
export function parseMapDiagram(lines) {
  const nodes = [];
  const edges = [];
  const problems = [];
  let started = false;
  for (const { text, line } of lines) {
    const t = text.trim().replace(/;$/, "");
    if (!t || t.startsWith("%%")) continue;
    if (!started) {
      started = true;
      continue;
    }
    if (/^(classDef|class|style|linkStyle|subgraph|end|direction)\b/.test(t)) continue;
    const edge = EDGE.exec(t);
    if (edge) {
      edges.push({ from: edge[1], to: edge[4], symmetric: edge[2].startsWith("<"), pattern: edge[3].trim(), line });
      continue;
    }
    const node = NODE.exec(t);
    if (node) {
      nodes.push({ id: node[1], label: (node[2] ?? node[3] ?? node[4] ?? "").trim(), line });
      continue;
    }
    problems.push({ code: "syntax", line, message: "Not a line the map diagram may hold. A node is `id[\"Name\"]`, an edge is `upstream -->|pattern| downstream`." });
  }
  return { nodes, edges, problems };
}

// ---------------------------------------------------------------------------------------------
// Loading.

function findGlossaries(dir, base = "") {
  const out = [];
  for (const name of readdirSync(join(dir, base)).sort()) {
    if (name === "node_modules" || name.startsWith(".")) continue;
    const path = base ? `${base}/${name}` : name;
    if (statSync(join(dir, path)).isDirectory()) out.push(...findGlossaries(dir, path));
    else if (name === "GLOSSARY.md") out.push(path);
  }
  return out;
}

/** Every Mermaid block of the model with what the adapter takes it for. Used by `mermaid-check`. */
export function mermaidBlocks(dir) {
  const out = [];
  const files = [...(existsSync(join(dir, "GLOSSARY-MAP.md")) ? ["GLOSSARY-MAP.md"] : []), ...findGlossaries(dir)];
  for (const file of files) {
    const { blocks } = fencedBlocks(readFileSync(join(dir, file), "utf8"));
    let mapSeen = false;
    for (const block of blocks.filter((b) => b.language === "mermaid")) {
      const { kind } = diagramKind(block);
      let role = "illustration";
      if (file === "GLOSSARY-MAP.md") {
        if (!mapSeen && (kind === "flowchart" || kind === "graph")) {
          role = "map";
          mapSeen = true;
        }
      } else if (block.section === "Language" && kind === "classDiagram") {
        role = "relations";
      }
      out.push({ file, role, kind, ...block, text: block.lines.map((l) => l.text).join("\n") });
    }
  }
  return out;
}

/** @returns {Promise<{ model: object, diagnostics: object[] }>} */
export async function load(dir) {
  const diagnostics = [];
  const report = (severity, code, message, file, line) => diagnostics.push({ severity, code, message, file, ...(line ? { line } : {}) });
  const blocks = mermaidBlocks(dir);

  const mapFile = "GLOSSARY-MAP.md";
  if (!existsSync(join(dir, mapFile))) {
    report("error", "missing-map", "There is no GLOSSARY-MAP.md, so no context is known.", mapFile);
    return { model: { contexts: [], externalSystems: [], contextRelationships: [], terms: [] }, diagnostics };
  }
  const map = parseGlossaryMap(fencedBlocks(readFileSync(join(dir, mapFile), "utf8")).blanked, mapFile);
  diagnostics.push(...map.diagnostics);

  const model = {
    name: map.name,
    summary: map.summary,
    contexts: [],
    externalSystems: map.externalSystems,
    contextRelationships: map.contextRelationships,
    terms: [],
  };

  // First pass: the glossaries, so that every diagram can be checked against every context's terms.
  const contexts = [];
  for (const entry of map.contexts) {
    const file = entry.path.replace(/^\.\//, "");
    if (!existsSync(join(dir, file))) {
      report("error", "missing-glossary", `The map lists ${entry.name} at ${entry.path}, and there is no such file.`, mapFile, entry.source.line);
      model.contexts.push({ id: entry.id, name: entry.name, summary: entry.summary, role: entry.role, groups: [], source: entry.source });
      continue;
    }
    const glossary = parseGlossary(fencedBlocks(readFileSync(join(dir, file), "utf8")).blanked, file);
    diagnostics.push(...glossary.diagnostics);
    if (glossary.title && glossary.title !== entry.name) {
      report("warning", "title-mismatch", `The map calls this context "${entry.name}" and its glossary is headed "${glossary.title}". The map's name is used.`, file, 1);
    }
    if (entry.summary && glossary.summary && entry.summary !== glossary.summary) {
      report("warning", "summary-in-two-places", `${entry.name} has a summary in the map and another under its glossary's title. The glossary's is used; delete the one in the map.`, mapFile, entry.source.line);
    }
    model.contexts.push({ id: entry.id, name: entry.name, summary: glossary.summary || entry.summary, role: entry.role, groups: glossary.groups, source: entry.source });
    contexts.push({ id: entry.id, name: entry.name, file, glossary, byName: new Map(glossary.terms.map((t) => [t.name, t])) });
  }
  const listed = new Set(contexts.map((c) => c.file));
  for (const file of findGlossaries(dir)) {
    if (!listed.has(file)) report("warning", "unlisted-glossary", "This glossary is not listed under ## Contexts in GLOSSARY-MAP.md, so its terms are not in the model.", file, 1);
  }
  const contextById = new Map(contexts.map((c) => [c.id, c]));

  // Second pass: the diagrams.
  const seenRelations = new Map(); // "context|source|type|target|label" -> where it was first drawn
  for (const context of contexts) {
    const { file, glossary, byName } = context;
    const relationsOf = new Map(glossary.terms.map((t) => [t, []]));
    const drawn = new Set(); // terms of this context that some diagram shows
    const diagramOfGroup = new Map();

    /** What a class name in one of this context's diagrams stands for. */
    const identify = (name, line) => {
      if (byName.has(name)) return { term: byName.get(name), target: `${context.id}/${name}` };
      const slash = name.indexOf("/");
      const other = slash > 0 ? contextById.get(name.slice(0, slash)) : null;
      if (other) {
        const termName = name.slice(slash + 1);
        if (!other.byName.has(termName)) {
          const near = [...other.byName.keys()].find((n) => n.toLowerCase() === termName.toLowerCase());
          report("error", "unknown-class", `\`${name}\`: ${other.name} defines no term "${termName}"${near ? ` (did you mean "${near}"?)` : ""}.`, file, line);
          return null;
        }
        if (other === context) {
          report("warning", "redundant-prefix", `\`${name}\` is a term of this context; write it without the prefix, as ${className(termName)}.`, file, line);
          return { term: other.byName.get(termName), target: `${other.id}/${termName}` };
        }
        return { foreign: other, target: `${other.id}/${termName}` };
      }
      const near = [...byName.keys()].find((n) => n.toLowerCase() === name.toLowerCase());
      const elsewhere = contexts.filter((c) => c !== context && c.byName.has(name));
      const hint = near
        ? ` Did you mean "${near}"?`
        : elsewhere.length
          ? ` ${elsewhere.map((c) => c.name).join(" and ")} ${elsewhere.length > 1 ? "define" : "defines"} one: a term of another context is written \`${elsewhere[0].id}/${name}\`.`
          : "";
      report("error", "unknown-class", `The diagram names "${name}", and ${context.name} defines no such term.${hint}`, file, line);
      return null;
    };

    for (const block of blocks.filter((b) => b.file === file && b.role === "relations")) {
      const group = block.group ?? null;
      const where = group ? `### ${group}` : "## Language";
      if (block.unterminated) report("error", "syntax", "This fenced block is never closed.", file, block.start);
      if (diagramOfGroup.has(group)) {
        report("error", "duplicate-diagram", `${where} already has a model diagram at line ${diagramOfGroup.get(group)}. Keep one diagram per heading, or begin this one with \`%% illustration\` if it is only a picture.`, file, block.start);
      } else {
        diagramOfGroup.set(group, block.start);
      }
      const diagram = parseClassDiagram(block.lines);
      for (const p of diagram.problems) report("error", p.code, p.message, file, p.line);

      for (const c of diagram.classes) {
        const found = identify(c.name, c.line);
        if (!found) continue;
        if (found.foreign || (found.term.group ?? null) !== group) {
          const home = found.foreign ? `${found.foreign.name}'s glossary` : found.term.group ? `the diagram under ### ${found.term.group}` : "the diagram under ## Language";
          report("error", "stray-class", `"class ${className(c.name)}" shows a term that is defined elsewhere. A term is declared on its own only under its own heading (${home}); as the target of a relation it needs no declaration.`, file, c.line);
          continue;
        }
        drawn.add(found.term);
      }

      for (const r of diagram.relations) {
        const source = identify(r.source, r.line);
        const target = identify(r.target, r.line);
        if (!source || !target) continue;
        if (source.foreign) {
          report("error", "foreign-source", `This relation starts at a term of ${source.foreign.name}. A relation is stored with its source term: draw it in ${source.foreign.file}.`, file, r.line);
          continue;
        }
        if ((source.term.group ?? null) !== group) {
          const home = source.term.group ? `### ${source.term.group}` : "## Language";
          report("error", "relation-in-wrong-diagram", `"${r.source}" is defined under ${home}, so its relations are drawn in the diagram there, not under ${where}.`, file, r.line);
        }
        const key = [context.id, r.source, r.type, target.target, r.label ?? ""].join("|");
        const first = seenRelations.get(key);
        if (first) {
          report("error", "duplicate-relation", `This relation is already drawn at ${first.file}:${first.line}. Each relation is drawn once.`, file, r.line);
          continue;
        }
        seenRelations.set(key, { file, line: r.line });
        drawn.add(source.term);
        if (target.term) drawn.add(target.term);
        relationsOf.get(source.term).push({
          type: r.type,
          target: target.target,
          ...(r.label ? { label: r.label } : {}),
          ...(r.cardinality != null ? { cardinality: r.cardinality } : {}),
          source: { file, line: r.line },
        });
      }
    }
    context.drawn = drawn;

    for (const term of glossary.terms) {
      model.terms.push({
        context: context.id,
        name: term.name,
        group: term.group,
        ...(term.kind ? { kind: term.kind } : {}),
        ...(term.status ? { status: term.status } : {}),
        definition: term.definition,
        avoid: term.avoid,
        ...(term.replacedBy ? { replacedBy: term.replacedBy } : {}),
        relations: relationsOf.get(term),
        source: term.source,
      });
      for (const a of term.annotations) {
        report("warning", "unknown-annotation", `"_${a.key}_" is not a line this format reads. It reads _Avoid_, _Kind_, _Status_ and _Replaced by_; relations are drawn in the diagram.`, file, a.line);
      }
    }
  }

  // A term that is in no diagram has no relations. That is allowed, but it has to be said.
  const targeted = new Set(model.terms.flatMap((t) => t.relations.map((r) => r.target)));
  for (const context of contexts) {
    for (const term of context.glossary.terms) {
      if (context.drawn.has(term) || term.status === "deprecated" || targeted.has(`${context.id}/${term.name}`)) continue;
      const where = term.group ? `### ${term.group}` : "## Language";
      report("warning", "term-not-drawn", `"${term.name}" is in no diagram, so the model holds no relation to or from it. Draw its relations in the diagram under ${where}, or add the line "class ${className(term.name)}" there to say it has none.`, context.file, term.source.line);
    }
  }

  checkMapDiagram(model, blocks.find((b) => b.role === "map"), report);

  // Contexts in order of id, each context's terms in reading order. The core hangs a `shared-name`
  // note on whichever term comes first, and the fidelity check compares notes by term.
  const position = new Map(model.terms.map((t, i) => [t, i]));
  model.terms.sort((a, b) => a.context.localeCompare(b.context) || position.get(a) - position.get(b));
  return { model, diagnostics };
}

/** The map diagram must show exactly what the lists say: it is a picture of them, not a second source. */
function checkMapDiagram(model, block, report) {
  const file = "GLOSSARY-MAP.md";
  if (!block) {
    report("warning", "map-diagram-missing", "GLOSSARY-MAP.md has no Mermaid flowchart of the Context Map. `node clarity.mjs map-diagram --write` adds one.", file);
    return;
  }
  const stale = (message, line) => report("error", "map-diagram-stale", `${message} The lists are the source; run \`node clarity.mjs map-diagram --write\` or correct the diagram by hand.`, file, line ?? block.start);
  const diagram = parseMapDiagram(block.lines);
  for (const p of diagram.problems) report("error", p.code, p.message, file, p.line);

  const key = (text) => String(text ?? "").trim().toLowerCase();
  const ends = new Map();
  for (const end of [...model.contexts, ...model.externalSystems]) {
    const id = end.id ?? slug(end.name);
    ends.set(key(id), { id, name: end.name });
    ends.set(key(end.name), { id, name: end.name });
  }
  const nodes = new Map(diagram.nodes.map((n) => [n.id, n]));
  for (const n of diagram.nodes) {
    const end = ends.get(key(n.id));
    if (!end) stale(`The map diagram shows "${n.id}", which is neither a context nor an external system.`, n.line);
    else if (n.label && n.label !== end.name) stale(`The map diagram labels ${n.id} "${n.label}"; its name is "${end.name}".`, n.line);
  }
  for (const end of new Set(ends.values())) {
    if (!nodes.has(end.id) && !diagram.edges.some((e) => e.from === end.id || e.to === end.id)) stale(`The map diagram does not show ${end.name}.`);
  }

  // One entry per relationship of the list, found again by its two ends in either order.
  const wanted = model.contextRelationships.map((r) => ({
    up: ends.get(key(r.upstream))?.id ?? r.upstream,
    down: ends.get(key(r.downstream))?.id ?? r.downstream,
    pattern: r.pattern,
    symmetric: SYMMETRIC_PATTERNS.includes(r.pattern),
    drawn: false,
  }));
  for (const e of diagram.edges) {
    const between = wanted.filter((w) => !w.drawn && ((w.up === e.from && w.down === e.to) || (w.up === e.to && w.down === e.from)));
    const w = between.find((x) => x.pattern === e.pattern && (x.symmetric || x.up === e.from)) ?? between[0];
    if (!w) {
      stale(`The map diagram draws ${e.from} -> ${e.to}, which is not in the Relationships list.`, e.line);
      continue;
    }
    w.drawn = true;
    if (w.pattern !== e.pattern) stale(`The map diagram labels ${e.from} -> ${e.to} "${e.pattern}"; the Relationships list says ${w.pattern}.`, e.line);
    else if (!w.symmetric && w.up !== e.from) stale(`The map diagram draws ${e.from} -> ${e.to}; the Relationships list has ${w.up} upstream.`, e.line);
    else if (w.symmetric !== e.symmetric) stale(`${e.pattern} ${w.symmetric ? "has no direction: draw it with `<-->`" : "has a direction: draw it with `-->`"}.`, e.line);
  }
  for (const w of wanted) {
    if (!w.drawn) stale(`The map diagram lacks ${w.up} -> ${w.down} (${w.pattern}).`);
  }
}
