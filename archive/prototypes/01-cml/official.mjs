// The real Context Mapper tooling, used as a second opinion and never at load time.
//
//   cml-validate   run the official parser, linker and validators (through tools/CmlCheck.java)
//                  and compare what the official parser read with what cml.mjs read
//   cml-generate   run Context Mapper's own generators (context map picture, PlantUML, and a
//                  Markdown glossary through a Freemarker template)
//
// Both need Java and the Context Mapper CLI under .tools/ (node tools/install.mjs).

import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { readFiles } from "./adapter.mjs";
import { METACLASS, readRelationship } from "./cml.mjs";

export const VERSION = "6.12.0";
const here = (path) => fileURLToPath(new URL(path, import.meta.url));
export const TOOLS = here("./.tools/");
export const LIB = join(TOOLS, `context-mapper-cli-${VERSION}`, "lib");
const CLASSES = join(TOOLS, "classes");
const SOURCES = here("./tools/");

export const installed = () => existsSync(LIB);
const NOT_INSTALLED = `The Context Mapper tooling is not installed. Run: node tools/install.mjs  (needs Java 11+, downloads 22 MB into .tools/)`;

/** Compile the two small Java harnesses against the CLI's jars when they are missing or stale. */
export function compileHarness() {
  const sources = readdirSync(SOURCES).filter((f) => f.endsWith(".java"));
  const stale = sources.some((f) => {
    const built = join(CLASSES, f.replace(".java", ".class"));
    return !existsSync(built) || statSync(built).mtimeMs < statSync(join(SOURCES, f)).mtimeMs;
  });
  if (!stale) return;
  mkdirSync(CLASSES, { recursive: true });
  execFileSync("javac", ["-nowarn", "-cp", join(LIB, "*"), "-d", CLASSES, ...sources.map((f) => join(SOURCES, f))], { stdio: ["ignore", "ignore", "pipe"] });
}

