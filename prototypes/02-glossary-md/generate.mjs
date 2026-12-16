#!/usr/bin/env node
// Writes model/ from the canonical model: GLOSSARY-MAP.md and one GLOSSARY.md per context.
// `render` is also how any Clarity Domain Model is put into this format.
//
//   node generate.mjs            write ./model from prototypes/00-yaml
//   node generate.mjs <dir>      write somewhere else

import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { loadCanonical } from "../../core/src/fidelity.mjs";
import { CARDINALITY_WORDS, GLOSSARY_FILE, MAP_FILE, RELATION_KEYS } from "./adapter.mjs";

const KEY_FOR_TYPE = Object.fromEntries(Object.entries(RELATION_KEYS).map(([written, type]) => [type, written.charAt(0).toUpperCase() + written.slice(1)]));
const WORDS_FOR_CARDINALITY = Object.fromEntries(Object.entries(CARDINALITY_WORDS).map(([words, value]) => [value, words]));
const SYMMETRIC = ["shared-kernel", "partnership"];
const oneLine = (text) => String(text ?? "").replace(/\s+/g, " ").trim();

/** `**Voyage** (Voyage Scheduling)`: the brackets only when the target lives in another context. */
function target(model, term, id) {
  const to = model.terms.find((t) => t.id === id);
  const elsewhere = to.context !== term.context ? ` (${model.contexts.find((c) => c.id === to.context).name})` : "";
  return `**${to.name}**${elsewhere}`;
}

function termLines(model, term) {
  const lines = [`**${term.name}**: ${oneLine(term.definition)}`];
  if (term.avoid.length) lines.push(`_Avoid_: ${term.avoid.join(", ")}`);
  if (term.status !== "accepted") lines.push(`- _Status_: ${term.status}`);
  if (term.replacedBy) lines.push(`- _Replaced by_: ${target(model, term, term.replacedBy)}`);
  if (term.kind !== "concept") lines.push(`- _Kind_: ${term.kind}`);
  for (const r of term.relations) {
    const words = [r.label, WORDS_FOR_CARDINALITY[r.cardinality], target(model, term, r.target)].filter(Boolean).join(" ");
    lines.push(`- _${KEY_FOR_TYPE[r.type]}_: ${words}`);
  }
  return lines;
}

/** @returns {Record<string, string>} file path (relative to the model directory) -> contents */
export function render(model) {
  const files = {};
  const endName = (id) => model.contexts.find((c) => c.id === id)?.name ?? model.externalSystems.find((s) => s.id === id)?.name ?? id;

  const map = [`# ${model.name}`, "", oneLine(model.summary), "", "## Contexts", ""];
  for (const c of model.contexts) map.push(`- [${c.name}](${c.id}/${GLOSSARY_FILE}) \`${c.id}\`${c.role ? ` (${c.role})` : ""}`);
  if (model.externalSystems.length) {
    map.push("", "## External systems", "");
    for (const s of model.externalSystems) map.push(`- **${s.name}** \`${s.id}\` — ${oneLine(s.summary)}`);
  }
  if (model.contextRelationships.length) {
    map.push("", "## Relationships", "");
    for (const r of model.contextRelationships) {
      const arrow = SYMMETRIC.includes(r.pattern) ? "↔" : "→";
      map.push(`- **${endName(r.upstream)} ${arrow} ${endName(r.downstream)}** (${r.pattern}): ${oneLine(r.description)}`);
    }
  }
  files[MAP_FILE] = `${map.join("\n")}\n`;

  for (const context of model.contexts) {
    const terms = model.terms.filter((t) => t.context === context.id);
    const out = [`# ${context.name}`, "", oneLine(context.summary), "", "## Language"];
    for (const group of [...context.groups, ...new Set(terms.map((t) => t.group).filter((g) => !context.groups.includes(g)))]) {
      out.push("", `### ${group ?? "Other"}`);
      for (const term of terms.filter((t) => t.group === group)) out.push("", ...termLines(model, term));
    }
    files[`${context.id}/${GLOSSARY_FILE}`] = `${out.join("\n")}\n`;
  }
  return files;
}

export function write(dir, files) {
  rmSync(dir, { recursive: true, force: true });
  for (const [path, contents] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), contents);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const dir = process.argv[2] ?? fileURLToPath(new URL("./model/", import.meta.url));
  const files = render(await loadCanonical());
  write(dir, files);
  for (const [path, contents] of Object.entries(files)) console.log(`${path.padEnd(28)} ${String(contents.split("\n").length - 1).padStart(4)} lines`);
}
