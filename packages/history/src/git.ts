// What History asks of Git, and nothing more: which commits changed the model's files, and what
// those files held at a commit. Commits are taken from Git as they are.

import { execFile, spawn } from "node:child_process";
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

/** One object as Git keeps it: a file's contents, or the list of what a directory holds. */
interface GitObject {
  /** The name Git gives the object. */
  id: string;
  type: string;
  body: Buffer;
}

/** One `git cat-file --batch` process, asked for one object after another. */
interface Objects {
  /** The object a name stands for, or null when it stands for none. */
  get(name: string): Promise<GitObject | null>;
}

/** Whether something can hold the program open, and be told not to. */
const holdable = (handle: unknown): handle is { ref(): void; unref(): void } =>
  typeof handle === "object" && handle !== null && "ref" in handle && "unref" in handle;

/** How long a Git process is kept with nothing asked of it. */
const IDLE = 1000;
/** The Git process that is open for each repository, by the repository's top directory. */
const opened = new Map<string, Objects>();

/**
 * The Git process that answers for a repository. One is started when there is none, and it is let
 * go when nothing has been asked of it for a second, so a long read starts Git once and not once
 * or twice for each commit. It never keeps the program running by itself.
 */
function objectsOf(root: string): Objects {
  const existing = opened.get(root);
  if (existing) return existing;

  const child = spawn("git", ["cat-file", "--batch"], { cwd: root, stdio: ["pipe", "pipe", "ignore"] });
  let pending: Buffer = Buffer.alloc(0);
  let ended: Error | null = null;
  let wake: (() => void) | null = null;
  let asked = 0;
  let idle: NodeJS.Timeout | null = null;
  const end = (error: Error): void => {
    ended ??= error;
    if (opened.get(root) === objects) opened.delete(root);
    wake?.();
  };
  // While nothing is asked, neither the process nor its pipes hold the program open.
  const hold = (on: boolean): void => {
    for (const handle of [child, child.stdin, child.stdout]) {
      if (!holdable(handle)) continue;
      if (on) handle.ref();
      else handle.unref();
    }
  };
  child.stdout.on("data", (chunk: Buffer) => {
    pending = pending.length ? Buffer.concat([pending, chunk]) : chunk;
    wake?.();
  });
  child.on("error", (error) => end(new Error(`git cat-file failed: ${error.message}`)));
  child.on("close", () => end(new Error("git cat-file failed: it stopped before everything was read.")));
  child.stdin.on("error", (error) => end(new Error(`git cat-file failed: ${error.message}`)));

  /** Wait until `ready` says enough has arrived, and give what it gives. */
  const until = async <T>(ready: () => T | null): Promise<T> => {
    for (;;) {
      const value = ready();
      if (value !== null) return value;
      if (ended) throw ended;
      await new Promise<void>((resolve) => {
        wake = resolve;
      });
      wake = null;
    }
  };
  const one = async (name: string): Promise<GitObject | null> => {
    if (ended) throw ended;
    child.stdin.write(`${name}\n`);
    // "<id> <type> <size>", the contents, and a newline; or the name and why there is no such object.
    const header = await until(() => {
      const at = pending.indexOf(0x0a);
      if (at < 0) return null;
      const line = pending.subarray(0, at).toString("utf8");
      pending = pending.subarray(at + 1);
      return line;
    });
    const [id, type, length] = header.split(" ");
    const size = Number(length);
    if (!/^[0-9a-f]{40,64} [a-z]+ \d+$/.test(header)) return null;
    return until(() => {
      if (pending.length < size + 1) return null;
      const body = pending.subarray(0, size);
      pending = pending.subarray(size + 1);
      return { id, type, body };
    });
  };

  let last: Promise<unknown> = Promise.resolve();
  const objects: Objects = {
    get: (name) => {
      if (idle) clearTimeout(idle);
      idle = null;
      if (asked++ === 0) hold(true);
      const answer = last.then(() => one(name));
      last = answer.catch(() => undefined);
      const done = (): void => {
        if (--asked > 0) return;
        hold(false);
        idle = setTimeout(() => {
          if (opened.get(root) === objects) opened.delete(root);
          child.stdin.end();
        }, IDLE);
        idle.unref();
      };
      void answer.then(done, done);
      return answer;
    },
  };
  hold(false);
  opened.set(root, objects);
  return objects;
}

/** The texts already read, by the name Git gives their contents, so that an unchanged file is read once. */
const blobs = new Map<string, string>();

/** A model file below some directory: its path from the model's directory, and the name Git gives its contents. */
type Held = [path: string, blob: string];

/**
 * The model files below each directory already read, by the name Git gives the directory's listing
 * and where it lies in the model. A directory that a commit did not change has the same name as
 * before, so it is not read again: only what changed between two commits is asked of Git.
 */
const listings = new WeakMap<(path: string) => boolean, Map<string, Promise<Held[]>>>();

/** The model files below one directory, whose listing is `tree` and which lies at `at` in the model. */
function heldBelow(
  objects: Objects,
  holdsModel: (path: string) => boolean,
  tree: GitObject,
  at: string,
): Promise<Held[]> {
  let known = listings.get(holdsModel);
  if (!known) listings.set(holdsModel, (known = new Map()));
  const key = `${tree.id} ${at}`;
  let held = known.get(key);
  if (!held) {
    held = (async () => {
      const found: Held[] = [];
      // A listing is one entry after another: "<mode> <name>", a zero, and the name Git gives the entry, as bytes.
      const { body } = tree;
      const bytes = tree.id.length / 2;
      for (let i = 0; i < body.length;) {
        const space = body.indexOf(0x20, i);
        const zero = body.indexOf(0, space);
        const mode = body.toString("latin1", i, space);
        const path = at + body.toString("utf8", space + 1, zero);
        const id = body.toString("hex", zero + 1, zero + 1 + bytes);
        i = zero + 1 + bytes;
        if (mode === "40000") {
          const below = await objects.get(id);
          if (below?.type === "tree") found.push(...(await heldBelow(objects, holdsModel, below, `${path}/`)));
        } else if (/^1[02]/.test(mode) && holdsModel(path)) {
          // A file is kept as a file or as a link. Anything else, such as another repository, is not one to read.
          found.push([path, id]);
        }
      }
      return found;
    })();
    known.set(key, held);
    // What could not be read is asked for again next time.
    held.catch(() => known.delete(key));
  }
  return held;
}

/**
 * The model's files as one commit holds them. Git is asked through one process that stays open
 * from one commit to the next, and only for the directories and files not read before.
 */
export async function filesAt(
  repository: GitRepository,
  commit: string,
  holdsModel: (path: string) => boolean,
): Promise<ModelFiles> {
  const objects = objectsOf(repository.root);
  const top = await objects.get(repository.prefix ? `${commit}:${repository.prefix.slice(0, -1)}` : `${commit}^{tree}`);
  const held = new Map(top?.type === "tree" ? await heldBelow(objects, holdsModel, top, "") : []);

  for (const blob of new Set(held.values())) {
    if (blobs.has(blob)) continue;
    const contents = await objects.get(blob);
    if (contents) blobs.set(blob, contents.body.toString("utf8"));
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
