// Reads an Architecture Model written in LikeC4 (https://likec4.dev). LikeC4 reads its own language: this asks the
// LikeC4 that the team has installed for the model as JSON, and puts that into the one form of an
// Architecture Model. Its layout and its drawings are not used.
//
// LikeC4 leaves out a file it cannot read and still ends without an error, so it is asked at the
// same time what is wrong. Otherwise a Diagram could lack a part and nobody would know.

import { execFile } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, sep } from "node:path";
import type { Finding } from "@clarity/model";
import { LEVELS } from "./architecture.ts";
import type { Architecture, Diagram, DiagramKind, Element, Level } from "./architecture.ts";

/** What a LikeC4 project is known by. */
const CONFIG = /^(\.likec4rc|\.?likec4\.config\.(json|js|cjs|mjs|ts|cts|mts))$/;
/** A file that an Architecture Model is written in. */
export const LIKEC4_FILE = /\.(c4|likec4|like-c4)$|(^|\/)(\.likec4rc|\.?likec4\.config\.\w+)$/;

type Text = string | { txt?: string; md?: string } | null | undefined;

interface Node {
  id: string;
  title?: string | null;
  parent?: string | null;
  modelRef?: string;
  kind?: string;
  notation?: string | null;
  technology?: string | null;
  description?: Text;
}

/** The parts of what `likec4 export json` writes that are read here. */
export interface LikeC4Export {
  projectId?: string;
  elements?: Record<
    string,
    {
      id: string;
      title?: string;
      kind: string;
      tags?: string[] | null;
      technology?: string | null;
      description?: Text;
      style?: { shape?: string };
      metadata?: Record<string, string | string[]> | null;
    }
  >;
  relations?: Record<string, { title?: string | null; source: { model: string }; target: { model: string } }>;
  deployments?: { relations?: Record<string, { title?: string | null }> };
  views?: Record<
    string,
    {
      id: string;
      _type: "element" | "dynamic" | "deployment";
      title?: string | null;
      description?: Text;
      /** The Element it looks inside. */
      viewOf?: string;
      nodes: Node[];
      edges: {
        id: string;
        source: string;
        target: string;
        label?: string | null;
        relations?: string[];
        dir?: string;
      }[];
    }
  >;
}

const text = (written: Text): string =>
  (typeof written === "string" ? written : (written?.txt ?? written?.md ?? "")).trim();
const tidy = (path: string): string => path.trim().replace(/^\.\//, "").replace(/\/+$/, "");
const isLevel = (word: string): word is Level => (LEVELS as readonly string[]).includes(word);
const KINDS: Record<string, DiagramKind> = { element: "structure", dynamic: "sequence", deployment: "deployment" };
/** What LikeC4 writes on a line that stands for several relationships. */
const SEVERAL = "[...]";

/** Put what LikeC4 exports into the one form of an Architecture Model. */
export function translateLikeC4(read: LikeC4Export): Architecture {
  const written = read.elements ?? {};
  const elements = Object.values(written).map((e): Element => {
    // LikeC4 leaves the names of the kinds to the team, so the level is what a tag or the kind says.
    const level = [...(e.tags ?? []), e.kind].map((word) => word.toLowerCase()).find(isLevel);
    const module = e.metadata?.module ?? [];
    const holder = e.id.includes(".") ? e.id.slice(0, e.id.lastIndexOf(".")) : null;
    return {
      id: e.id,
      name: e.title || e.id,
      parent: holder !== null && Object.hasOwn(written, holder) ? holder : null,
      level: level ?? (e.style?.shape === "person" ? "person" : null),
      kind: e.kind,
      technology: e.technology ?? "",
      description: text(e.description),
      modules: (Array.isArray(module) ? module : [module]).map(tidy).filter(Boolean),
    };
  });
  const byId = new Map(elements.map((e) => [e.id, e]));
  const relations = { ...read.relations, ...read.deployments?.relations };

  // From the outside in. LikeC4 gives them by file, which says nothing to a reader.
  const depth = (view: { id: string; viewOf?: string }): number =>
    view.id === "index" ? -1 : view.viewOf ? view.viewOf.split(".").length : 0;
  const views = Object.values(read.views ?? {}).toSorted((a, b) => depth(a) - depth(b));
  const diagrams = views.map((view): Diagram => {
    // oxlint-disable-next-line no-underscore-dangle -- LikeC4 names it so.
    const kind = KINDS[view._type] ?? "structure";
    const shown = new Set(view.nodes.map((n) => n.id));
    // The number in "step-10" is its place, and "step-03.2" goes on beside the one before it.
    const edges =
      kind === "sequence"
        ? view.edges.toSorted((a, b) => a.id.localeCompare(b.id, "en", { numeric: true }))
        : view.edges;
    /**
     * LikeC4 marks every Step that runs leftwards as going back, however it is written. It is a
     * reply only where it goes back along a Step that has had none.
     */
    const waiting = new Map<string, number>();
    const isReply = ({ source, target, dir }: (typeof edges)[number]): boolean => {
      const asked = waiting.get(`${target} ${source}`) ?? 0;
      const reply = dir === "back" && asked > 0;
      if (reply) waiting.set(`${target} ${source}`, asked - 1);
      else waiting.set(`${source} ${target}`, (waiting.get(`${source} ${target}`) ?? 0) + 1);
      return reply;
    };
    return {
      id: view.id,
      title: view.title || view.id,
      description: text(view.description),
      kind,
      items: view.nodes.map((n) => {
        const element = n.modelRef ? byId.get(n.modelRef) : undefined;
        return {
          id: n.id,
          name: n.title || element?.name || n.id,
          parent: n.parent && shown.has(n.parent) ? n.parent : null,
          element: element?.id ?? null,
          kind: n.notation || n.technology || element?.level || (n.kind === "instance" ? "" : (n.kind ?? "")),
          description: text(n.description) || element?.description || "",
        };
      }),
      lines: edges.map((e) => {
        const own = e.label && e.label !== SEVERAL ? [e.label] : [];
        const told = (e.relations ?? []).flatMap((id) => relations[id]?.title || []);
        return {
          from: e.source,
          to: e.target,
          labels: own.length ? own : [...new Set(told)],
          ...(kind === "sequence" && isReply(e) ? { reply: true } : {}),
        };
      }),
    };
  });
  return {
    elements,
    connections: Object.values(read.relations ?? {}).map((r) => ({
      from: r.source.model,
      to: r.target.model,
      label: r.title ?? "",
    })),
    diagrams,
  };
}

/** The LikeC4 a team has installed: at the root, in a directory just below it, or in one that holds it. */
function installed(dir: string): string | null {
  const below = readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && !d.name.startsWith(".") && d.name !== "node_modules")
    .map((d) => join(dir, d.name));
  const above: string[] = [];
  for (let at = dirname(dir); at !== above.at(-1); at = dirname(at)) above.push(at);
  for (const place of [dir, ...below, ...above]) {
    const home = join(place, "node_modules/likec4");
    if (!existsSync(join(home, "package.json"))) continue;
    const { bin }: { bin?: string | Record<string, string> } = JSON.parse(
      readFileSync(join(home, "package.json"), "utf8"),
    );
    const path = typeof bin === "string" ? bin : bin?.likec4;
    if (path && existsSync(join(home, path))) return join(home, path);
  }
  return null;
}