function java(main, args) {
  const started = performance.now();
  const result = spawnSync("java", ["-cp", `${CLASSES}:${join(LIB, "*")}`, main, ...args], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  return { ...result, wallMs: Math.round(performance.now() - started) };
}

/** What the official parser and validators make of every .cml file in a directory. */
export function runOfficial(dir) {
  compileHarness();
  const files = readdirSync(dir).filter((f) => f.endsWith(".cml")).sort();
  const result = java("CmlCheck", files.map((f) => join(dir, f)));
  const marker = result.stdout.indexOf("---CML-CHECK-JSON---");
  if (result.status !== 0 || marker < 0) throw new Error(`The Context Mapper harness failed:\n${result.stderr.split("\n").filter((l) => !l.startsWith("Picked up")).join("\n")}`);
  return { ...JSON.parse(result.stdout.slice(marker + 20)), wallMs: result.wallMs };
}

const ROLE_PATTERN = { OPEN_HOST_SERVICE: "open-host-service", PUBLISHED_LANGUAGE: "published-language", ANTICORRUPTION_LAYER: "anticorruption-layer", CONFORMIST: "conformist" };

/**
 * Compare the two readings of the same files. Anything listed here means the JavaScript reader
 * has drifted from the real grammar (or the reverse) and one of them reads a different model.
 */
export function crossCheck(mine, official) {
  const differences = [];
  const same = (where, what, a, b) => {
    if ((a ?? null) !== (b ?? null)) differences.push(`${where}: ${what} is ${JSON.stringify(a ?? null)} for the adapter and ${JSON.stringify(b ?? null)} for Context Mapper`);
  };
  const names = (where, what, a, b) => same(where, what, a.join(", "), b.join(", "));

  for (const theirs of official.files) {
    const ours = mine.find((f) => f.file === theirs.file);
    if (!ours) {
      differences.push(`${theirs.file}: not read by the adapter`);
      continue;
    }
    const f = theirs.file;
    names(f, "the Domains", ours.domains.map((d) => d.name), theirs.domains.map((d) => d.name));
    ours.domains.forEach((d, i) => {
      const t = theirs.domains[i];
      if (!t) return;
      same(`${f} Domain ${d.name}`, "domainVisionStatement", d.vision, t.vision);
      names(`${f} Domain ${d.name}`, "the Subdomains", d.subdomains.map((s) => `${s.name}:${s.type ?? "UNDEFINED"}`), t.subdomains.map((s) => `${s.name}:${s.type}`));
    });

    const ourRelationships = ours.maps.flatMap((m) => m.relationships);
    same(f, "the number of relationships", ourRelationships.length, theirs.relationships.length);
    ourRelationships.forEach((rel, i) => {
      const t = theirs.relationships[i];
      if (!t) return;
      const r = readRelationship(rel);
      const kind = r.patterns.includes("customer-supplier") ? "customer-supplier" : r.patterns[0] === "shared-kernel" || r.patterns[0] === "partnership" ? r.patterns[0] : "upstream-downstream";
      const where = `${f}:${rel.line}`;
      same(where, "the kind of relationship", kind, t.kind);
      const symmetric = kind === "shared-kernel" || kind === "partnership";
      same(where, symmetric ? "the first participant" : "upstream", r.upstream, t.upstream);
      same(where, symmetric ? "the second participant" : "downstream", r.downstream, t.downstream);
      names(where, "the roles", r.patterns.filter((p) => !["customer-supplier", "shared-kernel", "partnership"].includes(p)).sort(), t.roles.map((x) => ROLE_PATTERN[x]).sort());
    });
    names(f, "what the map contains", ours.maps.flatMap((m) => m.contains.map((c) => c.name)), theirs.contains);

    names(f, "the Bounded Contexts", ours.contexts.map((c) => c.name), theirs.contexts.map((c) => c.name));
    ours.contexts.forEach((c, i) => {
      const t = theirs.contexts[i];
      if (!t || t.name !== c.name) return;
      const where = `${f} ${c.name}`;
      same(where, "type", c.type ?? "UNDEFINED", t.type);
      same(where, "domainVisionStatement", c.vision, t.vision);
      names(where, "implements", c.implements.map((x) => x.name), t.implements);
      names(where, "the Aggregates", c.aggregates.map((a) => a.name), t.aggregates.map((a) => a.name));
      c.aggregates.forEach((a, j) => {
        const ta = t.aggregates[j];
        if (!ta || ta.name !== a.name) return;
        same(`${where} ${a.name}`, "the string before the Aggregate", a.doc, ta.doc);
        names(`${where} ${a.name}`, "the domain objects", a.objects.map((o) => `${METACLASS[o.construct]} ${o.name}`), ta.objects.map((o) => `${o.construct} ${o.name}`));
        a.objects.forEach((o, k) => {
          const to = ta.objects[k];
          if (!to || to.name !== o.name) return;
          const at = `${f}:${o.line} ${o.name}`;
          same(at, "the definition", o.doc, to.doc);
          same(at, "the hint", o.hint?.value, to.hint);
          same(at, "extends", o.extends?.name, to.extends);
          same(at, "the number of references", o.references.length, to.references.length);
          o.references.forEach((r, n) => {
            const tr = to.references[n];
            if (!tr) return;
            const ref = `${f}:${r.line} ${o.name} -> ${r.type}`;
            same(ref, "the line", r.line, tr.line);
            same(ref, "the name", r.name, tr.name);
            same(ref, "the type", r.type, tr.type);
            same(ref, "the collection", r.collection ?? "None", tr.collection);
            same(ref, "nullable", r.flags.includes("nullable"), tr.nullable);
            same(ref, "required", r.flags.includes("required"), tr.required);
            same(ref, "size", r.settings.size, tr.size);
            same(ref, "the hint", r.settings.hint, tr.hint);
            same(ref, "the label", r.label, tr.label);
          });
        });
      });
    });
  }
  for (const ours of mine) if (!official.files.some((f) => f.file === ours.file)) differences.push(`${ours.file}: not read by Context Mapper`);
  return differences;
}

/** References that Context Mapper links to a different context than the Clarity Domain Model means. */
export function linkedElsewhere(model, official) {
  const out = [];
  const contextName = new Map(model.contexts.map((c) => [c.id, c.name.replace(/ /g, "")]));
  const relationAt = new Map();
  for (const t of model.terms) for (const r of t.relations) if (r.source && r.type !== "is-a") relationAt.set(`${r.source.file}:${r.source.line}`, { term: t, relation: r });
  for (const f of official.files) {
    for (const c of f.contexts) {
      for (const a of c.aggregates) {
        for (const o of a.objects) {
          for (const r of o.references ?? []) {
            const found = relationAt.get(`${f.file}:${r.line}`);
            if (!found?.relation.target || !r.linkedIn) continue;
            const meant = contextName.get(found.relation.target.split("/")[0]);
            if (meant !== r.linkedIn) out.push(`${f.file}:${r.line}  ${o.name} -> ${r.type}: the model means ${meant}'s ${r.type}, Context Mapper links ${r.linkedIn}'s`);
          }
        }
      }
    }
  }
  return out;
}

export async function cmlValidate({ model, modelDir, print, flags }) {
  if (!installed()) {
    print(NOT_INSTALLED);
    return 2;
  }
  const official = runOfficial(modelDir);
  const errors = official.issues.filter((i) => i.severity === "error");
  const warnings = official.issues.filter((i) => i.severity === "warning");
  print(`Context Mapper ${VERSION}: parsed, linked and validated ${official.files.length} files in ${official.ms} ms (${official.wallMs} ms with JVM start-up)`);
  for (const i of errors) print(`  error    ${i.message}  (${i.file}:${i.line})`);
  if (flags.has("--all")) for (const i of warnings) print(`  warning  ${i.message}  (${i.file}:${i.line})`);
  else {
    const groups = new Map();
    for (const i of warnings) {
      const key = i.message.replace(/'[^']*'/g, "'…'");
      groups.set(key, [...(groups.get(key) ?? []), i]);
    }
    for (const [message, list] of groups) print(`  warning  ×${list.length}  ${message}  (${list.slice(0, 3).map((i) => `${i.file}:${i.line}`).join(", ")}${list.length > 3 ? ", …; --all lists them" : ""})`);
  }
  print(`  ${errors.length} errors, ${warnings.length} warnings`);

  const differences = crossCheck(readFiles(modelDir), official);
  print(`\nCross-check of the adapter's reader against the official parser: ${differences.length ? `${differences.length} differences` : "the two read the same"}`);
  for (const d of differences) print(`  ${d}`);

  const elsewhere = linkedElsewhere(model, official);
  if (elsewhere.length) {
    print(`\nLinked differently by Context Mapper (CML refers to a domain object by its bare name and cannot name the context):`);
    for (const e of elsewhere) print(`  ${e}`);
  }
  return errors.length || differences.length ? 1 : 0;
}

export async function cmlGenerate({ modelDir, print, args }) {
  if (!installed()) {
    print(NOT_INSTALLED);
    return 2;
  }
  compileHarness();
  const out = args[0] ?? join(TOOLS, "out");
  mkdirSync(out, { recursive: true });
  const files = readdirSync(modelDir).filter((f) => f.endsWith(".cml")).sort();
  const run = (what, generatorArgs) => {
    const result = java("CmlGenerate", generatorArgs);
    const problem = result.status === 0 ? "" : `  FAILED: ${result.stderr.split("\n").filter((l) => l && !l.startsWith("Picked up"))[0]}`;
    print(`${what.padEnd(46)} ${String(result.wallMs).padStart(5)} ms${problem}`);
  };
  run("context-map  domain.cml (needs Graphviz)", ["context-map", join(modelDir, "domain.cml"), out]);
  for (const f of files) run(`plantuml     ${f}`, ["plantuml", join(modelDir, f), out]);
  for (const f of files.filter((x) => x !== "domain.cml")) run(`generic      ${f} -> ${f.replace(".cml", ".md")}`, ["generic", join(modelDir, f), out, join(SOURCES, "glossary.md.ftl"), f.replace(".cml", ".md")]);
  const made = readdirSync(out);
  print(`\n${made.length} files in ${out}`);
  const count = (ext) => made.filter((f) => f.endsWith(ext)).length;
  print(`  ${count(".png")} png, ${count(".svg")} svg, ${count(".gv")} gv, ${count(".puml")} puml (PlantUML source: rendering it needs PlantUML), ${count(".md")} md`);
  return 0;
}
