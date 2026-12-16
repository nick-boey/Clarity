#!/usr/bin/env node
// Writes model/ from the canonical model: the migration path into this format.
//
//   node generate.mjs [target-dir]
//
// What it writes:
//   _spec.c4               the template, copied unchanged from template/_spec.c4
//   context-map.c4         contexts, external systems, the relationships between them, the index view
//   <context>/GLOSSARY.md  the words: name, summary, groups, definitions, avoid, status, replaced by
//   <context>/<context>.c4 the structure: one element per term (its kind) and the relations it declares
//   views.c4               two views per context

import { copyFileSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadCanonical } from "../../core/src/fidelity.mjs";
import { SYMMETRIC_PATTERNS } from "../../core/src/model.mjs";
import { elementId } from "./adapter.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const target = process.argv[2] ?? join(here, "model");
const model = await loadCanonical();
const termsById = new Map(model.terms.map((t) => [t.id, t]));
const contextsById = new Map(model.contexts.map((c) => [c.id, c]));

/** One sentence per line, so that a diff shows the sentence that changed. */
const sentences = (text) => text.replace(/\s+/g, " ").trim().split(/(?<=[.?!])\s+(?=[A-Z*])/);
const indent = (lines, by) => lines.map((l) => `${" ".repeat(by)}${l}`);
/** A LikeC4 string: single quotes, or double when the text has an apostrophe. */
const str = (text) => (text.includes("'") ? `"${text.replace(/"/g, '\\"')}"` : `'${text}'`);
/** A Markdown value, one sentence per line. */
const markdown = (key, text, by) => [`${" ".repeat(by)}${key} '''`, ...indent(sentences(text), by + 2), `${" ".repeat(by)}'''`];

const write = (file, lines) => {
  const path = join(target, file);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${lines.join("\n").replace(/\n{3,}/g, "\n\n")}\n`);
};

rmSync(target, { recursive: true, force: true });
mkdirSync(target, { recursive: true });
copyFileSync(join(here, "template", "_spec.c4"), join(target, "_spec.c4"));

// --- The glossaries ------------------------------------------------------------------------

for (const context of model.contexts) {
  const lines = [`# ${context.name}`, "", ...sentences(context.summary), "", "## Language"];
  const terms = model.terms.filter((t) => t.context === context.id);
  for (const group of context.groups) {
    lines.push("", `### ${group}`);
    for (const term of terms.filter((t) => t.group === group)) {
      const [first, ...rest] = sentences(term.definition);
      lines.push("", `**${term.name}**: ${first}`, ...rest);
      if (term.avoid.length) lines.push(`_Avoid_: ${term.avoid.join(", ")}`);
      if (term.status !== "accepted") lines.push(`_Status_: ${term.status}`);
      if (term.replacedBy) {
        const by = termsById.get(term.replacedBy);
        lines.push(`_Replaced by_: ${by.context === term.context ? by.name : `${contextsById.get(by.context).name}/${by.name}`}`);
      }
    }
  }
  write(`${context.id}/GLOSSARY.md`, lines);
}

// --- The terms and their relations, one file per context -----------------------------------

const termRef = (id, from) => {
  const term = termsById.get(id);
  return term.context === from.context ? elementId(term.name) : `${term.context}.${elementId(term.name)}`;
};

for (const context of model.contexts) {
  const lines = [
    `// ${context.name}: what kind of word each term is, and how the terms relate.`,
    "// What the words mean is in GLOSSARY.md beside this file; every term there has one element here.",
    "",
    "model {",
    `  extend ${context.id} {`,
  ];
  const terms = model.terms.filter((t) => t.context === context.id);
  for (const group of context.groups) {
    for (const term of terms.filter((t) => t.group === group)) {
      const head = `    ${elementId(term.name)} = ${term.kind} ${str(term.name)}`;
      if (!term.relations.length) {
        lines.push("", head);
        continue;
      }
      lines.push("", `${head} {`);
      for (const relation of term.relations) {
        const title = relation.label ? ` ${str(relation.label)}` : "";
        const cardinality = relation.cardinality ? ` { technology '${relation.cardinality}' }` : "";
        lines.push(`      -[${relation.type}]-> ${termRef(relation.target, term)}${title}${cardinality}`);
      }
      lines.push("    }");
    }
  }
  lines.push("  }", "}");
  // The blank line after `extend … {` reads badly: drop it.
  write(`${context.id}/${context.id}.c4`, lines.filter((l, i) => !(l === "" && lines[i - 1]?.startsWith("  extend "))));
}

// --- The Context Map -----------------------------------------------------------------------

{
  const lines = [
    `// The Context Map of ${model.name}: its Bounded Contexts, the external systems around them and`,
    "// the relationships between them. The terms of each context are in <context>/<context>.c4.",
    "",
    "model {",
  ];
  for (const context of model.contexts) {
    lines.push(`  ${context.id} = context ${str(context.name)} { #${context.role}; descriptionFile ./${context.id}/GLOSSARY.md }`);
  }
  for (const system of model.externalSystems) {
    lines.push("", `  ${system.id} = external ${str(system.name)} {`, ...markdown("description", system.summary, 4), "  }");
  }
  for (const r of model.contextRelationships) {
    const arrow = SYMMETRIC_PATTERNS.includes(r.pattern) ? `-[${r.pattern}]<->` : `-[${r.pattern}]->`;
    lines.push("", `  ${r.upstream} ${arrow} ${r.downstream} {`, ...markdown("description", r.description, 4), "  }");
  }
  lines.push("}", "", "views {", "  // The landing view. Its title and description are the name and summary of the whole domain.", "  view index {", `    title ${str(model.name)}`, ...markdown("description", model.summary, 4), "    global predicate context-map", "    global style context-roles", "  }", "}");
  write("context-map.c4", lines);
}

// --- Views ---------------------------------------------------------------------------------

{
  const lines = [
    "// Two views per context. `<context>` is the one LikeC4 opens when the context is clicked on the",
    "// Context Map: its terms, and the terms of other contexts they are related to. `<context>-terms`",
    "// shows the terms of the context alone, which is easier to read when a context has many neighbours.",
    "// The views hold no facts of their own: every one follows from the model and could be generated.",
    "",
    "views {",
  ];
  for (const context of model.contexts) {
    // The contexts whose terms are related to this one's, in either direction.
    const neighbours = model.contexts.filter(
      (other) =>
        other.id !== context.id &&
        model.terms.some((t) => t.relations.some((r) => [t.context, termsById.get(r.target).context].sort().join() === [context.id, other.id].sort().join())),
    );
    lines.push(
      `  view ${context.id} of ${context.id} {`,
      `    title ${str(`${context.name} and its neighbours`)}`,
      "    include *",
      ...neighbours.map((n) => `    include ${context.id}.* <-> ${n.id}.*`),
      "    global predicate term-relations",
      "  }",
      "",
      `  view ${context.id}-terms {`,
      `    title ${str(`${context.name}: terms`)}`,
      `    include ${context.id}.*`,
      "  }",
      "",
    );
  }
  lines.pop();
  lines.push("}");
  write("views.c4", lines);
}

console.log(`Wrote ${model.contexts.length} contexts, ${model.terms.length} terms to ${target}`);