/** Run LikeC4 and give what it printed. Without CI it asks the npm registry whether it is out of date. */
function run(bin: string, args: string[], cwd: string): Promise<{ out: string; err: string; failed: boolean }> {
  return new Promise((done) => {
    execFile(
      process.execPath,
      [bin, ...args],
      { cwd, env: { ...process.env, CI: "1", NO_COLOR: "1" }, maxBuffer: 256 * 1024 * 1024, timeout: 120_000 },
      (failure, out, err) => done({ out, err, failed: failure !== null }),
    );
  });
}

export interface ArchitectureRead {
  /** Null when there is none to read, or it could not be read at all. */
  architecture: Architecture | null;
  findings: Finding[];
}

const error = (code: string, message: string): ArchitectureRead => ({
  architecture: null,
  findings: [{ severity: "error", code, message }],
});

/** Read the Architecture Model of the repository in `dir`. */
export async function readLikeC4(dir: string): Promise<ArchitectureRead> {
  const root = realpathSync(dir);
  if (!readdirSync(root).some((name) => CONFIG.test(name)))
    return error(
      "architecture-missing",
      "There is no likec4.config.json beside the map of the glossaries, so there is no Architecture Model to read.",
    );
  const bin = installed(root);
  if (!bin)
    return error(
      "architecture-unreadable",
      "The Architecture Model is written in LikeC4, and LikeC4 is not installed. Install the package likec4 in this repository.",
    );

  const scratch = mkdtempSync(join(tmpdir(), "clarity-likec4-"));
  try {
    const file = join(scratch, "model.json");
    const [exported, validated] = await Promise.all([
      run(bin, ["export", "json", "--skip-layout", "-o", file, root], root),
      run(bin, ["validate", "--json", "--no-layout", root], root),
    ]);
    if (exported.failed || !existsSync(file))
      return error(
        "architecture-unreadable",
        `LikeC4 could not read the Architecture Model. ${(exported.err || exported.out).trim().split("\n").slice(-3).join(" ")}`.trim(),
      );
    const parsed: LikeC4Export | LikeC4Export[] = JSON.parse(readFileSync(file, "utf8"));
    // One export for each LikeC4 project. Where only one has a name, LikeC4 gives it a second time.
    const projects = [parsed]
      .flat()
      .filter(
        (p, i, all) => Object.keys(p.elements ?? {}).length && all.findIndex((o) => o.projectId === p.projectId) === i,
      );
    const parts = projects.map(translateLikeC4);
    const findings = problems(validated, root);
    if (projects.length > 1)
      findings.push({
        severity: "warning",
        code: "several-architectures",
        message: `There are ${projects.length} LikeC4 projects here. Only the largest is shown.`,
      });
    return {
      architecture: parts.toSorted((a, b) => b.elements.length - a.elements.length)[0] ?? {
        elements: [],
        connections: [],
        diagrams: [],
      },
      findings,
    };
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

/** What `likec4 validate --json` found wrong. */
function problems({ out, err, failed }: Awaited<ReturnType<typeof run>>, root: string): Finding[] {
  const unchecked = (): Finding[] => [
    {
      severity: "warning",
      code: "architecture-unchecked",
      message:
        `LikeC4 could not say whether every file of the Architecture Model was read, so parts may be missing. ${err.trim().split("\n").at(-1) ?? ""}`.trim(),
    },
  ];
  let report: { errors?: { message: string; file?: string; line?: number }[] };
  try {
    report = JSON.parse(out.slice(out.indexOf("{")));
  } catch {
    return unchecked();
  }
  if (!Array.isArray(report.errors) || (failed && !report.errors.length)) return unchecked();
  return report.errors.map((e) => ({
    severity: "error",
    code: "architecture-unreadable",
    // LikeC4 goes on to list every token it would have taken. The first line says enough.
    message: `LikeC4 could not read this part of the Architecture Model, and it is missing from every Diagram. ${e.message.split("\n")[0]}`,
    ...(e.file ? { file: relative(root, e.file).split(sep).join("/"), line: (e.line ?? 0) + 1 } : {}),
  }));
}
