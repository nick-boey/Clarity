// clarity upgrade and clarity declare: the two commands, beside rename, that have the Translator's
// Writer change the model's files. The Writer works out the new text of each file; this writes
// the files and says what was done.

import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { check } from "@clarity/checking";
import type { Finding, ModelFiles, Translator, Written, WrittenLine } from "@clarity/model";

export interface WriteCommandContext {
  translator: Translator;
  modelDir: string;
  /** What is reported of the model as its files stand now. */
  diagnostics: Finding[];
  /** The files the model was read from, relative to its directory. */
  files: string[];
  flags: Set<string>;
  print: (text?: string) => void;
}

function refuse(message: string): number {
  process.stderr.write(`${message}\n`);
  return 2;
}

async function write(
  { translator, modelDir, diagnostics, files, flags, print }: WriteCommandContext,
  run: ((files: ModelFiles) => Promise<Written>) | undefined,
  words: { cannot: string; did: string; would: string; nothing: string },
): Promise<number> {
  if (!run) return refuse(`The Translator for the ${translator.format} has no Writer that can ${words.cannot}.`);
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
  const written = await run(onDisk);
  if (written.refused) return refuse(`${written.refused} Nothing was changed.`);
  const paths = Object.keys(written.files);
  if (!paths.length) {
    print(words.nothing);
    return 0;
  }
  const dry = flags.has("--dry-run");
  if (!dry) for (const [path, text] of Object.entries(written.files)) writeFileSync(join(modelDir, path), text);
  print(`${dry ? words.would : words.did}: ${paths.length} ${paths.length === 1 ? "file" : "files"}.`);
  const grouped = new Map<string, WrittenLine[]>();
  for (const line of written.changed) grouped.set(line.file, [...(grouped.get(line.file) ?? []), line]);
  for (const [file, lines] of grouped) {
    print(`\n${file}`);
    for (const line of lines) print(`  ${String(line.line).padStart(4)}  ${line.what}`);
  }
  if (dry) return 0;

  // The model is read again, to say what is reported now and was not before.
  const told = (d: Finding): string => `${d.severity} ${d.code}: ${d.message}`;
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

/** clarity upgrade [--dry-run] */
export const upgradeCommand = (context: WriteCommandContext): Promise<number> =>
  write(context, context.translator.writer?.upgrade, {
    cannot: "upgrade a model",
    did: "Upgraded the model to the newest format version",
    would: "Would upgrade the model to the newest format version",
    nothing: "Nothing to upgrade.",
  });

/** clarity declare [--dry-run] */
export const declareCommand = (context: WriteCommandContext): Promise<number> =>
  write(context, context.translator.writer?.declareOutsideTerms, {
    cannot: "declare Outside Terms",
    did: "Declared the Outside Terms each context uses",
    would: "Would declare the Outside Terms each context uses",
    nothing: "Every context already declares the Outside Terms it uses, and no others.",
  });
