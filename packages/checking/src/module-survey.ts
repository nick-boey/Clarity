// The second Check: the code is split into the Modules the Module Map says, along the lines of
// the domain. It takes two things from the code, neither of which needs a compiler:
//
//   the types it declares, whose names say which terms the code is about;
//   the references its projects and packages make, which say what each Module depends on.
//
// Every Finding about how the code is split is a Warning. The names are evidence, not proof.

import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, posix } from "node:path";
import { MODULE_MAP_FILE, readModuleMap } from "@clarity/architecture/module-map";
import type { BuiltFor, DeclaredTerm, Module, ModuleSurvey, SurveyedModule } from "@clarity/architecture/module-map";
import type { Finding, Model, Source, Term } from "@clarity/model";
import { codeOnly, joined, singulars, wordsOf } from "./avoided-words.ts";
import type { CheckAdapter, CheckInput } from "./checks.ts";

export const MODULE_MAP = "module-map";

/** How many terms of a context a Module's types name before it is taken to be about that context. */
export const DEFAULT_LEAST = 3;

const CODE = /\.(ts|tsx|js|jsx|mjs|cjs|cs|fs|java|kt|swift|go|rs|py|php)$/;
const PROJECT = /(^|\/)(package\.json|[^/]+\.(cs|fs|vb)proj)$/;
const SKIPPED_DIRECTORIES = new Set(["node_modules", "obj", "dist"]);
/** Tests and generated code repeat the words of what they test or are made from. */
const NOT_THE_MODULE =
  /(^|\/)(tests?|__tests__|test-?support|fixtures?|generated)\/|\.(tests?|spec|stories|g|d|designer|generated)\.\w+$|\.tests?\.\w+proj$/i;
const TYPE =
  /(?<!\bimport\s)\b(?:class|record|struct|interface|enum|type|trait|protocol)\s+(?:(?:class|struct)\s+)?(\p{Lu}[\p{L}\p{N}_]*)(?![\p{L}\p{N}_]|\s*(?:[,}]|as\b))/gu;
const MAX_BYTES = 1024 * 1024;

/** Every file below the model's directory that could be code or a project, tests left out. */
function filesBelow({ dir, leftOut }: Pick<CheckInput, "dir" | "leftOut">): string[] {
  const out = new Set(leftOut.map((p) => p.replace(/\/+$/, "")));
  const found: string[] = [];
  const walk = (prefix: string): void => {
    for (const entry of readdirSync(join(dir, prefix), { withFileTypes: true })) {
      if (entry.name.startsWith(".") || SKIPPED_DIRECTORIES.has(entry.name)) continue;
      const path = prefix + entry.name;
      if (out.has(path)) continue;
      if (entry.isDirectory()) walk(`${path}/`);
      else if (entry.isFile() && (CODE.test(path) || PROJECT.test(path)) && !NOT_THE_MODULE.test(path))
        found.push(path);
    }
  };
  walk("");
  return found.toSorted();
}

/** The Module a path lies in: the innermost, where one lies inside another. */
function moduleOf<M extends Module>(modules: M[], path: string): M | undefined {
  let best: M | undefined;
  for (const m of modules)
    if ((path === m.path || path.startsWith(`${m.path}/`)) && (!best || m.path.length > best.path.length)) best = m;
  return best;
}

const lineOf = (text: string, at: number): number => text.slice(0, at).split("\n").length;

