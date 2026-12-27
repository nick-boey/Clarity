// The Module Map as it is written: MODULE-MAP.md, beside the map of the glossaries. It names
// contexts, and no glossary ever names a Module, so the domain is settled first and the code after.
//
// Nothing here reads a file, so the browser can import the types and a test can hand over a text.

import type { Finding, Model, Source } from "@clarity/model";

export const MODULE_MAP_FILE = "MODULE-MAP.md";

/** What a Module does for the domain it is built for. Only one in the domain role decides what is true. */
export const MODULE_ROLES = ["domain", "contract", "adapter", "client", "host"] as const;
export type ModuleRole = (typeof MODULE_ROLES)[number];

/** A context a Module is built for, or some of its Groups. */
export interface BuiltFor {
  /** The id of the context. */
  context: string;
  /** The Groups named. Empty for the whole context. */
  groups: string[];
}

export interface Module {
  name: string;
  /** Where its code lies, relative to the model's directory. No two Modules have the same one. */
  path: string;
  /** The heading it is listed under: the application it belongs to, or whatever else the team sorts by. */
  heading: string | null;
  role: ModuleRole;
  /** Empty for a Module that only supports others. */
  builtFor: BuiltFor[];
  note: string;
  source: Source;
}

/** A term that types declared in a Module are named for. */
export interface DeclaredTerm {
  /** The id of the term. */
  term: string;
  context: string;
  /** The types named for it, in the order found. */
  types: {
    name: string;
    file: string;
    line: number;
    /** The type is named for the term and nothing more. */ whole: boolean;
  }[];
}

/** One Module's references to another. */
export interface ModuleDependency {
  /** The path of the Module depended on. */
  on: string;
  /** Where each reference is written. */
  references: Source[];
}

/** A Module with what its code shows. */
export interface SurveyedModule extends Module {
  terms: DeclaredTerm[];
  dependencies: ModuleDependency[];
}

/** The Module Map set beside the code. */
export interface ModuleSurvey {
  /** Null when the model has no Module Map. */
  modules: SurveyedModule[] | null;
  findings: Finding[];
}

const same = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase();
const isRole = (text: string): text is ModuleRole => (MODULE_ROLES as readonly string[]).includes(text);

/** "src/a/", "./src/a" and "src/a" are one path. */
const tidy = (path: string): string => path.trim().replace(/^\.\//, "").replace(/\/+$/, "");

/** Take a list of Groups apart. A Group's own name may have a comma in it, so known names are taken first, the longest before the rest. */
function groupsNamed(text: string, known: string[]): { groups: string[]; unknown: string[] } {
  const groups: string[] = [];
  const unknown: string[] = [];
  const longest = known.toSorted((a, b) => b.length - a.length);
  let rest = text.trim();
  while (rest) {
    const group = longest.find((g) => same(rest.slice(0, g.length), g) && /^\s*(,|$)/.test(rest.slice(g.length)));
    const taken = group ?? rest.split(",")[0];
    if (group) groups.push(group);
    else if (taken.trim()) unknown.push(taken.trim());
    rest = rest.slice(taken.length).replace(/^\s*,?\s*/, "");
  }
  return { groups, unknown };
}

/**
 * Read a Module Map. Each Module is one list item:
 *
 *     - [Tool data](src/ToolData) `domain` for **Tools** (Facts, Results), **Projects**: What it does.
 *
 * The role is "domain" unless one is written. With no "for", the Module is built for no context.
 */
export function readModuleMap(text: string, model: Model): { modules: Module[]; findings: Finding[] } {
  const modules: Module[] = [];
  const findings: Finding[] = [];
  let heading: string | null = null;
  let fenced = false;

  text.split(/\r?\n/).forEach((raw, i) => {
    const source = { file: MODULE_MAP_FILE, line: i + 1 };
    const error = (code: string, message: string): void => {
      findings.push({ severity: "error", code, message, ...source });
    };
    if (/^\s*(```|~~~)/.test(raw)) fenced = !fenced;
    if (fenced) return;
    const title = /^##\s+(.*?)\s*$/.exec(raw);
    if (title) heading = title[1];
    const item = /^\s*[-*+]\s+\[([^\]]+)\]\(([^)]+)\)\s*(.*)$/.exec(raw);
    if (!item) return;

    const [, name, link] = item;
    const path = tidy(link);
    let rest = item[3];
    let role: ModuleRole = "domain";
    const written = /^`([^`]*)`\s*/.exec(rest);
    if (written) {
      if (isRole(written[1])) role = written[1];
      else
        error(
          "unknown-module-role",
          `"${name}" has the Module Role "${written[1]}". The roles are: ${MODULE_ROLES.join(", ")}.`,
        );
      rest = rest.slice(written[0].length);
    }

    const builtFor: BuiltFor[] = [];
    if (/^for\s/.test(rest)) {
      rest = rest.slice(3);
      for (let target; (target = /^[\s,]*(?:and\s+)?\*\*([^*]+)\*\*(?:\s+\(([^)]*)\))?/.exec(rest));) {
        rest = rest.slice(target[0].length);
        const [, contextName, groupNames = ""] = target;
        const context = model.contexts.find((c) => same(c.name, contextName) || same(c.id, contextName));
        if (!context) {
          error("unknown-module-context", `"${name}" is built for "${contextName}", which is no Bounded Context.`);
          continue;
        }
        const { groups, unknown } = groupsNamed(groupNames, context.groups);
        for (const group of unknown)
          error(
            "unknown-module-group",
            `"${name}" is built for the Group "${group}", which ${context.name} does not have.`,
          );
        // Without this a Group that is misspelt would claim the whole context.
        if (unknown.length && !groups.length) continue;
        builtFor.push({ context: context.id, groups });
      }
    }
    const note = /^\s*(?::\s*(.*))?$/.exec(rest);
    if (!note)
      error(
        "module-syntax",
        `"${name}" could not be read from "${rest.trim()}". Write: - [Name](path) \`role\` for **Context** (Group), **Other Context**: what it does.`,
      );

    const first = modules.find((m) => m.path === path);
    if (first) {
      error("duplicate-module", `"${name}" and "${first.name}" are the same code, ${path}. List it once.`);
      return;
    }
    modules.push({ name, path, heading, role, builtFor, note: note?.[1] ?? "", source });
  });
  return { modules, findings };
}
