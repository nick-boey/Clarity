// The two commands only this format has.
//
//   clarity migrate <GLOSSARY.md | directory>   What an existing standard-format glossary needs before it is
//                                               valid here, and what lint finds once it is read as a model.
//   clarity size                                What the relations cost: each file against the same file with
//                                               the extension's lines taken out, and against the YAML baseline.

import { existsSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { check } from "../../core/src/model.mjs";
import { GLOSSARY_FILE, MAP_FILE, load, loadFile, proseRelationships, singulars, withoutExtension } from "./adapter.mjs";

const FORMAT_CODES = new Set([
  "syntax", "no-language-section", "unknown-annotation", "malformed-relation", "target-not-bold", "duplicate-annotation", "annotation-layout",
  "ungrouped-term", "unknown-context", "redundant-qualifier", "unqualified-target", "replacement-without-deprecation", "prose-relationship",
  "map-missing", "glossary-missing", "glossary-unlisted", "title-mismatch", "summary-mismatch", "duplicate-context", "unknown-map-section",
]);

const measure = (text) => ({ lines: text.split("\n").length - (text.endsWith("\n") ? 1 : 0), bytes: Buffer.byteLength(text) });
const pad = (value, width) => String(value).padStart(width);

export async function size({ model, modelDir, print, flags }) {
  const yamlDir = fileURLToPath(new URL("../00-yaml/model/", import.meta.url));
  const yaml = (name) => (existsSync(join(yamlDir, name)) ? measure(readFileSync(join(yamlDir, name), "utf8")) : null);
  const rows = [];
  for (const context of model.contexts) {
    const file = model.terms.find((t) => t.context === context.id)?.source?.file ?? `${context.id}/${GLOSSARY_FILE}`;
    if (!existsSync(join(modelDir, file))) continue;
    const text = readFileSync(join(modelDir, file), "utf8");
    const terms = model.terms.filter((t) => t.context === context.id);
    rows.push({
      file,
      terms: terms.length,
      relations: terms.reduce((n, t) => n + t.relations.length, 0),
      plain: measure(withoutExtension(text)),
      extended: measure(text),
      yaml: yaml(`${context.id}.yaml`),
    });
  }
  const sum = (pick) => rows.reduce((n, r) => n + (pick(r) ?? 0), 0);
  const total = {
    file: "all glossaries",
    terms: sum((r) => r.terms),
    relations: sum((r) => r.relations),
    plain: { lines: sum((r) => r.plain.lines), bytes: sum((r) => r.plain.bytes) },
    extended: { lines: sum((r) => r.extended.lines), bytes: sum((r) => r.extended.bytes) },
    yaml: rows.every((r) => r.yaml) ? { lines: sum((r) => r.yaml.lines), bytes: sum((r) => r.yaml.bytes) } : null,
  };
  const mapText = existsSync(join(modelDir, MAP_FILE)) ? readFileSync(join(modelDir, MAP_FILE), "utf8") : "";
  const map = { file: MAP_FILE, terms: 0, relations: 0, plain: measure(mapText), extended: measure(mapText), yaml: yaml("domain.yaml") };

  const perTerm = {
    plainBytes: total.plain.bytes / total.terms,
    extendedBytes: total.extended.bytes / total.terms,
    plainLines: total.plain.lines / total.terms,
    extendedLines: total.extended.lines / total.terms,
    relations: total.relations / total.terms,
  };
  if (flags.has("--json")) {
    print(JSON.stringify({ files: rows, total, map, perTerm }, null, 2));
    return 0;
  }

  print("                          terms  rel.    standard only        with relations       grew by      YAML baseline");
  print("                                         lines   bytes        lines   bytes     lines  bytes     lines   bytes");
  const line = (r) => {
    const grewLines = r.plain.lines ? `${Math.round((100 * (r.extended.lines - r.plain.lines)) / r.plain.lines)}%` : "";
    const grewBytes = r.plain.bytes ? `${Math.round((100 * (r.extended.bytes - r.plain.bytes)) / r.plain.bytes)}%` : "";
    return `${r.file.padEnd(26)}${pad(r.terms || "", 5)}${pad(r.relations || "", 6)}${pad(r.plain.lines, 10)}${pad(r.plain.bytes, 8)}${pad(r.extended.lines, 13)}${pad(r.extended.bytes, 8)}${pad(grewLines, 10)}${pad(grewBytes, 7)}${pad(r.yaml?.lines ?? "", 10)}${pad(r.yaml?.bytes ?? "", 8)}`;
  };
  for (const r of rows) print(line(r));
  print(line(total));
  print(line(map));
  print();
  print(`Per term: ${perTerm.plainBytes.toFixed(0)} bytes and ${perTerm.plainLines.toFixed(1)} lines in the standard format; ${perTerm.extendedBytes.toFixed(0)} bytes and ${perTerm.extendedLines.toFixed(1)} lines with relations (${perTerm.relations.toFixed(2)} relations a term).`);
  const added = { Kind: { lines: 0, bytes: 0 }, "Status, Replaced by": { lines: 0, bytes: 0 }, Relations: { lines: 0, bytes: 0 } };
  for (const r of rows) {
    for (const raw of readFileSync(join(modelDir, r.file), "utf8").split("\n")) {
      const m = /^\s{0,3}(?:[-*+]\s+)?_([^_]+)_\s*:/.exec(raw);
      if (!m || m[1].toLowerCase() === "avoid") continue;
      const bucket = added[m[1].toLowerCase() === "kind" ? "Kind" : ["status", "replaced by"].includes(m[1].toLowerCase()) ? "Status, Replaced by" : "Relations"];
      bucket.lines += 1;
      bucket.bytes += Buffer.byteLength(raw) + 1;
    }
  }
  print(`What the extension added: ${Object.entries(added).map(([name, a]) => `${name} ${a.lines} lines, ${a.bytes} bytes`).join("; ")}.`);
  print("At the same density (a token is taken as four bytes):");
  for (const n of [50, 150, 280]) {
    const bytes = Math.round(perTerm.extendedBytes * n);
    const plainBytes = Math.round(perTerm.plainBytes * n);
    print(`  ${pad(n, 3)} terms in one file: about ${Math.round(perTerm.extendedLines * n)} lines, ${(bytes / 1024).toFixed(0)} KB, ${Math.round(bytes / 400) * 100} tokens  (standard only: ${Math.round(perTerm.plainLines * n)} lines, ${(plainBytes / 1024).toFixed(0)} KB)`);
  }
  return 0;
}

export async function migrate({ args, print }) {
  if (!args[0]) {
    process.stderr.write("Which glossary? clarity migrate <path/to/GLOSSARY.md | directory of glossaries>\n");
    return 2;
  }
  const path = resolve(args[0]);
  if (!existsSync(path)) {
    process.stderr.write(`No such file or directory: ${args[0]}\n`);
    return 2;
  }
  const isDirectory = statSync(path).isDirectory();
  const loaded = isDirectory ? await load(path) : await loadFile(path);
  const raw = structuredClone(loaded.model);
  const { model, diagnostics } = check({ model: loaded.model, diagnostics: loaded.diagnostics });
  const shown = args[0];
  const at = (d) => (d.file ? `${d.file}${d.line ? `:${d.line}` : ""}` : "");

  const relations = model.terms.reduce((n, t) => n + t.relations.length, 0);
  const groups = model.contexts.reduce((n, c) => n + c.groups.length, 0);
  print(`${shown}: ${model.terms.length} terms in ${groups} groups${isDirectory ? `, ${model.contexts.length} ${model.contexts.length === 1 ? "glossary" : "glossaries"}` : ""}, ${relations} relations.`);
  print();

  // 1. Is the file valid as it stands?
  const noMap = diagnostics.filter((d) => d.code === "map-missing");
  const format = diagnostics.filter((d) => FORMAT_CODES.has(d.code) && d.code !== "prose-relationship" && d.code !== "map-missing");
  print("1. To be valid in the extended format");
  if (!format.length) print("   Nothing has to change. The file is read as it stands.");
  for (const d of format) print(`   ${d.severity.padEnd(7)} ${d.code.padEnd(22)} ${d.message}  (${at(d)})`);
  if (noMap.length) {
    print(`   There is no ${MAP_FILE} beside ${model.contexts.length === 1 ? "it" : "them"}. One would begin:`);
    print();
    print("     # Name of the domain");
    print();
    print("     ## Contexts");
    print();
    for (const c of raw.contexts) print(`     - [${c.name}](${loaded.model.terms.find((t) => t.context === c.id)?.source?.file ?? `${c.id}/${GLOSSARY_FILE}`}) \`${c.id}\``);
  } else if (!isDirectory) {
    print(`   Read on its own, with no ${MAP_FILE}: a bold word that is defined in another glossary counts as undefined below.`);
  }
  print();

  // 2. What lint finds in it once it is a model.
  const generic = diagnostics.filter((d) => !FORMAT_CODES.has(d.code));
  const byCode = new Map();
  for (const d of generic) byCode.set(d.code, [...(byCode.get(d.code) ?? []), d]);
  print("2. What lint finds once it is read as a model");
  if (!generic.length) print("   Nothing.");
  for (const [code, found] of byCode) {
    print(`   ${found[0].severity.padEnd(7)} ${code} (${found.length})`);
    for (const d of found.slice(0, 5)) print(`             ${d.message}  (${at(d)})`);
    if (found.length > 5) print(`             … and ${found.length - 5} more: run lint to see them all.`);
  }
  print();

  // 3. What the extension would add.
  print("3. What the extension could now record");
  const noKind = raw.terms.filter((t) => !t.kind).length;
  if (noKind) print(`   ${noKind} of ${model.terms.length} terms state no kind, so each reads as a "concept". Add "- _Kind_: entity" (or value, event, action, state, role, policy) where it helps.`);
  const pairs = model.terms.flatMap((t) => t.mentions.filter((m) => m.target).map((m) => ({ from: t, to: model.terms.find((x) => x.id === m.target) })));
  const stated = (a, b) => a.relations.some((r) => r.target === b.id) || b.relations.some((r) => r.target === a.id);
  const unstated = pairs.filter((p) => !stated(p.from, p.to));
  print(`   Definitions mention other terms ${pairs.length} times. ${unstated.length} of those pairs have no relation line: each is a relation waiting to be confirmed or dismissed.`);
  const counts = new Map();
  for (const p of unstated) counts.set(p.from.name, [...(counts.get(p.from.name) ?? []), p.to.name]);
  for (const [name, targets] of [...counts].sort((a, b) => b[1].length - a[1].length).slice(0, 5)) print(`     ${name} mentions ${targets.join(", ")}`);

  const sentences = [];
  if (!isDirectory) {
    const own = model.terms;
    const termName = (text) => {
      for (const form of singulars(text)) {
        const found = own.find((t) => t.name.toLowerCase() === form.trim().toLowerCase());
        if (found) return found.name;
      }
      return null;
    };
    sentences.push(...proseRelationships(loaded.sections, termName));
  }
  const prose = diagnostics.filter((d) => d.code === "prose-relationship" && d.severity === "warning");
  if (sentences.length) {
    print();
    print(`   "## Relationships" holds ${sentences.length} sentences that join two terms. As relation lines they might read (check each: the key is a guess):`);
    for (const s of sentences.slice(0, 12)) {
      print(`     line ${s.line}: ${s.sentence}`);
      for (const p of s.pairs) print(`        under **${p.subject}**:  ${p.suggestion}`);
    }
    if (sentences.length > 12) print(`     … and ${sentences.length - 12} more: lint lists each one that no relation line states yet.`);
  } else if (prose.length) {
    print();
    print(`   ${prose.length} sentences under "## Relationships" are stated only in prose; lint lists each with a suggested relation line.`);
  }
  return diagnostics.some((d) => d.severity === "error" && d.code !== "map-missing") ? 1 : 0;
}