/** Finds the terms a type is named for. */
function termFinder(model: Model): (type: string) => { term: Term; whole: boolean }[] {
  // Null where several contexts have a term of that name, since the name then does not say which.
  const byName = new Map<string, Term | null>();
  const contexts = new Set(model.contexts.map((c) => c.id));
  for (const term of model.terms) {
    if (term.status === "deprecated" || !contexts.has(term.context)) continue;
    const name = joined(term.name);
    byName.set(name, byName.has(name) ? null : term);
  }
  return (type) => {
    const words = wordsOf(type);
    if (words[0] === "i" && words.length > 1) words.shift(); // an interface, as C# names one
    const spans: { from: number; to: number; term: Term | null; plural: boolean }[] = [];
    for (let from = 0; from < words.length; from++)
      for (let to = from; to < words.length; to++) {
        const written = words.slice(from, to + 1).join("");
        const name = singulars(written).find((form) => byName.has(form));
        if (name !== undefined) spans.push({ from, to, term: byName.get(name)!, plural: name !== written });
      }
    return spans.flatMap((span) => {
      const inLonger = spans.some((o) => o !== span && o.from <= span.from && o.to >= span.to);
      const whole = span.from === 0 && span.to === words.length - 1;
      // One word inside a longer name is too often plain English: "Project" in "ProjectReference".
      if (!span.term || inLonger || !(whole || span.to > span.from)) return [];
      // "ToolFunctions" is something that works on Tool Functions, and not the term itself.
      return [{ term: span.term, whole: whole && !span.plural }];
    });
  };
}

/** The projects and packages a project file refers to, by path or by the name of a package. */
function referencesOf(path: string, text: string): { to: string; line: number }[] {
  if (path.endsWith("package.json")) {
    let manifest: Record<string, unknown>;
    try {
      manifest = JSON.parse(text);
    } catch {
      return [];
    }
    return ["dependencies", "peerDependencies", "optionalDependencies"].flatMap((kind) =>
      Object.keys(manifest?.[kind] ?? {}).map((to) => ({ to, line: lineOf(text, text.indexOf(`"${to}"`)) })),
    );
  }
  const written = text.replace(/<!--[\s\S]*?-->/g, (comment) => comment.replace(/[^\n]/g, " "));
  return [...written.matchAll(/<ProjectReference\s[^>]*?Include="([^"]+)"/g)].map((found) => ({
    to: posix.join(posix.dirname(path), found[1].replaceAll("\\", "/")),
    line: lineOf(written, found.index),
  }));
}

const names = (list: string[], most = 5): string =>
  list.length > most ? `${list.slice(0, most).join(", ")} and ${list.length - most} more` : list.join(", ");
const count = (n: number, one: string): string => `${n} ${one}${n === 1 ? "" : "s"}`;

