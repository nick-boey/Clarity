// The third Check: the Architecture Model fits the Module Map above it and the C4 levels. It is
// compared with the code only through the Module Map, so a change is made once, at the highest
// place it belongs: the domain, then the Modules, then the Architecture Model.

import { lineage } from "@clarity/architecture";
import type { Architecture, Element, Level } from "@clarity/architecture";
import { readLikeC4 } from "@clarity/architecture/likec4";
import { MODULE_MAP_FILE } from "@clarity/architecture/module-map";
import type { Module, SurveyedModule } from "@clarity/architecture/module-map";
import type { Finding } from "@clarity/model";
import type { CheckAdapter, CheckInput } from "./checks.ts";
import { surveyModules } from "./module-survey.ts";

export const ARCHITECTURE = "architecture";

/** The Architecture Model set beside the Module Map. */
export interface ArchitectureSurvey {
  /** Null when there is none, or it could not be read. */
  architecture: Architecture | null;
  modules: Module[];
  findings: Finding[];
}

const names = (list: string[], most = 5): string =>
  list.length > most ? `${list.slice(0, most).join(", ")} and ${list.length - most} more` : list.join(", ");

/** What may hold an Element of each Level. Components are often put in groups that are components too. */
const HELD_BY: Record<Level, Level[]> = {
  person: [],
  system: ["system"],
  container: ["system"],
  component: ["system", "container", "component"],
};

/** Read the Architecture Model and the Module Map, and say where the two disagree. */
export async function surveyArchitecture(
  input: Pick<CheckInput, "model" | "dir" | "leftOut" | "options">,
): Promise<ArchitectureSurvey> {
  // LikeC4 runs beside this, so the code is surveyed while it reads.
  const reading = readLikeC4(input.dir);
  const modules = surveyModules(input).modules ?? [];
  const { architecture, findings } = await reading;
  return {
    architecture,
    modules,
    findings: architecture
      ? [...findings, ...misfits(architecture, modules), ...undrawnDependencies(architecture, modules)]
      : findings,
  };
}

/** Where the Architecture Model does not fit the Module Map, or the C4 levels. */
export function misfits({ elements }: Architecture, modules: Module[]): Finding[] {
  const findings: Finding[] = [];
  const byId = new Map(elements.map((e) => [e.id, e]));
  const paths = new Set(modules.map((m) => m.path));
  for (const e of elements)
    for (const path of e.modules)
      if (!paths.has(path))
        findings.push({
          severity: "error",
          code: "unknown-element-module",
          message: `The Element "${e.name}" (${e.id}) names the Module at ${path}, and the Module Map has none there.`,
        });

  const loose: Element[] = [];
  for (const e of elements) {
    if (!e.level) continue;
    // An Element with no Level is a grouping of the team's own, so what holds that is asked instead.
    const holder = lineage(byId, e.id)
      .slice(1)
      .find((h) => h.level);
    if (!holder?.level) continue;
    if (!HELD_BY[e.level].includes(holder.level))
      findings.push({
        severity: "warning",
        code: "misplaced-element",
        message: `The ${e.level} "${e.name}" (${e.id}) lies in the ${holder.level} "${holder.name}".`,
      });
    else if (e.level === "component" && holder.level === "system") loose.push(e);
  }
  if (loose.length)
    findings.push({
      severity: "info",
      code: "component-without-container",
      message: `${loose.length === 1 ? "One component lies" : `${loose.length} components lie`} straight in a system, so nothing says what runs ${loose.length === 1 ? "it" : "them"}: ${names(loose.map((e) => e.id))}.`,
    });

  const drawn = new Set(elements.flatMap((e) => e.modules));
  const missing = modules.filter((m) => !drawn.has(m.path));
  if (missing.length)
    findings.push({
      severity: "info",
      code: "module-without-element",
      message: `No Element of the Architecture Model names ${missing.length === 1 ? "this Module" : `these ${missing.length} Modules`}: ${names(missing.map((m) => m.name))}.`,
      file: MODULE_MAP_FILE,
    });
  return findings;
}

/** Where one Module refers to another, and no Connection runs between what the two are built into. */
export function undrawnDependencies({ elements, connections }: Architecture, modules: SurveyedModule[]): Finding[] {
  const byId = new Map(elements.map((e) => [e.id, e]));
  const reach = (id: string): Set<string> => new Set(lineage(byId, id).map((e) => e.id));
  const ends = connections.map((c) => ({ fromId: c.from, toId: c.to, from: reach(c.from), to: reach(c.to) }));
  /** A Connection may be drawn from the Element, from something in it or from something that holds it. */
  const connected = (a: string, b: string): boolean => {
    const [above, below] = [reach(a), reach(b)];
    // What holds both says nothing about how the two are connected.
    const apart = (id: string): boolean => !(above.has(id) && below.has(id));
    return ends.some(
      (c) =>
        (c.from.has(a) || (above.has(c.fromId) && apart(c.fromId))) &&
        (c.to.has(b) || (below.has(c.toId) && apart(c.toId))),
    );
  };
  return modules.flatMap((m) =>
    m.dependencies.flatMap(({ on, references }): Finding[] => {
      const from = elements.filter((e) => e.modules.includes(m.path));
      const to = elements.filter((e) => e.modules.includes(on));
      if (!from.length || !to.length) return [];
      // One Element may be built from both, or hold the other.
      const joined = from.some((a) => to.some((b) => reach(a.id).has(b.id) || reach(b.id).has(a.id)));
      if (joined || from.some((a) => to.some((b) => connected(a.id, b.id)))) return [];
      const target = modules.find((o) => o.path === on)!;
      return [
        {
          severity: "info",
          code: "undrawn-dependency",
          message: `"${m.name}" depends on "${target.name}", and the Architecture Model has no Connection from ${names(from.map((e) => e.id))} to ${names(to.map((e) => e.id))}.`,
          ...references[0],
        },
      ];
    }),
  );
}

/** The Check Adapter for the third Check, for an Architecture Model written in LikeC4. */
export const architecture: CheckAdapter = {
  check: ARCHITECTURE,
  summary: "The Architecture Model fits the Module Map and the C4 levels.",
  run: async (input) => (await surveyArchitecture(input)).findings,
};
