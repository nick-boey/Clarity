// The command line every prototype shares. A prototype's `clarity.mjs` passes its adapter's
// `load` and the directory its model lives in; the commands here work on the Clarity Domain Model only.

import { readdirSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { check, findTerms, index, verbs } from "./model.mjs";
import { contextMapMermaid, contextRelationshipSentence, relationSentence, termCard, termGraphMermaid } from "./render.mjs";

const HELP = `Usage: clarity <command> [options]

  lint [--json]              Check the model. Exits 1 when there are errors.
  contexts                   List the Bounded Contexts and external systems.
  map                        The Context Map, one sentence per relationship.
  terms [context]            List terms, grouped as the context groups them.
  term <name> [-c context]   Everything about one term: definition, relations in and out, mentions.
  sentences [context]        Every relation read back as a sentence, to be confirmed or disputed.
  review                     What needs a person: proposed and deprecated terms, and warnings.
  verbs [verb] [--json]      The verbs the relations use, most used first, to be merged over time.
  mermaid [context|map]      A Mermaid diagram drawn from the model.
  stats                      Sizes: files, lines, terms, relations.
  export                     The whole model as JSON (docs/model.md).
  fidelity [--json]          Compare with the canonical example (prototypes/00-yaml).
  serve [--port 4600]        The local site, reloading when a model file changes.

  --model <dir>              Read the model from another directory (a scratch copy, say).
`;

function walk(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name.startsWith(".")) continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) out.push(...walk(path));
    else out.push(path);
  }
  return out;
}

/**
 * @param {object} options
 * @param {string} options.format   The name of the on-disk format, shown in output.
 * @param {(dir: string) => Promise<{model: object, diagnostics: object[]}>} options.load   The adapter.
 * @param {string} options.modelDir   Where the model's files live.
 * @param {string[]} [options.argv]
 * @param {Record<string, (ctx: object) => Promise<number|void>>} [options.commands]   Extra, format-specific commands.
 */
