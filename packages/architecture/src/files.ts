// Picks files by pattern. Node has a glob of its own, which is still experimental in the oldest
// version Clarity runs on. The patterns are the usual ones:
//
//   *.md            in the directory itself
//   docs/**/*.md    in docs, at any depth
//   {a,b}.md  ?.md  either word, any one letter
//   ../x.md         from the directory above
//   /docs/*.md      from the root of the repository
//
// A pattern to leave out that has no "/" in it holds for a file of that name wherever it lies.

import { readdirSync } from "node:fs";
import type { Dirent } from "node:fs";
import { join, posix } from "node:path";
import type { Selected } from "./settings.ts";

const parts = (path: string): string[] => path.split("/").filter((part) => part !== "" && part !== ".");

const words = new Map<string, RegExp>();
/** One part of a pattern, such as "*.md", as an expression for the name of a file or a directory. */
function named(part: string): RegExp {
  const known = words.get(part);
  if (known) return known;
  let source = "";
  let open = false;
  for (const letter of part) {
    if (letter === "*") source += ".*";
    else if (letter === "?") source += ".";
    else if (letter === "{" && !open && part.includes("}")) [source, open] = [`${source}(?:`, true];
    else if (letter === "}" && open) [source, open] = [`${source})`, false];
    else if (letter === "," && open) source += "|";
    else source += letter.replace(/[\\^$.*+?()[\]{}|/]/g, "\\$&");
  }
  const made = new RegExp(`^${source}${open ? ")" : ""}$`, "u");
  words.set(part, made);
  return made;
}

/** Where a pattern can stand once "**" has been allowed to stand for no directory at all. */
const standings = (pattern: string[]): string[][] =>
  pattern[0] === "**" && pattern.length > 1 ? [pattern, ...standings(pattern.slice(1))] : [pattern];

/** What is left of the patterns inside the directory `name`. */
const within = (patterns: string[][], name: string): string[][] =>
  patterns
    .flatMap(standings)
    .flatMap((p) => (p[0] === "**" ? [p] : p.length > 1 && named(p[0]).test(name) ? [p.slice(1)] : []));
const takes = (patterns: string[][], name: string): boolean =>
  patterns.flatMap(standings).some((p) => p.length === 1 && (p[0] === "**" || named(p[0]).test(name)));

/** Whether a path fits one of the patterns. */
function fits(patterns: string[], path: string): boolean {
  const steps = parts(path);
  const name = steps.pop() ?? "";
  let left = patterns.filter((p) => p.includes("/")).map(parts);
  for (const step of steps) left = within(left, step);
  return takes(left, name) || patterns.some((p) => !p.includes("/") && named(p).test(name));
}

/**
 * The files the patterns pick, as paths from `root`, in order of name. `from` is the directory the
 * patterns start at. Directories whose names begin with a dot, node_modules and `leftOut` are not entered.
 */
export function pick(root: string, from: string, { include, exclude }: Selected, leftOut: string[] = []): string[] {
  const out = new Set(leftOut.map((p) => p.replace(/\/+$/, "")));
  const starts = new Map<string, string[][]>();
  for (const pattern of include) {
    const steps = parts(pattern);
    let start = pattern.startsWith("/") ? "" : from;
    let outside = false;
    while (steps[0] === "..") {
      steps.shift();
      outside ||= start === "";
      start = start.includes("/") ? posix.dirname(start) : "";
    }
    if (steps.length && !outside) starts.set(start, [...(starts.get(start) ?? []), steps]);
  }
  const found = new Set<string>();
  const walk = (dir: string, patterns: string[][]): void => {
    let entries: Dirent[];
    try {
      entries = readdirSync(join(root, dir), { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const path = dir ? `${dir}/${entry.name}` : entry.name;
      if (out.has(path) || entry.name === "node_modules" || entry.name.startsWith(".")) continue;
      if (entry.isDirectory()) {
        const left = within(patterns, entry.name);
        if (left.length) walk(path, left);
      } else if (entry.isFile() && takes(patterns, entry.name)) found.add(path);
    }
  };
  for (const [start, patterns] of starts) walk(start, patterns);
  // What to leave out is written from the same directory, and "/" again means the root.
  const near = exclude.filter((p) => !p.startsWith("/"));
  const far = exclude.filter((p) => p.startsWith("/"));
  return [...found]
    .filter((path) => !fits(near, posix.relative(from, path)) && !fits(far, path))
    .toSorted((a, b) => a.localeCompare(b, "en", { numeric: true }));
}
