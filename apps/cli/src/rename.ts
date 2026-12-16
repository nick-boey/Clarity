// clarity rename: give a term a new name everywhere the model uses it. The Translator's Writer
// works out the new text of each file; this command writes the files and says what was done.

import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { check } from "@clarity/checking";
import type { Finding, Model, ModelFiles, Translator, WrittenLine } from "@clarity/model";

export interface RenameCommandContext {
  translator: Translator;
  modelDir: string;
  /** The model as its files stand now. */
  model: Model;
  /** What is reported of the model as its files stand now. */
  diagnostics: Finding[];
  /** The files the model was read from, relative to its directory. */
  files: string[];
  /** The old name and the new one. */
  args: string[];
  flags: Set<string>;
  option: (name: string, short?: string) => string | undefined;
  print: (text?: string) => void;
}

const SHOWN = 20;
const lower = (text: string): string => text.trim().toLowerCase();

function refuse(message: string): number {
  process.stderr.write(`${message}\n`);
  return 2;
}

/** clarity rename <old> <new> [-c context] [--dry-run] */
export async function renameCommand({
  translator,
  modelDir,
  model,
  diagnostics,
  files,
  args,
  flags,
  option,
  print,
}: RenameCommandContext): Promise<number> {
  const [from, to] = args;
  if (!from || !to || args.length > 2) {
    return refuse(
      'Usage: clarity rename <old name> <new name> [-c context] [--dry-run]\nPut a name of more than one word in quotes: clarity rename "Route plan" Itinerary',
    );
  }
  const writer = translator.writer;
  if (!writer) return refuse(`The Translator for the ${translator.format} has no Writer, so it cannot rename a term.`);

  const contextName = (id: string): string => model.contexts.find((c) => c.id === id)?.name ?? id;
  const wanted = option("context", "c");
  const context = wanted
    ? model.contexts.find((c) => lower(c.id) === lower(wanted) || lower(c.name) === lower(wanted))
    : undefined;
  if (wanted && !context) return refuse(`No context "${wanted}". Try: ${model.contexts.map((c) => c.id).join(", ")}`);
  const found = model.terms.filter((t) => lower(t.name) === lower(from) && (!context || t.context === context.id));
  if (!found.length) return refuse(`No term "${from}"${context ? ` in ${context.name}` : ""}. Nothing was changed.`);
  if (found.length > 1) {
    return refuse(
      `"${from}" is a term in ${found.map((t) => contextName(t.context)).join(" and ")}. Say which with -c <context>. Nothing was changed.`,
    );
  }
  const [term] = found;

  const onDisk: ModelFiles = {
    paths: () => files,
    read: (path) => {
      try {
        return readFileSync(join(modelDir, path), "utf8");
      } catch {
        return null;
      }
    },
  };
  const written = await writer.rename(onDisk, { term: term.id, to });
  if (written.refused) return refuse(`${written.refused} Nothing was changed.`);

  const dry = flags.has("--dry-run");
  if (!dry) for (const [path, text] of Object.entries(written.files)) writeFileSync(join(modelDir, path), text);

  const byFile = (lines: WrittenLine[]): Map<string, WrittenLine[]> => {
    const grouped = new Map<string, WrittenLine[]>();
    for (const line of lines) grouped.set(line.file, [...(grouped.get(line.file) ?? []), line]);
    return grouped;
  };
  print(
    `${dry ? "Would rename" : "Renamed"} "${term.name}" to "${to.trim()}" in ${contextName(term.context)}: ${written.changed.length} ${written.changed.length === 1 ? "line" : "lines"} in ${Object.keys(written.files).length} ${Object.keys(written.files).length === 1 ? "file" : "files"}.`,
  );
  for (const [file, lines] of byFile(written.changed)) {
    print(`\n${file}`);
    for (const line of lines) print(`  ${String(line.line).padStart(4)}  ${line.what}`);
  }
  if (written.leftAlone.length) {
    print(
      `\nLeft alone: ${written.leftAlone.length} ${written.leftAlone.length === 1 ? "line still says" : "lines still say"} "${term.name}" in plain words, where only a person can tell whether the term is meant.`,
    );
    for (const line of written.leftAlone.slice(0, SHOWN))
      print(`  ${line.file}:${line.line}  ${line.what.slice(0, 100)}`);
    if (written.leftAlone.length > SHOWN) print(`  and ${written.leftAlone.length - SHOWN} more`);
  }
  if (dry) return 0;

  // The model is read again, to say whether the rename brought anything new for a person to look at.
  const told = (d: Finding): string => `${d.severity} ${d.code}: ${d.message.replaceAll(to.trim(), term.name)}`;
  const before = new Set(diagnostics.map(told));
  const fresh = check(await translator.load(modelDir)).diagnostics.filter(
    (d) => d.severity !== "info" && !before.has(told(d)),
  );
  if (fresh.length) {
    print(`\nNow reported, and not before:`);
    for (const d of fresh)
      print(
        `  ${d.severity.padEnd(7)} ${d.code}: ${d.message}${d.file ? `  (${d.file}${d.line ? `:${d.line}` : ""})` : ""}`,
      );
  }
  return fresh.some((d) => d.severity === "error") ? 1 : 0;
}
