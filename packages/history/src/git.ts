// What History asks of Git, and nothing more: which commits changed the model's files, and what
// those files held at a commit. Commits are taken from Git as they are.

import { execFile } from "node:child_process";
import type { ModelFiles } from "@clarity/model";
import type { Commit } from "./changes.ts";

/** A Git repository, and where the model's directory lies inside it. */
export interface GitRepository {
  /** The top directory of the working tree. */
  root: string;
  /** The model's directory relative to the root: "" at the root, otherwise ending in "/". */
  prefix: string;
  /** Where Git keeps its own files, which is where a History Store is kept by default. */
  gitDir: string;
  /** True when only the newest commits were fetched, so the History starts later than it began. */
  shallow: boolean;
}

const MAX_OUTPUT = 512 * 1024 * 1024;

function run(cwd: string, args: string[], input?: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const child = execFile(
      "git",
      ["-c", "core.quotePath=false", ...args],
      { cwd, maxBuffer: MAX_OUTPUT, encoding: "buffer" },
      (error, stdout, stderr) => {
        if (error) reject(new Error(`git ${args[0]} failed: ${stderr.toString("utf8").trim() || error.message}`));
        else resolve(stdout);
      },
    );
    if (input !== undefined) child.stdin?.end(input);
  });
}

const text = async (cwd: string, args: string[]): Promise<string> => (await run(cwd, args)).toString("utf8");

/** The repository a directory is in, or null when it is in none or Git is not there to ask. */
export async function repositoryAt(dir: string): Promise<GitRepository | null> {
  try {
    const out = await text(dir, [
      "rev-parse",
      "--show-toplevel",
      "--show-prefix",
      "--absolute-git-dir",
      "--is-shallow-repository",
    ]);
    const [root, prefix, gitDir, shallow] = out.split("\n");
    return { root, prefix, gitDir, shallow: shallow === "true" };
  } catch {
    return null;
  }
}

/** The hash of the commit a name stands for, or null when it stands for none. */
export async function commitHash(repository: GitRepository, name: string): Promise<string | null> {
  try {
    return (await text(repository.root, ["rev-parse", "--verify", "--quiet", `${name}^{commit}`])).trim() || null;
  } catch {
    return null;
  }
}

/** The branch that is checked out, or "HEAD" when none is. */
export async function currentBranch(repository: GitRepository): Promise<string> {
  try {
    return (await text(repository.root, ["symbolic-ref", "--short", "--quiet", "HEAD"])).trim() || "HEAD";
  } catch {
    return "HEAD";
  }
}

const FIELD = "\u001f";
const RECORD = "\u001e";
const COMMIT_FORMAT = `%H${FIELD}%an${FIELD}%aI${FIELD}%s`;

function readCommit(line: string): Commit {
  const [hash, author, time, subject] = line.split(FIELD);
  return { hash, author, time, subject };
}

/** One commit, by any name Git knows it by. */
export async function commitAt(repository: GitRepository, name: string): Promise<Commit | null> {
  const hash = await commitHash(repository, name);
  if (!hash) return null;
  const out = await text(repository.root, ["log", "-1", `--format=${COMMIT_FORMAT}`, hash]);
  return readCommit(out.trim());
}

/** A commit of a Mainline, with the paths it changed, relative to the top of the repository. */
export interface CommitChanges {
  commit: Commit;
  changed: string[];
}

/**
 * The commits of a Mainline that changed something below `within`, oldest first, each with the paths
 * it changed: from `tip` back to the first commit, or back to `since` and not including it, taking
 * the first parent at every merge.
 */