/** Read the Module Map, set it beside the code, and say where the two, or the domain, disagree. */
export function surveyModules({
  model,
  dir,
  leftOut,
  options,
}: Pick<CheckInput, "model" | "dir" | "leftOut" | "options">): ModuleSurvey {
  const file = join(dir, MODULE_MAP_FILE);
  if (!existsSync(file))
    return {
      modules: null,
      findings: [
        {
          severity: "error",
          code: "module-map-missing",
          message: `There is no ${MODULE_MAP_FILE} beside the map of the glossaries, so there is nothing to compare the code with.`,
        },
      ],
    };
  const read = readModuleMap(readFileSync(file, "utf8"), model);
  const findings: Finding[] = [...read.findings];
  const modules: SurveyedModule[] = read.modules.map((m) => ({ ...m, terms: [], dependencies: [] }));
  const least = Number(options.least) > 0 ? Number(options.least) : DEFAULT_LEAST;
  for (const m of modules)
    if (!existsSync(join(dir, m.path)))
      findings.push({
        severity: "error",
        code: "missing-module-path",
        message: `"${m.name}" is said to lie in ${m.path}, and nothing is there.`,
        ...m.source,
      });

  // What the code shows.
  const termsIn = termFinder(model);
  const outside: string[] = [];
  const packages = new Map<string, string>(); // the name of a package, and where its file is
  const projects: { path: string; text: string; module: SurveyedModule }[] = [];
  for (const path of filesBelow({ dir, leftOut })) {
    const module = moduleOf(modules, path);
    const project = PROJECT.test(path);
    if (!module) {
      if (project && path.includes("/")) outside.push(path);
      continue;
    }
    if (statSync(join(dir, path)).size > MAX_BYTES) continue;
    const text = readFileSync(join(dir, path), "utf8");
    if (project) {
      projects.push({ path, text, module });
      const name = path.endsWith("package.json") ? /"name"\s*:\s*"([^"]+)"/.exec(text)?.[1] : undefined;
      if (name) packages.set(name, path);
      continue;
    }
    const code = codeOnly(text, path.slice(path.lastIndexOf(".") + 1));
    for (const found of code.matchAll(TYPE))
      for (const { term, whole } of termsIn(found[1])) {
        let declared = module.terms.find((t) => t.term === term.id);
        if (!declared) module.terms.push((declared = { term: term.id, context: term.context, types: [] }));
        declared.types.push({ name: found[1], file: path, line: lineOf(code, found.index), whole });
      }
  }
  for (const { path, text, module } of projects)
    for (const { to, line } of referencesOf(path, text)) {
      const target = moduleOf(modules, packages.get(to) ?? to);
      if (!target || target === module) continue;
      let dependency = module.dependencies.find((d) => d.on === target.path);
      if (!dependency) module.dependencies.push((dependency = { on: target.path, references: [] }));
      dependency.references.push({ file: path, line });
    }

  findings.push(...splitFindings(model, modules, least), ...dependencyFindings(model, modules));

  if (outside.length)
    findings.push({
      severity: "info",
      code: "code-outside-modules",
      message: `${count(outside.length, "project")} ${outside.length === 1 ? "lies" : "lie"} in no Module: ${names(outside)}.`,
      file: MODULE_MAP_FILE,
    });
  const built = new Set(modules.flatMap((m) => m.builtFor.map((b) => b.context)));
  const unbuilt = model.contexts.filter((c) => !built.has(c.id));
  if (unbuilt.length)
    findings.push({
      severity: "info",
      code: "context-without-module",
      message: `No Module is built for ${names(unbuilt.map((c) => c.name))}.`,
      file: MODULE_MAP_FILE,
    });
  return { modules, findings };
}

