// The clarity command line. It is given a Translator and the directory a model lives in;
// every command here works on the Clarity Domain Model and never on the files. The one exception
// is init, which asks the Translator for the files that start a model and writes them.

import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, join, relative, resolve } from "node:path";
import { CHECK_ADAPTERS, check, runChecks } from "@clarity/checking";
import type { CheckAdapter } from "@clarity/checking";
import { ORDERS, UNREVIEWED, dependencyOrder, findTerms, index, narrativeOrder, verbs } from "@clarity/model";
import type { Context, Finding, Model, Severity, Term, Translator } from "@clarity/model";
import {
  contextMapMermaid,
  contextRelationshipSentence,
  relationSentence,
  termCard,
  termGraphMermaid,
} from "@clarity/viewing";
// The one package Clarity is published as is the root of this repository, so its version is there.
import manifest from "../../../package.json" with { type: "json" };
import { githubAnnotations } from "./github.ts";
import { comparisonCommand, historyCommand, historyPayload, telling, timelineCommand } from "./history.ts";
import { renameCommand } from "./rename.ts";
import { skillsCommand } from "./skills.ts";

export const HELP = `Usage: clarity <command> [options]

  init [directory]           Start a model: write a map, and a first glossary in the directory.
                             Glossaries already there are listed in the map. Nothing is overwritten.
  lint [--json|--github]     Check the model. Exits 1 when there are errors.
                             --github prints each finding as an annotation for a pull request.
  check [--json]             Run the Checks the model asks for against the code. Exits 1 when there are errors.
  contexts                   List the Bounded Contexts and external systems.
  map                        The Context Map, one sentence per relationship.
  terms [context]            List terms in Narrative Order, grouped as the context groups them.
                             --order dependency lists them from the most primitive to the most advanced.
  term <name> [-c context]   Everything about one term: definition, relations in and out, mentions.
  sentences [context]        Every relation read back as a sentence, to be confirmed or disputed.
  review [context]           What needs a person: unreviewed, proposed and deprecated terms, and warnings,
                             with the Design Warnings held back while a context is under Review.
  verbs [verb] [--json]      The verbs the relations use, most used first, to be merged over time.
  mermaid [context|map]      A Mermaid diagram drawn from the model.
  stats                      Sizes: files, lines, terms, relations.
  export                     The whole model as JSON (docs/model.md).
  history [--changes]        Every commit that changed the model, newest first, and what it changed.
  timeline <name>            How one term has changed, commit by commit, whatever it was called.
  comparison [from] [to]     What differs between two commits, or between a commit and the files now.
  rename <old> <new>         Give a term a new name everywhere the model uses it, and note the old one.
  serve [--port 4600]        Serve the Geographic Map View locally with live reload.
  skills                     The Skills that come with Clarity, for an agent to follow.
  skills show <name>         One Skill in full.
  skills install             Put the Skills into a repository, for its agents to find.
  skills instructions        The standing instructions, for an agent to put in a repository's own file.
  format                     How GLOSSARY.md and GLOSSARY-MAP.md are written: the Glossary Format in full.

  Options go before or after the command.

  --model <dir>              Read the model from this directory, not the current one.
  --branch <name>            history, timeline, serve: follow this branch, not the one checked out.
  --rebuild                  history: forget what was kept and read every commit again.
  --limit <n>                history: show only the newest n commits.
  --base <branch>            comparison: start from where the commit left this branch.
  --dry-run                  init, rename: say what would be written, and write nothing.
  --version                  The version of clarity, and the format versions it reads.
  --help                     This text.
  --repository <dir>         skills install: the repository to install into, not the current directory.
  --dir <dir>                skills install: put the Skills here, not in .agents/skills and .claude/skills.
`;

/** The options that are followed by a value. */
const VALUE_OPTIONS = new Set(["--port", "--context", "-c", "--model", "--branch", "--limit", "--base", "--order"]);

/**
 * Tell the command from its options, wherever each was typed. The command is the first word that
 * is neither an option nor the value of one. `--name=value` is read as `--name value`.
 */