export async function mainlineChanges(
  repository: GitRepository,
  tip: string,
  since?: string | null,
  within: string = repository.prefix,
): Promise<CommitChanges[]> {
  const out = await text(repository.root, [
    "log",
    "--first-parent",
    "--diff-merges=first-parent",
    "--no-renames",
    "--name-only",
    "--reverse",
    `--format=${RECORD}${COMMIT_FORMAT}${FIELD}`,
    since ? `${since}..${tip}` : tip,
    "--",
    within || ".",
  ]);
  return out
    .split(RECORD)
    .slice(1)
    .map((record) => {
      const cut = record.lastIndexOf(FIELD);
      const changed = record
        .slice(cut + 1)
        .split("\n")
        .filter(Boolean);
      return { commit: readCommit(record.slice(0, cut)), changed };
    });
}

/**
 * The commits of a Mainline that changed a model file, oldest first: from `tip` back to the first
 * commit, or back to `since` and not including it, taking the first parent at every merge.
 */
export async function mainlineCommits(
  repository: GitRepository,
  tip: string,
  holdsModel: (path: string) => boolean,
  since?: string | null,
): Promise<Commit[]> {
  const inModel = (path: string): boolean =>
    path.startsWith(repository.prefix) && holdsModel(path.slice(repository.prefix.length));
  return (await mainlineChanges(repository, tip, since))
    .filter(({ changed }) => changed.some(inModel))
    .map(({ commit }) => commit);
}

/** The files that one commit holds under another path than an earlier commit did: each new path, and the old one. */
export async function renamedBetween(
  repository: GitRepository,
  older: string,
  newer: string,
): Promise<Map<string, string>> {
  const out = await text(repository.root, ["diff", "--name-status", "-M", "-z", "--diff-filter=R", older, newer]);
  const parts = out.split("\0");
  const renamed = new Map<string, string>();
  for (let i = 0; i + 2 < parts.length; i += 3) renamed.set(parts[i + 2], parts[i + 1]);
  return renamed;
}

/** Whether a commit is on the Mainline that ends at `tip`. */
export async function isOnMainline(repository: GitRepository, commit: string, tip: string): Promise<boolean> {
  try {
    const out = await text(repository.root, ["rev-list", "--first-parent", tip]);
    return out.split("\n").includes(commit);
  } catch {
    return false;
  }
}

/** The commit at which two lines of commits parted, or null when they share none. */
export async function partingCommit(repository: GitRepository, a: string, b: string): Promise<string | null> {
  try {
    return (await text(repository.root, ["merge-base", a, b])).trim() || null;
  } catch {
    return null;
  }
}

/** The texts already read, by the name Git gives their contents, so that an unchanged file is read once. */
const blobs = new Map<string, string>();

/** The model's files as one commit holds them. */
export async function filesAt(
  repository: GitRepository,
  commit: string,
  holdsModel: (path: string) => boolean,
): Promise<ModelFiles> {
  const listing = await text(repository.root, [
    "ls-tree",
    "-r",
    "-z",
    "--full-tree",
    commit,
    ...(repository.prefix ? ["--", repository.prefix] : []),
  ]);
  const held = new Map<string, string>();
  for (const entry of listing.split("\0")) {
    const tab = entry.indexOf("\t");
    if (tab < 0) continue;
    const [, type, blob] = entry.slice(0, tab).split(" ");
    const path = entry.slice(tab + 1).slice(repository.prefix.length);
    if (type === "blob" && holdsModel(path)) held.set(path, blob);
  }

  const wanted = [...new Set(held.values())].filter((blob) => !blobs.has(blob));
  if (wanted.length) {
    const out = await run(repository.root, ["cat-file", "--batch"], `${wanted.join("\n")}\n`);
    let at = 0;
    for (const blob of wanted) {
      const headerEnd = out.indexOf(0x0a, at);
      const size = Number(out.subarray(at, headerEnd).toString("utf8").split(" ")[2]);
      blobs.set(blob, out.subarray(headerEnd + 1, headerEnd + 1 + size).toString("utf8"));
      at = headerEnd + 1 + size + 1;
    }
  }

  const paths = [...held.keys()];
  return {
    paths: () => paths,
    read: (path) => {
      const blob = held.get(path);
      return blob === undefined ? null : (blobs.get(blob) ?? null);
    },
  };
}