/** Where a Module holds more than one context, or a context lies in more than one Module. */
function splitFindings(model: Model, modules: SurveyedModule[], least: number): Finding[] {
  const findings: Finding[] = [];
  const warn = (code: string, message: string, at: Source, about: { context?: string; term?: string } = {}): void => {
    findings.push({ severity: "warning", code, message, ...at, ...about });
  };
  const contextName = (id: string): string => model.contexts.find((c) => c.id === id)?.name ?? id;
  const termName = (id: string): string => model.terms.find((t) => t.id === id)?.name ?? id;
  /** The context and all it is nested in. A Module built for a context may speak of what is nested there. */
  const lineage = (id: string): string[] => {
    const found: string[] = [];
    for (
      let at: string | undefined = id;
      at && !found.includes(at);
      at = model.contexts.find((c) => c.id === at)?.parent
    )
      found.push(at);
    return found;
  };
  const builtFor = (m: Module, context: string): boolean => {
    const outward = lineage(context);
    return m.builtFor.some((b) => outward.includes(b.context));
  };

  const deciding = modules.filter((m) => m.role === "domain");
  for (const m of deciding) {
    const byContext = new Map<string, DeclaredTerm[]>();
    for (const t of m.terms) byContext.set(t.context, [...(byContext.get(t.context) ?? []), t]);
    const shown = (context: string): string => {
      const terms = byContext.get(context) ?? [];
      return `${count(terms.length, "term")} of ${contextName(context)}${
        terms.length
          ? ` (${names(
              terms.map((t) => termName(t.term)),
              3,
            )})`
          : ""
      }`;
    };
    // A context and one nested in it are one place in the domain.
    const all = [...new Set(m.builtFor.map((b) => b.context))];
    const contexts = all.filter((c) => !all.some((outer) => outer !== c && lineage(c).includes(outer)));
    if (contexts.length > 1)
      warn(
        "mixed-module",
        `"${m.name}" is one Module built for ${contexts.length} Bounded Contexts. Its types are named for ${contexts.map(shown).join(", and ")}.`,
        m.source,
      );
    for (const [context, terms] of byContext)
      if (terms.length >= least && !builtFor(m, context))
        warn(
          "unmapped-context",
          `"${m.name}" is not said to be built for ${contextName(context)}, and its types are named for ${shown(context)}.`,
          terms[0].types[0],
          { context },
        );
  }

  // A context that several Modules decide, unless each has Groups of its own.
  for (const context of model.contexts) {
    const claims = deciding.flatMap((m) =>
      m.builtFor
        .filter((b) => b.context === context.id)
        .map((b): { module: Module; to: BuiltFor } => ({ module: m, to: b })),
    );
    const among = (list: typeof claims): string => names(list.map((c) => c.module.name));
    if (claims.length > 1 && claims.some(({ to }) => !to.groups.length)) {
      warn(
        "split-context",
        `${context.name} is decided in ${claims.length} Modules: ${among(claims)}. Say which Groups each is built for, or bring them together.`,
        claims[0].module.source,
        { context: context.id },
      );
      continue;
    }
    for (const group of context.groups) {
      const sharing = claims.filter(({ to }) => to.groups.includes(group));
      if (sharing.length > 1)
        findings.push({
          severity: "info",
          code: "shared-group",
          message: `"${group}" in ${context.name} is decided in ${sharing.length} Modules: ${among(sharing)}.`,
          ...sharing[0].module.source,
          context: context.id,
        });
    }
  }

  // One term, with a type of exactly that name in several Modules that each decide.
  for (const term of model.terms) {
    const among = deciding.flatMap((m) => {
      const type = m.terms.find((t) => t.term === term.id)?.types.find((t) => t.whole);
      return type ? [{ module: m, type }] : [];
    });
    if (among.length > 1)
      warn(
        "term-in-several-modules",
        `"${term.name}" (${contextName(term.context)}) is declared in ${among.length} Modules that each decide: ${names(among.map(({ module, type }) => `${module.name} (${type.file}:${type.line})`))}.`,
        { file: among[0].type.file, line: among[0].type.line },
        { term: term.id, context: term.context },
      );
  }
  return findings;
}

/** Where one Module depends on another and the Context Map does not say their contexts are related. */
function dependencyFindings(model: Model, modules: SurveyedModule[]): Finding[] {
  const findings: Finding[] = [];
  const contextName = (id: string): string => model.contexts.find((c) => c.id === id)?.name ?? id;
  const needs = (a: string, b: string): boolean =>
    a === b ||
    model.contextRelationships.some(
      (r) => (r.downstream === a && r.upstream === b) || (r.mutual && r.downstream === b && r.upstream === a),
    );
  for (const m of modules) {
    if (m.role === "host") continue; // a host puts the others together, whatever they are about
    for (const { on, references } of m.dependencies) {
      const target = modules.find((o) => o.path === on)!;
      const from = m.builtFor.map((b) => b.context);
      const to = target.builtFor.map((b) => b.context);
      if (!from.length || !to.length || from.some((a) => to.some((b) => needs(a, b)))) continue;
      const turned = to.some((b) => from.some((a) => needs(b, a)));
      findings.push({
        severity: "warning",
        code: "undeclared-dependency",
        message: `"${m.name}" depends on "${target.name}", and the Context Map does not say that ${from.map(contextName).join(" or ")} needs ${to.map(contextName).join(" or ")}${turned ? ": it says the opposite" : ""}.${references.length > 1 ? ` There are ${references.length} references.` : ""}`,
        ...references[0],
        context: from[0],
      });
    }
  }
  return findings;
}

/** The Check Adapter for the second Check, for .NET projects and npm packages. */
export const moduleMap: CheckAdapter = {
  check: MODULE_MAP,
  summary: `The code is split into the Modules that ${MODULE_MAP_FILE} says, along the lines of the domain.`,
  run: (input) => surveyModules(input).findings,
};