export function splitArgv(argv: string[]): { command: string | undefined; rest: string[]; args: string[] } {
  const words = argv.flatMap((word) => {
    const equals = word.indexOf("=");
    return word.startsWith("--") && equals > 0 ? [word.slice(0, equals), word.slice(equals + 1)] : [word];
  });
  const positional: number[] = [];
  for (let i = 0; i < words.length; i += 1) {
    if (VALUE_OPTIONS.has(words[i])) i += 1;
    else if (!words[i].startsWith("-")) positional.push(i);
  }
  const [at, ...others] = positional;
  return {
    command: at === undefined ? undefined : words[at],
    rest: words.filter((_, i) => i !== at),
    args: others.map((i) => words[i]),
  };
}

/** What a format-specific command is given. */
export interface CommandContext {
  model: Model;
  diagnostics: Finding[];
  /** The words after the command that are neither options nor their values. */
  args: string[];
  /** The options that start with two hyphens, as they were typed. */
  flags: Set<string>;
  /** Everything that was typed but the command, in the order it was typed. */
  argv: string[];
  modelDir: string;
  print: (text?: string) => void;
}

/** A command. The number it gives is the exit code; none is 0. */
export type Command = (context: CommandContext) => Promise<number | void>;

export interface CliOptions {
  /** The Translator of the Authored Format the model is written in. */
  translator: Translator;
  /** Where the model's files live. */
  modelDir: string;
  argv?: string[];
  /** Extra, format-specific commands. */
  commands?: Record<string, Command>;
  /** Further Check Adapters, beside the ones built in. */
  checks?: CheckAdapter[];
}

const print = (text = "") => process.stdout.write(`${text}\n`);
const location = (d: Finding): string => (d.file ? `${d.file}${d.line ? `:${d.line}` : ""}` : "");

function fail(message: string): number {
  process.stderr.write(`${message}\n`);
  return 2;
}

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name.startsWith(".")) continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) out.push(...walk(path));
    else out.push(path);
  }
  return out;
}

