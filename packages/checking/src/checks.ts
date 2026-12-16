// The Port for Checks. A Check tests something outside the model, at first a codebase, against
// the model; a Rule tests the model against itself. The two are kept apart: nothing here is run
// by `check()`, and a Check runs only when the model's files ask for it by name.
//
// A Check Adapter carries out one Check for one programming language or tool. It is given the
// Clarity Domain Model and the Context Scopes, and gives back Findings, each with a file and a line.

import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import type { CheckAsked, ContextScope, Finding, Model, Severity } from "@clarity/model";

/** What a Check Adapter is given. */
export interface CheckInput {
  model: Model;
  /** The model's directory on disk. Every path below is relative to it, with "/" between its parts. */
  dir: string;
  /** The code each context's language applies to. Where two nest, the innermost holds. */
  scopes: ContextScope[];
  /** Paths that are no part of the model and are not to be read. */
  leftOut: string[];
  /** What the model's files say about how to run this Check. The adapter gives each option its meaning. */
  options: Record<string, string>;
}

/** The Port: something that carries out one Check and gives back Findings. */
export interface CheckAdapter {
  /** The name of the Check it carries out, as the model's files ask for it. Several adapters may carry out one Check. */
  check: string;
  /** One line that says what the Check tests. */
  summary: string;
  run: (input: CheckInput) => Promise<Finding[]> | Finding[];
}

export interface ChecksRun {
  /** The names of the Checks that were asked for and run. */
  ran: string[];
  /** The worst first, each with where it applies. */
  findings: Finding[];
}

export interface RunChecksOptions {
  model: Model;
  /** The model's directory on disk. */
  dir: string;
  /** The Checks the model's files ask for. */
  asked: CheckAsked[];
  scopes: ContextScope[];
  leftOut?: string[];
  /** The Check Adapters there are to choose from. */
  adapters: CheckAdapter[];
}

const SEVERITY_ORDER: Record<Severity, number> = { error: 0, warning: 1, info: 2 };

/** Run every Check the model's files ask for. A name that no Check Adapter answers to is an Error. */
export async function runChecks({
  model,
  dir,
  asked,
  scopes,
  leftOut = [],
  adapters,
}: RunChecksOptions): Promise<ChecksRun> {
  const findings: Finding[] = [];
  const ran: string[] = [];
  for (const { check, options, source } of asked) {
    const answering = adapters.filter((adapter) => adapter.check === check);
    if (!answering.length) {
      const known = [...new Set(adapters.map((adapter) => adapter.check))];
      findings.push({
        severity: "error",
        code: "unknown-check",
        message: `The model asks for the Check "${check}", and there is no such Check. ${known.length ? `The Checks are: ${known.join(", ")}.` : "No Check is built in."}`,
        ...(source?.file ? { file: source.file } : {}),
        ...(source?.line ? { line: source.line } : {}),
      });
      continue;
    }
    ran.push(check);
    for (const adapter of answering) findings.push(...(await adapter.run({ model, dir, scopes, leftOut, options })));
  }
  findings.sort(
    (a, b) =>
      SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] ||
      (a.file ?? "").localeCompare(b.file ?? "") ||
      (a.line ?? 0) - (b.line ?? 0),
  );
  return { ran, findings };
}

/** The context whose language a path is held to: that of the innermost Context Scope it lies in, or null. */
export function scopeOf(scopes: ContextScope[], path: string): string | null {
  let best: ContextScope | null = null;
  for (const scope of scopes) {
    const inside = scope.dir === "" || path === scope.dir || path.startsWith(`${scope.dir}/`);
    if (inside && (!best || scope.dir.length > best.dir.length)) best = scope;
  }
  return best?.context ?? null;
}

/** A file of code, with the context whose language it is held to. */
export interface CodeFile {
  path: string;
  context: string;
  text: string;
}

const MAX_BYTES = 1024 * 1024;

/**
 * The files of code that lie in some Context Scope and have one of the given extensions. Left out
 * are `node_modules`, directories whose names begin with a dot, the paths the model leaves out,
 * files of more than a megabyte and files that are not text.
 */
export function codeFiles({ dir, scopes, leftOut }: CheckInput, extensions: readonly string[]): CodeFile[] {
  const wanted = new Set(extensions.map((e) => e.toLowerCase().replace(/^\./, "")));
  const out = leftOut.map((p) => p.replace(/\/+$/, ""));
  const found: CodeFile[] = [];
  const walk = (at: string, prefix: string): void => {
    for (const name of readdirSync(at).toSorted()) {
      if (name === "node_modules" || name.startsWith(".")) continue;
      const path = `${prefix}${name}`;
      if (out.includes(path)) continue;
      const full = join(at, name);
      const stat = statSync(full, { throwIfNoEntry: false });
      if (!stat) continue;
      if (stat.isDirectory()) {
        walk(full, `${path}/`);
        continue;
      }
      const extension = name.includes(".") ? name.slice(name.lastIndexOf(".") + 1).toLowerCase() : "";
      if (!wanted.has(extension) || stat.size > MAX_BYTES) continue;
      const context = scopeOf(scopes, path);
      if (!context) continue;
      const text = readFileSync(full, "utf8");
      if (text.includes("\0")) continue;
      found.push({ path, context, text });
    }
  };
  walk(dir, "");
  return found;
}
