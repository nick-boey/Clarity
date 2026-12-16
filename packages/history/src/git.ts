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

/** A Commit of a Mainline that changed a model file, and what it changed. */
export interface MainlineCommit {
  commit: Commit;
  /**
   * The model files this Commit changed, by path below the model's directory: the name Git gives
   * the new contents, or null where the file is no longer there.
   */
  changed: Map<string, string | null>;
}

/**
 * The commits of a Mainline that changed a model file, oldest first: from `tip` back to the first
 * commit, or back to `since` and not including it, taking the first parent at every merge. Each
 * comes with the files it changed, so that nothing more need be asked of Git about it.
 */
export async function mainlineCommits(
  repository: GitRepository,
  tip: string,
  holdsModel: (path: string) => boolean,
  since?: string | null,
): Promise<MainlineCommit[]> {
  const out = await text(repository.root, [
    "-c",
    "log.showRoot=true",
    "log",
    "--first-parent",
    "--diff-merges=first-parent",
    "--no-renames",
    "--raw",
    "--no-abbrev",
    "-z",
    "--reverse",
    `--format=${RECORD}${COMMIT_FORMAT}${FIELD}`,
    since ? `${since}..${tip}` : tip,
    "--",
    repository.prefix || ".",
  ]);
  const commits: MainlineCommit[] = [];
  for (const record of out.split(RECORD).slice(1)) {
    const cut = record.lastIndexOf(FIELD);
    // Each file changed is two fields: ":<old mode> <new mode> <old blob> <new blob> <letter>", then its path.
    const fields = record.slice(cut + 1).split("\0");
    const changed = new Map<string, string | null>();
    for (let i = 0; i + 1 < fields.length; i++) {
      const about = fields[i].trimStart();
      if (!about.startsWith(":")) continue;
      const [, mode, , blob] = about.split(" ");
      const path = fields[++i];
      if (!path.startsWith(repository.prefix)) continue;
      const below = path.slice(repository.prefix.length);
      // A file is a blob whether it is kept as a file or as a link. Anything else is not one to read.
      if (holdsModel(below)) changed.set(below, /^1[02]/.test(mode) ? blob : null);
    }
    if (changed.size) commits.push({ commit: readCommit(record.slice(0, cut)), changed });
  }
  return commits;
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

/** The model files a commit holds, by path below the model's directory, each with the name Git gives its contents. */
async function heldAt(
  repository: GitRepository,
  commit: string,
  holdsModel: (path: string) => boolean,
): Promise<Map<string, string>> {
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
  return held;
}

const modelFiles = (held: Map<string, string>, texts: Map<string, string>): ModelFiles => {
  const paths = [...held.keys()].toSorted();
  return {
    paths: () => paths,
    read: (path) => {
      const blob = held.get(path);
      return blob === undefined ? null : (texts.get(blob) ?? null);
    },
  };
};

/** The model's files as one commit holds them. */
export async function filesAt(
  repository: GitRepository,
  commit: string,
  holdsModel: (path: string) => boolean,
): Promise<ModelFiles> {
  const held = await heldAt(repository, commit, holdsModel);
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
  return modelFiles(held, blobs);
}

/**
 * Reads the model's files at one commit after another of a Mainline, oldest first. It asks Git
 * for the whole list of files once at most, and after that only for the files each commit
 * changed, through one Git process that stays open until `close`.
 */
export interface MainlineReader {
  /** The model's files as the next commit holds them. Commits are given in the order of the Mainline. */
  filesAt(commit: MainlineCommit): Promise<ModelFiles>;
  /** Let the Git process go. To be called when the reading is over, however it ended. */
  close(): void;
}

/**
 * A reader that starts from the files `since` holds, or from none when the reading starts at the
 * first commit.
 */
export function mainlineReader(
  repository: GitRepository,
  holdsModel: (path: string) => boolean,
  since?: string | null,
): MainlineReader {
  let held: Map<string, string> | null = null;
  // Only the texts of the files held now are kept, so a long history does not fill the memory.
  let texts = new Map<string, string>();
  let contents: ReturnType<typeof openContents> | null = null;
  return {
    filesAt: async ({ changed }) => {
      held = new Map(held ?? (since ? await heldAt(repository, since, holdsModel) : []));
      for (const [path, blob] of changed) {
        if (blob === null) held.delete(path);
        else held.set(path, blob);
      }
      const wanted = [...new Set(held.values())].filter((blob) => !texts.has(blob));
      if (wanted.length) {
        contents ??= openContents(repository.root);
        const read = await contents.read(wanted);
        for (const [blob, content] of read) texts.set(blob, content);
      }
      if (texts.size > 2 * held.size + 16) {
        const still = new Set(held.values());
        texts = new Map([...texts].filter(([blob]) => still.has(blob)));
      }
      return modelFiles(held, texts);
    },
    close: () => contents?.close(),
  };
}

/** One `git cat-file --batch` process, asked for the contents of one object after another. */
function openContents(cwd: string): { read: (blobs: string[]) => Promise<Map<string, string>>; close: () => void } {
  const child = spawn("git", ["cat-file", "--batch"], { cwd, stdio: ["pipe", "pipe", "ignore"] });
  let pending: Buffer = Buffer.alloc(0);
  let ended: Error | null = null;
  let wake: (() => void) | null = null;
  const end = (error: Error): void => {
    ended ??= error;
    wake?.();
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
  return {
    read: async (wanted) => {
      child.stdin.write(`${wanted.join("\n")}\n`);
      const read = new Map<string, string>();
      for (const blob of wanted) {
        // "<name> <type> <size>", the contents, and a newline; or "<name> missing".
        const header = await until(() => {
          const at = pending.indexOf(0x0a);
          if (at < 0) return null;
          const line = pending.subarray(0, at).toString("utf8");
          pending = pending.subarray(at + 1);
          return line;
        });
        const size = Number(header.split(" ")[2]);
        if (!Number.isFinite(size)) continue;
        read.set(
          blob,
          await until(() => {
            if (pending.length < size + 1) return null;
            const content = pending.subarray(0, size).toString("utf8");
            pending = pending.subarray(size + 1);
            return content;
          }),
        );
      }
      return read;
    },
    close: () => {
      child.stdin.end();
      child.kill();
    },
  };
}
