#!/usr/bin/env node
// Writes model/ from the canonical model: the migration path into this format.
//
//   node generate.mjs            rewrite model/
//   node generate.mjs <dir>      write somewhere else (the tests use this)

import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadCanonical } from "../../core/src/fidelity.mjs";
import { SYMMETRIC_PATTERNS } from "../../core/src/model.mjs";
import { ARROWS, className, mapDiagram } from "./adapter.mjs";

const ARROW_OF = Object.fromEntries(Object.entries(ARROWS).map(([arrow, type]) => [type, arrow]));

// The key to the arrows. It is documentation, not model: the adapter does not read it.
const KEY = [
  "## Reading the diagrams",
  "",
  "Each context's glossary draws, under every group heading, the relations of the terms defined there.",
  "One arrow is one relation, and it starts at the term that declares it.",
  "",
  "- `A --|> B`, a solid line with a hollow triangle: A is a kind of B.",
  "- `A *-- B`, a solid line with a filled diamond at A: A has B, as a whole has a part.",
  "- `A --> B`, a solid line with an open arrow: A refers to B without owning it.",
  "- `A ..|> B`, a dashed line with a hollow triangle: A is a state of B.",
  "- `A ..> B`, a dashed line with an open arrow: A produces B.",
  "",
  "A number at the arrow's head says how many (`1`, `0..1`, `0..*`, `1..*`), and words on the arrow replace the default verb.",
  "A box named `context/Term` is a term of another context, defined in that context's glossary.",
  "",
  "```mermaid",
  "%% illustration",
  "classDiagram",
  "  direction LR",
  "  Kind --|> General : is a kind of",
  "  Whole *-- \"1..*\" Part : has",
  "  Referrer --> \"1\" Referred : refers to",
  "  State ..|> Thing : is a state of",
  "  Action ..> Result : produces",
  "```",
];
const SHORT_KEY = [
  "One arrow is one relation, starting at the term that declares it:",
  "`--|>` is a kind of, `*--` has, `-->` refers to, `..|>` is a state of, `..>` produces.",
  "A box named `context/Term` is a term of another context.",
  "The full key is in [GLOSSARY-MAP.md](../GLOSSARY-MAP.md#reading-the-diagrams).",
];

/** One sentence per line, so that a change to one sentence is a one-line diff. */
const sentences = (text) => text.replace(/\s+/g, " ").trim().replace(/([.?!]) (?=[A-Z*])/g, "$1\n");

/** The text of every file of the model, keyed by path relative to the model directory. */
export function generate(model) {
  const files = new Map();
  const termsById = new Map(model.terms.map((t) => [t.id, t]));
  const contextName = (id) => model.contexts.find((c) => c.id === id)?.name ?? model.externalSystems.find((s) => s.id === id)?.name ?? id;

  // The map: lists are the source of truth, the diagram is drawn from them.
  const map = [`# ${model.name}`, "", sentences(model.summary), ""];
  map.push("## Contexts", "");
  for (const c of model.contexts) map.push(`- [${c.name}](${c.id}/GLOSSARY.md) \`${c.id}\` (${c.role})`);
  map.push("", "## External systems", "");
  for (const s of model.externalSystems) map.push(`- **${s.name}** \`${s.id}\` — ${s.summary}`);
  map.push("", "## Map", "", "```mermaid", mapDiagram(model), "```", "");
  map.push("A box is a Bounded Context and a rounded box is an external system.", "An arrow runs from the upstream end to the downstream end and names the pattern; what crosses each boundary is listed below.", "");
  map.push("## Relationships", "");
  for (const r of model.contextRelationships) {
    const arrow = SYMMETRIC_PATTERNS.includes(r.pattern) ? "↔" : "→";
    map.push(`- **${contextName(r.upstream)} ${arrow} ${contextName(r.downstream)}** (${r.pattern}): ${r.description}`);
  }
  map.push("", ...KEY);
  files.set("GLOSSARY-MAP.md", `${map.join("\n")}\n`);

  for (const context of model.contexts) {
    const terms = model.terms.filter((t) => t.context === context.id);
    const out = [`# ${context.name}`, "", sentences(context.summary), "", "## Language"];
    const nameOf = (target) => className(target.context === context.id ? target.name : `${target.context}/${target.name}`);

    for (const group of context.groups) {
      const inGroup = terms.filter((t) => t.group === group);
      out.push("", `### ${group}`);

      // The diagram: every relation whose source term is defined under this heading.
      const relations = [];
      const drawn = new Set();
      for (const term of inGroup) {
        for (const r of term.relations) {
          const target = termsById.get(r.target);
          drawn.add(term.id).add(target.id);
          const cardinality = r.cardinality ? ` "${r.cardinality}"` : "";
          const label = r.label ? ` : ${r.label}` : "";
          relations.push(`  ${className(term.name)} ${ARROW_OF[r.type]}${cardinality} ${nameOf(target)}${label}`);
        }
      }
      if (relations.length) {
        // A live term of the group that no relation here touches is still shown, as a box on its own.
        const alone = inGroup.filter((t) => !drawn.has(t.id) && t.status !== "deprecated").map((t) => `  class ${className(t.name)}`);
        // Left to right reads like a sentence. Where most arrows say "is a kind of" or "is a state of",
        // bottom to top puts the general term above its kinds, as such diagrams are usually drawn.
        const upward = inGroup.flatMap((t) => t.relations).filter((r) => r.type === "is-a" || r.type === "state-of").length;
        const direction = upward * 2 > relations.length ? "BT" : "LR";
        out.push("", "```mermaid", "classDiagram", `  direction ${direction}`, ...alone, ...relations, "```");
      }

      for (const term of inGroup) {
        out.push("", `**${term.name}**: ${sentences(term.definition)}`);
        if (term.avoid.length) out.push(`_Avoid_: ${term.avoid.join(", ")}`);
        if (term.kind !== "concept") out.push(`_Kind_: ${term.kind}`);
        if (term.status !== "accepted") out.push(`_Status_: ${term.status}`);
        if (term.replacedBy) {
          const target = termsById.get(term.replacedBy);
          out.push(`_Replaced by_: ${target.context === context.id ? target.name : `${target.context}/${target.name}`}`);
        }
      }
    }
    out.push("", "## Reading the diagrams", "", ...SHORT_KEY);
    files.set(`${context.id}/GLOSSARY.md`, `${out.join("\n")}\n`);
  }
  return files;
}

export async function write(dir) {
  const files = generate(await loadCanonical());
  rmSync(dir, { recursive: true, force: true });
  for (const [path, text] of files) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
  return files;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dir = process.argv[2] ?? fileURLToPath(new URL("./model/", import.meta.url));
  const files = await write(dir);
  process.stdout.write(`Wrote ${files.size} files to ${dir}\n`);
}