/** Run one command. It gives the exit code, or nothing when the command keeps running. */
export async function runCli({
  translator,
  modelDir,
  argv = process.argv.slice(2),
  commands = {},
  checks = [],
}: CliOptions): Promise<number | undefined> {
  const { format, load } = translator;
  const { command, rest, args } = splitArgv(argv);
  const flags = new Set(rest.filter((a) => a.startsWith("--")));
  const option = (name: string, short?: string): string | undefined => {
    const i = rest.findIndex((a) => a === `--${name}` || (short && a === `-${short}`));
    return i >= 0 ? rest[i + 1] : undefined;
  };
  const modelOption = option("model");
  if (modelOption) modelDir = resolve(modelOption);
  const json = flags.has("--json");

  if (flags.has("--version")) {
    print(`clarity ${manifest.version}`);
    if (translator.versions) print(`${format} ${translator.versions.join(", ")}`);
    return 0;
  }

  if (!command || command === "help" || flags.has("--help") || rest.includes("-h")) {
    print(`${HELP}\nFormat: ${format}\nModel:  ${relative(process.cwd(), modelDir) || "."}`);
    if (Object.keys(commands).length) print(`\nFormat-specific commands: ${Object.keys(commands).join(", ")}`);
    return 0;
  }

  // The Skills are Clarity's own and need no model to be read.
  if (command === "skills") return skillsCommand(rest, print);

  // So is the description of the format, which an agent reads before it writes a model.
  if (command === "format") {
    // Beside the built command where Clarity is installed, and in docs/ inside this repository.
    const built = new URL("./glossary-format.md", import.meta.url);
    const whole = readFileSync(
      existsSync(built) ? built : new URL("../../../docs/glossary-format.md", import.meta.url),
      "utf8",
    );
    print(whole.split("\n## Changes from the prototype")[0].trimEnd());
    return 0;
  }

  if (command === "init") {
    if (!translator.start) return fail(`The ${format} has no way to start a model.`);
    if (args.length > 1) return fail("One directory at most: clarity init [directory]");
    const contextDir = args[0] === undefined ? undefined : relative(modelDir, resolve(modelDir, args[0]));
    if (contextDir?.startsWith("..")) return fail(`${args[0]} is not inside ${modelDir}.`);
    // The model is named after its directory until someone gives it a better name.
    const files = translator.start(modelDir, {
      name: basename(modelDir),
      contextDir: contextDir?.split("\\").join("/"),
    });
    if (!files) {
      process.stderr.write("There is already a model here. Nothing was written. Try: clarity lint\n");
      return 1;
    }
    const dryRun = flags.has("--dry-run");
    for (const file of files) {
      if (dryRun) {
        print(`Would write ${file.path}:\n\n${file.text.replace(/^/gm, "    ")}`);
        continue;
      }
      const path = join(modelDir, file.path);
      mkdirSync(dirname(path), { recursive: true });
      // "wx" fails when the file is there, so nothing is ever overwritten.
      writeFileSync(path, file.text, { flag: "wx" });
      print(`Wrote ${file.path}`);
    }
    if (!dryRun) print("\nPut your own words in place of the examples, then run: clarity lint");
    return 0;
  }

  const loadChecked = async (): Promise<{ model: Model; diagnostics: Finding[] }> => check(await load(modelDir));

  if (command === "serve") {
    const { serve } = await import("@clarity/site");
    await serve({
      format,
      modelDir,
      loadModel: loadChecked,
      loadHistory: () => historyPayload({ translator, modelDir, branch: option("branch") }),
      port: Number(option("port") ?? process.env.PORT ?? 4600),
    });
    return undefined; // keeps running
  }

  const read = await load(modelDir);
  const filesRead = read.files ?? null;
  const { model, diagnostics, heldBack } = check(read);
  const { contextsById, termsById } = index(model);
  const findContext = (query: string): Context | undefined =>
    model.contexts.find((c) => c.id === query.toLowerCase() || c.name.toLowerCase() === query.toLowerCase());
  const errors = diagnostics.filter((d) => d.severity === "error");

  const extra = Object.hasOwn(commands, command) ? commands[command] : undefined;
  if (extra) return (await extra({ model, diagnostics, args, flags, argv: rest, modelDir, print })) ?? 0;

  const past = { translator, modelDir, model, args, flags, option, print };
  switch (command) {
    case "history":
      return telling(() => historyCommand(past));
    case "timeline":
      return telling(() => timelineCommand(past));
    case "comparison":
      return telling(() => comparisonCommand(past));
    case "rename":
      return renameCommand({ ...past, diagnostics, files: filesRead ?? [] });
    case "lint": {
      if (json) {
        print(JSON.stringify(diagnostics, null, 2));
      } else {
        // On GitHub each Finding is an annotation, placed from the top of the checked-out repository.
        if (flags.has("--github")) {
          const workspace = process.env.GITHUB_WORKSPACE || process.cwd();
          for (const line of githubAnnotations(diagnostics, { modelDir, workspace })) print(line);
        } else
          for (const d of diagnostics)
            print(
              `${d.severity.padEnd(7)} ${d.code.padEnd(30)} ${d.message}${location(d) ? `  (${location(d)})` : ""}  https://nick-boey.github.io/Clarity/findings/#${d.code}`,
            );
        const count = (s: Severity): number => diagnostics.filter((d) => d.severity === s).length;
        print(`\n${count("error")} errors, ${count("warning")} warnings, ${count("info")} notes  [${format}]`);
      }
      return errors.length ? 1 : 0;
    }
    case "check": {
      const asked = read.checks ?? [];
      const { ran, findings } = await runChecks({
        model,
        dir: modelDir,
        asked,
        scopes: read.scopes ?? [],
        leftOut: read.leftOut,
        adapters: [...CHECK_ADAPTERS, ...checks],
      });
      if (json) {
        print(JSON.stringify(findings, null, 2));
      } else if (!asked.length) {
        print("The model asks for no Check, so none was run.");
        print(`The Checks are: ${[...new Set([...CHECK_ADAPTERS, ...checks].map((a) => a.check))].join(", ")}.`);
      } else {
        for (const d of findings)
          print(`${d.severity.padEnd(7)} ${d.code.padEnd(30)} ${d.message}${location(d) ? `  (${location(d)})` : ""}`);
        const count = (s: Severity): number => findings.filter((d) => d.severity === s).length;
        print(`\n${count("error")} errors, ${count("warning")} warnings, ${count("info")} notes  [${ran.join(", ")}]`);
      }
      return findings.some((d) => d.severity === "error") ? 1 : 0;
    }
    case "contexts": {
      for (const c of model.contexts) {
        const n = model.terms.filter((t) => t.context === c.id).length;
        print(`${c.name}  (${c.id}${c.role ? `, ${c.role}` : ""}, ${n} terms)\n  ${c.summary}\n`);
      }
      if (model.externalSystems.length) print("External systems:");
      for (const s of model.externalSystems) print(`  ${s.name}  (${s.id})\n    ${s.summary}`);
      return 0;
    }
    case "map": {
      for (const r of model.contextRelationships) print(`- ${contextRelationshipSentence(model, r)}`);
      return 0;
    }
    case "terms": {
      const only = args[0] ? findContext(args[0]) : null;
      if (args[0] && !only) return fail(`No context "${args[0]}". Try: ${model.contexts.map((c) => c.id).join(", ")}`);
      const order = option("order") ?? "narrative";
      if (!ORDERS.includes(order)) return fail(`No order "${order}". Try: ${ORDERS.join(", ")}`);
      const line = (t: Term, group: string | null): string => {
        const mark = t.status === "accepted" ? "" : ` [${t.status}]`;
        return `- ${t.name}${group ? ` (${group})` : ""}${mark}: ${t.definition.replace(/\*\*/g, "")}`;
      };
      for (const c of only ? [only] : model.contexts) {
        print(`# ${c.name}`);
        // The Dependency Order runs across the groups, so each term says which group it is in.
        if (order === "dependency") {
          print("\n## Dependency Order");
          for (const t of dependencyOrder(model, { context: c.id })) print(line(t, t.group));
        }
        for (const group of order === "narrative" ? [...c.groups, null] : []) {
          const inGroup = narrativeOrder(model, { context: c.id, group });
          if (!inGroup.length) continue;
          print(`\n## ${group ?? "(ungrouped)"}`);
          for (const t of inGroup) print(line(t, null));
        }
        print();
      }
      return 0;
    }
    case "term": {
      if (!args[0]) return fail("Which term? clarity term <name> [-c context]");
      const found = findTerms(model, args.join(" "), option("context", "c"));
      if (!found.length) return fail(`No term "${args.join(" ")}".`);
      if (json) print(JSON.stringify(found, null, 2));
      else print(found.map((t) => termCard(model, t)).join("\n\n" + "-".repeat(72) + "\n\n"));
      return 0;
    }
    case "sentences": {
      const only = args[0] ? findContext(args[0]) : null;
      for (const c of only ? [only] : model.contexts) {
        print(`# ${c.name}`);
        for (const t of model.terms.filter((x) => x.context === c.id)) {
          for (const r of t.relations) print(`- ${relationSentence(model, t, r)}`);
        }
        print();
      }
      return 0;
    }
    case "review": {
      const only = args[0] ? findContext(args.join(" ")) : null;
      if (args[0] && !only) return fail(`No context "${args.join(" ")}". Try: clarity contexts`);
      const inScope = (context: string | undefined): boolean => !only || context === only.id;
      const terms = model.terms.filter((t) => inScope(t.context));
      const findings = diagnostics.filter(
        (d) => !only || d.context === only.id || termsById.get(d.term ?? "")?.context === only.id,
      );
      const section = (title: string, items: string[]): void => {
        if (!items.length) return;
        print(`${title} (${items.length})`);
        for (const item of items) print(`  - ${item}`);
        print();
      };
      const name = (t: Term): string => `${t.name} [${contextsById.get(t.context)?.name}]`;
      const unreviewed = terms.filter((t) => t.status === UNREVIEWED);
      // Across the whole model there can be hundreds, so they are counted by context until one is asked for.
      if (only)
        section(
          "Unreviewed",
          unreviewed.map((t) => `${t.name}: ${t.definition.replace(/\*\*/g, "")}`),
        );
      else
        section(
          "Unreviewed, by context",
          model.contexts.flatMap((c) => {
            const n = unreviewed.filter((t) => t.context === c.id).length;
            return n ? [`${c.name}: ${n} (clarity review ${c.id})`] : [];
          }),
        );
      section(
        "Proposed, awaiting confirmation",
        terms.filter((t) => t.status === "proposed").map((t) => `${name(t)}: ${t.definition.replace(/\*\*/g, "")}`),
      );
      section(
        "Deprecated",
        terms
          .filter((t) => t.status === "deprecated")
          .map((t) => `${name(t)} -> ${t.replacedBy ?? "no replacement named"}`),
      );
      section(
        "Errors",
        findings.filter((d) => d.severity === "error").map((d) => `${d.code}: ${d.message}`),
      );
      section(
        "Warnings",
        findings.filter((d) => d.severity === "warning").map((d) => `${d.code}: ${d.message}`),
      );
      section(
        "Design Warnings held back while under Review",
        heldBack
          .filter((d) => inScope(d.context))
          .map((d) => `${d.code}: ${d.message}${location(d) ? `  (${location(d)})` : ""}`),
      );
      section(
        "Same name, different contexts",
        findings.filter((d) => d.code === "shared-name").map((d) => d.message),
      );
      return 0;
    }
    case "verbs": {
      const all = verbs(model);
      const list = args.length ? all.filter((v) => v.verb === args.join(" ").toLowerCase()) : all;
      if (args.length && !list.length) return fail(`No relation uses the verb "${args.join(" ")}". Try: clarity verbs`);
      if (json) {
        print(JSON.stringify(list, null, 2));
        return 0;
      }
      if (!args.length) {
        const total = all.reduce((n, v) => n + v.uses, 0);
        const once = all.filter((v) => v.uses === 1).length;
        print(`${all.length} verbs tell ${total} relations; ${once} ${once === 1 ? "is" : "are"} used once.\n`);
      }
      const width = Math.max(0, ...list.map((v) => v.verb.length));
      const name = (id: string | null, text?: string): string =>
        (id === null ? undefined : termsById.get(id)?.name) ?? `${text} (unresolved)`;
      for (const v of list) {
        const where = Object.entries(v.contexts)
          .map(([id, n]) => `${contextsById.get(id)?.name ?? id} ${n}`)
          .join(", ");
        print(
          `${String(v.uses).padStart(4)}  ${v.verb.padEnd(width)}  ${where}${v.similar.length ? `   (like: ${v.similar.join(", ")})` : ""}`,
        );
        // The rarely used verbs are the ones to question, so their relations are shown in full.
        if (v.uses <= 2 || args.length) {
          for (const r of v.relations)
            print(
              `        ${name(r.from)} → ${name(r.target, r.targetText)}${r.source?.file ? `  (${r.source.file}${r.source.line ? `:${r.source.line}` : ""})` : ""}`,
            );
        }
      }
      return 0;
    }
    case "mermaid": {
      if (!args[0] || args[0] === "map") print(contextMapMermaid(model));
      else {
        const c = findContext(args[0]);
        if (!c) return fail(`No context "${args[0]}".`);
        print(termGraphMermaid(model, { context: c.id }));
      }
      return 0;
    }
    case "stats": {
      const files = filesRead ? filesRead.map((f) => join(modelDir, f)) : walk(modelDir);
      let lines = 0;
      let bytes = 0;
      const rows = files.map((f) => {
        const content = readFileSync(f, "utf8");
        const n = content.split("\n").length - (content.endsWith("\n") ? 1 : 0);
        lines += n;
        bytes += Buffer.byteLength(content);
        return { file: relative(modelDir, f), lines: n, bytes: Buffer.byteLength(content) };
      });
      const stats = {
        format,
        files: rows.length,
        lines,
        bytes,
        largestFile: rows.toSorted((a, b) => b.lines - a.lines)[0],
        contexts: model.contexts.length,
        terms: model.terms.length,
        relations: model.terms.reduce((n, t) => n + t.relations.length, 0),
        contextRelationships: model.contextRelationships.length,
      };
      if (json) print(JSON.stringify(stats, null, 2));
      else
        for (const [k, v] of Object.entries(stats))
          print(`${k.padEnd(22)} ${typeof v === "object" ? `${v.file} (${v.lines} lines)` : v}`);
      return 0;
    }
    case "export": {
      print(JSON.stringify(model, null, 2));
      return 0;
    }
    default:
      return fail(`Unknown command "${command}".\n\n${HELP}`);
  }
}

/** For the bin file: run and exit with the command's code. */
export async function main(options: CliOptions): Promise<void> {
  // Piping into `head` closes stdout early; that is not an error.
  process.stdout.on("error", (error: NodeJS.ErrnoException) => {
    if (error.code === "EPIPE") process.exit(0);
    throw error;
  });
  try {
    const code = await runCli(options);
    if (code !== undefined) process.exitCode = code;
  } catch (error) {
    const stack = error instanceof Error ? error.stack : undefined;
    process.stderr.write(`${stack ?? String(error)}\n`);
    process.exitCode = 2;
  }
}