export async function runCli({ format, load, modelDir, argv = process.argv.slice(2), commands = {} }) {
  const [command, ...rest] = argv;
  const flags = new Set(rest.filter((a) => a.startsWith("--")));
  const option = (name, short) => {
    const i = rest.findIndex((a) => a === `--${name}` || (short && a === `-${short}`));
    return i >= 0 ? rest[i + 1] : undefined;
  };
  const optionValues = new Set([option("port"), option("context", "c"), option("model")].filter(Boolean));
  if (option("model")) modelDir = resolve(option("model"));
  const args = rest.filter((a) => !a.startsWith("-") && !optionValues.has(a));
  const json = flags.has("--json");
  const print = (text = "") => process.stdout.write(`${text}\n`);

  if (!command || command === "help" || command === "--help") {
    print(`${HELP}\nFormat: ${format}\nModel:  ${relative(process.cwd(), modelDir) || "."}`);
    if (Object.keys(commands).length) print(`\nFormat-specific commands: ${Object.keys(commands).join(", ")}`);
    return 0;
  }

  const loadChecked = async () => check(await load(modelDir));

  if (command === "serve") {
    const { serve } = await import("./server.mjs");
    await serve({ format, modelDir, loadModel: loadChecked, port: Number(option("port") ?? process.env.PORT ?? 4600) });
    return undefined; // keeps running
  }

  const { model, diagnostics } = await loadChecked();
  const { contextsById, termsById } = index(model);
  const findContext = (query) => model.contexts.find((c) => c.id === query?.toLowerCase() || c.name.toLowerCase() === query?.toLowerCase());
  const errors = diagnostics.filter((d) => d.severity === "error");
  const location = (d) => (d.file ? `${d.file}${d.line ? `:${d.line}` : ""}` : "");

  if (commands[command]) return (await commands[command]({ model, diagnostics, args, flags, argv: rest, modelDir, print })) ?? 0;

  switch (command) {
    case "lint": {
      if (json) {
        print(JSON.stringify(diagnostics, null, 2));
      } else {
        for (const d of diagnostics) print(`${d.severity.padEnd(7)} ${d.code.padEnd(30)} ${d.message}${location(d) ? `  (${location(d)})` : ""}`);
        const count = (s) => diagnostics.filter((d) => d.severity === s).length;
        print(`\n${count("error")} errors, ${count("warning")} warnings, ${count("info")} notes  [${format}]`);
      }
      return errors.length ? 1 : 0;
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
      for (const c of only ? [only] : model.contexts) {
        print(`# ${c.name}`);
        const terms = model.terms.filter((t) => t.context === c.id);
        for (const group of [...c.groups, null]) {
          const inGroup = terms.filter((t) => (t.group ?? null) === group);
          if (!inGroup.length) continue;
          print(`\n## ${group ?? "(ungrouped)"}`);
          for (const t of inGroup) {
            const mark = t.status === "accepted" ? "" : ` [${t.status}]`;
            print(`- ${t.name}${mark}: ${t.definition.replace(/\*\*/g, "")}`);
          }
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
      const section = (title, items) => {
        if (!items.length) return;
        print(`${title} (${items.length})`);
        for (const item of items) print(`  - ${item}`);
        print();
      };
      const name = (t) => `${t.name} [${contextsById.get(t.context)?.name}]`;
      section("Proposed, awaiting confirmation", model.terms.filter((t) => t.status === "proposed").map((t) => `${name(t)}: ${t.definition.replace(/\*\*/g, "")}`));
      section("Deprecated", model.terms.filter((t) => t.status === "deprecated").map((t) => `${name(t)} -> ${t.replacedBy ?? "no replacement named"}`));
      section("Errors", errors.map((d) => `${d.code}: ${d.message}`));
      section("Warnings", diagnostics.filter((d) => d.severity === "warning").map((d) => `${d.code}: ${d.message}`));
      section("Same name, different contexts", diagnostics.filter((d) => d.code === "shared-name").map((d) => d.message));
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
      const name = (id, text) => termsById.get(id)?.name ?? `${text} (unresolved)`;
      for (const v of list) {
        const where = Object.entries(v.contexts).map(([id, n]) => `${contextsById.get(id)?.name ?? id} ${n}`).join(", ");
        print(`${String(v.uses).padStart(4)}  ${v.verb.padEnd(width)}  ${where}${v.similar.length ? `   (like: ${v.similar.join(", ")})` : ""}`);
        // The rarely used verbs are the ones to question, so their relations are shown in full.
        if (v.uses <= 2 || args.length) {
          for (const r of v.relations) print(`        ${name(r.from)} → ${name(r.target, r.targetText)}${r.source?.file ? `  (${r.source.file}${r.source.line ? `:${r.source.line}` : ""})` : ""}`);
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
      const files = walk(modelDir);
      const { readFileSync } = await import("node:fs");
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
        largestFile: rows.sort((a, b) => b.lines - a.lines)[0],
        contexts: model.contexts.length,
        terms: model.terms.length,
        relations: model.terms.reduce((n, t) => n + t.relations.length, 0),
        contextRelationships: model.contextRelationships.length,
      };
      if (json) print(JSON.stringify(stats, null, 2));
      else for (const [k, v] of Object.entries(stats)) print(`${k.padEnd(22)} ${typeof v === "object" ? `${v.file} (${v.lines} lines)` : v}`);
      return 0;
    }
    case "export": {
      print(JSON.stringify(model, null, 2));
      return 0;
    }
    case "fidelity": {
      const { loadCanonical, compare, compareDiagnostics, CANONICAL_DIR } = await import("./fidelity.mjs");
      const canonical = await loadCanonical();
      const result = compare(canonical, model);
      const { load: loadYaml } = await import("../../prototypes/00-yaml/adapter.mjs");
      const canonicalDiagnostics = check(await loadYaml(CANONICAL_DIR)).diagnostics;
      const findings = compareDiagnostics(canonicalDiagnostics, diagnostics);
      const percent = ((100 * result.matched) / result.fields).toFixed(1);
      if (json) {
        print(JSON.stringify({ ...result, percent: Number(percent), findings }, null, 2));
      } else {
        for (const m of result.mismatches) print(`${m.where} · ${m.field}\n    expected: ${m.expected}\n    actual:   ${m.actual}`);
        for (const k of findings.missing) print(`lint finding lost:     ${k}`);
        for (const k of findings.extra) print(`lint finding invented: ${k}`);
        print(`\nfidelity ${percent}%  (${result.matched} of ${result.fields} fields match the canonical example; ${findings.missing.length} lint findings lost, ${findings.extra.length} invented)  [${format}]`);
      }
      return result.mismatches.length || findings.missing.length || findings.extra.length ? 1 : 0;
    }
    default:
      return fail(`Unknown command "${command}".\n\n${HELP}`);
  }

  function fail(message) {
    process.stderr.write(`${message}\n`);
    return 2;
  }
}

/** For a prototype's bin file: run and exit with the command's code. */
export async function main(options) {
  // Piping into `head` closes stdout early; that is not an error.
  process.stdout.on("error", (error) => {
    if (error.code === "EPIPE") process.exit(0);
    throw error;
  });
  try {
    const code = await runCli(options);
    if (code !== undefined) process.exitCode = code;
  } catch (error) {
    process.stderr.write(`${error.stack ?? error}\n`);
    process.exitCode = 2;
  }
}
