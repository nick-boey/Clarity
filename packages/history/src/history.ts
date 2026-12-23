// History: how a model has changed over time, read from the commits that changed its files.
// The commits are the only source of truth. The History Store is a kept copy of what was read
// from them, so that the past can be asked about without reading every commit again.

import { join } from "node:path";
import { normalise } from "@clarity/model";
import type { Model, ModelFiles, Translated, Translator } from "@clarity/model";
import { EMPTY_MODEL, compare } from "./changes.ts";
import type { Lineage, ModelChange, Pair, StoredRevision } from "./changes.ts";
import {
  commitAt,
  commitHash,
  currentBranch,
  filesAt,
  isOnMainline,
  mainlineChanges,
  partingCommit,
  renamedBetween,
  repositoryAt,
} from "./git.ts";
import type { Commit } from "./changes.ts";
import type { CommitChanges, GitRepository } from "./git.ts";
import { fileStore } from "./store.ts";
import type { HistoryStore, StoreHeader } from "./store.ts";

export { CHANGE_KINDS, EMPTY_MODEL, compare } from "./changes.ts";
export type * from "./changes.ts";
export type { GitRepository } from "./git.ts";
export { fileStore, memoryStore } from "./store.ts";
export type { HistoryStore, StoreHeader, Stored } from "./store.ts";

/** Goes up whenever a change to Clarity would make it read the same commits differently. */
export const READER = 11;

/** Raised when the past cannot be read at all: there is no repository, or no such commit. */
export class HistoryError extends Error {}

export interface History {
  /** The branch whose Mainline is followed. */
  branch: string;
  /** The newest Commit of that branch. */
  tip: string;
  /** The Commit up to which the History Store holds the History. */
  checkpoint: string | null;
  /** True when only the newest commits were fetched, so the History starts later than it began. */
  shallow: boolean;
  /** Oldest first. */
  revisions: StoredRevision[];
  lineages: Map<string, Lineage>;
  /** The Lineage of each Term now in the model, by the Term's id. */
  lineageOf: Map<string, string>;
  /** Each Lineage that a Former Name joined to another, and the Lineage it is part of now. */
  joined: Map<string, string>;
  /** How many Revisions were read from commits this time, and not from the store. */
  read: number;
  /** True when the store was emptied and everything was read again. */
  rebuilt: boolean;
}

export interface HistoryOptions {
  /** The model's directory. */
  dir: string;
  translator: Translator;
  /** The branch whose Mainline to follow. The one checked out, when none is given. */
  branch?: string;
  /** Where to keep what is read. A file among Git's own, when none is given. */
  store?: HistoryStore;
  /** Empty the store and read every commit again. */
  rebuild?: boolean;
  /** Told as each commit is read: how many have been read, and how many there are to read. */
  onProgress?: (read: number, toRead: number) => void;
}

/** Which Lineage each Term is in, and which Lineages have ended, as of one Revision. */
interface Lineages {
  of: Map<string, string>;
  ended: { lineage: string; name: string; context: string }[];
  /** A Lineage that was joined to another, and the one it was joined to. */
  joined: Map<string, string>;
  next: number;
}

const lower = (text: string): string => text.trim().toLowerCase();

/** Take an ended Lineage that went by a Former Name out of the list of the ended, and give it back. */
function revive(state: Lineages, term: NonNullable<Pair["after"]>, formerNames = term.renamedFrom): string | null {
  for (const former of formerNames) {
    const at = state.ended.findLastIndex(
      (e) => lower(e.name) === lower(former.name) && e.context === (former.context ?? term.context),
    );
    if (at >= 0) return state.ended.splice(at, 1)[0].lineage;
  }
  return null;
}

/** Say which Lineage each change belongs to, and carry every Lineage across to the later model. */
function stamp(state: Lineages, changes: ModelChange[], pairs: Pair[]): void {
  const before = state.of;
  const after = new Map<string, string>();
  const joins = new Map<string, string>();

  // Terms that carry on or arrive. Only a Lineage that ended in an earlier commit can be taken up again.
  for (const { before: b, after: a } of pairs) {
    if (b && a) {
      const lineage = before.get(b.id) ?? `L${state.next++}`;
      // A Former Name written now joins this Term to the Lineage that went by that name.
      const written = a.renamedFrom.filter(
        (f) => !b.renamedFrom.some((o) => lower(o.name) === lower(f.name) && o.context === f.context),
      );
      const older = written.length ? revive(state, a, written) : null;
      if (older && older !== lineage) {
        state.joined.set(lineage, older);
        joins.set(a.id, lineage);
        after.set(a.id, older);
      } else after.set(a.id, lineage);
    } else if (a) {
      after.set(a.id, revive(state, a) ?? `L${state.next++}`);
    }
  }
  // Terms that leave.
  for (const { before: b, after: a } of pairs) {
    const lineage = b && !a ? before.get(b.id) : undefined;
    if (b && lineage) state.ended.push({ lineage, name: b.name, context: b.context });
  }

  for (const change of changes) {
    if (change.kind === "context-map-changed") continue;
    if ("mentions" in change) {
      for (const mention of change.mentions) mention.lineage = after.get(mention.term) ?? before.get(mention.term);
      continue;
    }
    const gone = change.kind === "term-removed" || !after.has(change.term);
    change.lineage = gone ? before.get(change.term) : after.get(change.term);
    if ("relation" in change && change.relation.target) {
      const target = change.relation.target;
      change.targetLineage = after.get(target) ?? before.get(target);
    }
    if (change.kind === "term-amended" && joins.has(change.term)) change.joined = joins.get(change.term);
  }
  state.of = after;
}

/** Work out where every Lineage stands from the changes a store holds, without reading a commit. */
function replay(revisions: StoredRevision[]): Lineages {
  const state: Lineages = { of: new Map(), ended: [], joined: new Map(), next: 1 };
  for (const { changes } of revisions) {
    for (const change of changes) {
      // An Open Question starts and ends no Lineage.
      if (change.kind === "context-map-changed" || "mentions" in change || !change.lineage) continue;
      const number = Number(change.lineage.slice(1));
      if (number >= state.next) state.next = number + 1;
      switch (change.kind) {
        case "term-added":
          state.of.set(change.term, change.lineage);
          state.ended = state.ended.filter((e) => e.lineage !== change.lineage);
          break;
        case "term-removed":
          state.of.delete(change.term);
          state.ended.push({ lineage: change.lineage, name: change.name, context: change.context });
          break;
        case "term-renamed":
        case "term-moved":
          if (change.was !== change.term) state.of.delete(change.was);
          state.of.set(change.term, change.lineage);
          break;
        case "term-amended":
          if (change.joined) {
            state.joined.set(change.joined, change.lineage);
            state.ended = state.ended.filter((e) => e.lineage !== change.lineage);
            state.of.set(change.term, change.lineage);
          }
          break;
        default:
      }
    }
  }
  return state;
}

/** A model as a Translator read it, or why it could not be read in full. */
type Reading = { model: Model; reason?: undefined } | { model: null; reason: string };

/** What a Translator read, as a model. Files that hold no model at all are a model with nothing in it. */
function reading(translated: Translated, empty: boolean): Reading {
  if (empty) return { model: EMPTY_MODEL };
  const error = translated.diagnostics.find((d) => d.severity === "error");
  if (error) return { model: null, reason: error.message };
  return { model: normalise(translated.model).model };
}

/** The model's files at one Commit, and the directory they lay in: "" at the top of the repository, otherwise ending in "/". */
interface Placed {
  commit: string;
  dir: string;
  files: ModelFiles;
}

/** The repository, with the model taken to lie in another directory of it. */
const lyingIn = (repository: GitRepository, dir: string): GitRepository =>
  dir === repository.prefix ? repository : { ...repository, prefix: dir };

/**
 * The model's files at a Commit, given where the model lies at a later one. The model is looked
 * for in the same directory first. When the Translator finds no model there and finds one or more
 * elsewhere, the model is taken to have moved from the one that shares most files with the later
 * model: files that Git says were renamed into it, or that hold the same text. One that shares
 * none is another model, and the model is taken to have begun later.
 */
async function placedBefore(
  repository: GitRepository,
  translator: Translator,
  commit: string,
  later: Placed,
): Promise<Placed> {
  const { holdsModel, modelRoots } = translator;
  const here = await filesAt(lyingIn(repository, later.dir), commit, holdsModel);
  const same: Placed = { commit, dir: later.dir, files: here };
  if (!modelRoots || modelRoots(here.paths()).includes("")) return same;
  const everywhere = await filesAt(lyingIn(repository, ""), commit, holdsModel);
  const roots = modelRoots(everywhere.paths())
    .filter((root) => root !== later.dir)
    .toSorted();
  if (!roots.length) return same;

  const renamed = await renamedBetween(repository, commit, later.commit);
  // A directory with a model of its own inside another model's directory holds its own files.
  const own = (paths: string[], root: string, others: string[]): string[] =>
    paths.filter(
      (path) =>
        path.startsWith(root) &&
        !others.some((inner) => inner.length > root.length && inner.startsWith(root) && path.startsWith(inner)),
    );
  const laterFiles = own(later.files.paths(), "", modelRoots(later.files.paths()));
  let best: { root: string; shared: number } | null = null;
  for (const root of roots) {
    const paths = new Set(own(everywhere.paths(), root, roots));
    const texts = new Set([...paths].map((path) => everywhere.read(path)));
    const shared = laterFiles.filter((path) => {
      const from = renamed.get(`${later.dir}${path}`);
      return (from !== undefined && paths.has(from)) || texts.has(later.files.read(path));
    }).length;
    if (shared > (best?.shared ?? 0)) best = { root, shared };
  }
  if (!best) return same;
  return { commit, dir: best.root, files: await filesAt(lyingIn(repository, best.root), commit, holdsModel) };
}

/** The Revision in some files: the model as the Translator reads them, unless it is Unreadable. */
async function revisionIn(files: ModelFiles, translator: Translator): Promise<Reading> {
  return reading(await translator.read(files), files.paths().length === 0);
}

/** The Revision at one Commit: the model as the Translator reads that Commit's files, unless it is Unreadable. */
async function revision(repository: GitRepository, commit: string, translator: Translator): Promise<Reading> {
  return revisionIn(await filesAt(repository, commit, translator.holdsModel), translator);
}

/** The Lineages of a History, each with its changes in order. */
function lineagesOf(revisions: StoredRevision[], state: Lineages): Map<string, Lineage> {
  const lineages = new Map<string, Lineage>();
  const whole = (id: string): string => wholeLineage(state, id);
  for (const { commit, changes } of revisions) {
    for (const change of changes) {
      if (change.kind === "context-map-changed") continue;
      if ("mentions" in change) {
        // It is part of the story of every Term it mentions.
        const ids = new Set(change.mentions.flatMap((m) => (m.lineage ? [whole(m.lineage)] : [])));
        for (const id of ids) lineages.get(id)?.changes.push({ commit, change });
        continue;
      }
      if (!change.lineage) continue;
      const id = whole(change.lineage);
      const lineage = lineages.get(id) ?? { id, term: null, name: change.name, names: [], changes: [] };
      lineages.set(id, lineage);
      lineage.changes.push({ commit, change });
      if (!("relation" in change)) {
        lineage.name = change.name;
        if (change.kind === "term-renamed" && !lineage.names.includes(change.from)) lineage.names.push(change.from);
        if (!lineage.names.includes(change.name)) lineage.names.push(change.name);
      }
    }
  }
  for (const [term, id] of state.of) {
    const lineage = lineages.get(whole(id));
    if (lineage) lineage.term = term;
  }
  return lineages;
}

const slug = (text: string): string => text.replace(/[^A-Za-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "root";

async function repositoryOf(dir: string): Promise<GitRepository> {
  const repository = await repositoryAt(dir);
  if (!repository) {
    throw new HistoryError(`History is read from Git commits, and ${dir} is not inside a Git repository.`);
  }
  return repository;
}

/**
 * The History of the model in a directory. What the store already holds is kept; the commits made
 * since its Checkpoint are read and added (Catch Up). The store is emptied and everything read
 * again (Rebuild) when asked, when its Checkpoint is no longer on the Mainline, and when it was
 * built by a Clarity that read commits differently.
 */
export async function openHistory(options: HistoryOptions): Promise<History> {
  const { translator } = options;
  const repository = await repositoryOf(options.dir);
  const branch = options.branch ?? (await currentBranch(repository));
  const tip = await commitHash(repository, branch);
  if (!tip) throw new HistoryError(`There is no commit at "${branch}", so there is no History to read yet.`);

  const header: StoreHeader = { reader: READER, format: translator.format, branch, prefix: repository.prefix };
  const store =
    options.store ??
    fileStore(join(repository.gitDir, "clarity", `history-${slug(repository.prefix)}-${slug(branch)}.jsonl`));

  // Where the model lay at each commit is worked out from the newest back, since only the place it
  // is in now is known. A Translator that cannot say where a model is reads the one place only.
  const dirOf = (r: StoredRevision): string => r.dir ?? repository.prefix;
  const now: Placed = {
    commit: tip,
    dir: repository.prefix,
    files: await filesAt(repository, tip, translator.holdsModel),
  };
  const before = async (commit: string, later: Placed): Promise<Placed> =>
    commit === later.commit ? later : placedBefore(repository, translator, commit, later);
  const placing = async (since?: string | null): Promise<{ listed: CommitChanges[]; placed: Placed[] }> => {
    const listed = await mainlineChanges(repository, tip, since, translator.modelRoots ? "" : repository.prefix);
    const placed: Placed[] = [];
    for (const { commit } of listed.toReversed()) placed.push(await before(commit.hash, placed.at(-1) ?? now));
    return { listed, placed: placed.toReversed() };
  };

  let kept = options.rebuild ? null : await store.read();
  let commits: Awaited<ReturnType<typeof placing>> | null = null;
  if (kept) {
    const built = kept.header;
    const same =
      built.reader === header.reader &&
      built.format === header.format &&
      built.branch === header.branch &&
      built.prefix === header.prefix;
    const onMainline = !kept.checkpoint || (await isOnMainline(repository, kept.checkpoint, tip));
    if (!same || !onMainline) kept = null;
  }
  if (kept) {
    // What is kept must have been read from where the model is now found to have lain then.
    commits = await placing(kept.checkpoint);
    const newest = kept.revisions.at(-1);
    if (newest && (await before(newest.commit.hash, commits.placed[0] ?? now)).dir !== dirOf(newest)) kept = null;
  }
  if (!kept) commits = null;
  const rebuilt = !kept;
  if (!kept) await store.clear();

  const revisions: StoredRevision[] = kept?.revisions ?? [];
  const state = replay(revisions);
  const lastReadable = revisions.findLast((r) => !r.unreadable);
  let model: Model =
    (lastReadable
      ? (await revision(lyingIn(repository, dirOf(lastReadable)), lastReadable.commit.hash, translator)).model
      : null) ?? EMPTY_MODEL;
  const { listed, placed } = commits ?? (await placing());

  const fresh: StoredRevision[] = [];
  const last = revisions.at(-1);
  let dirBefore = last ? dirOf(last) : null;
  for (const [i, { commit, changed }] of listed.entries()) {
    options.onProgress?.(i + 1, listed.length);
    const { dir, files } = placed[i];
    if (!changed.some((path) => path.startsWith(dir) && translator.holdsModel(path.slice(dir.length)))) continue;
    const where = {
      ...(dir === repository.prefix ? {} : { dir }),
      ...(dirBefore === null || dirBefore === dir ? {} : { moved: { from: dirBefore, to: dir } }),
    };
    dirBefore = dir;
    const next = await revisionIn(files, translator);
    if (!next.model) {
      fresh.push({ commit, unreadable: true, reason: next.reason, ...where, changes: [] });
      continue;
    }
    const { changes, pairs } = compare(model, next.model);
    stamp(state, changes, pairs);
    fresh.push({ commit, ...where, changes });
    model = next.model;
  }
  if (fresh.length || rebuilt || kept?.checkpoint !== tip) await store.append(header, fresh, tip);
  revisions.push(...fresh);

  return {
    branch,
    tip,
    checkpoint: tip,
    shallow: repository.shallow,
    revisions,
    lineages: lineagesOf(revisions, state),
    lineageOf: new Map([...state.of].map(([term, id]) => [term, wholeLineage(state, id)])),
    joined: new Map([...state.joined.keys()].map((id) => [id, wholeLineage(state, id)])),
    read: fresh.length,
    rebuilt,
  };
}

/** The Lineage an id stands for now, after any joining. */
function wholeLineage(state: Lineages, id: string): string {
  let at = id;
  for (let next = state.joined.get(at); next && next !== id; next = state.joined.get(at)) at = next;
  return at;
}

/** One side of a Revision Comparison. */
export interface ComparedSide {
  /** The Commit, or null for the Working Copy. */
  commit: Commit | null;
  /** True when the Translator could not read this side in full. */
  unreadable: boolean;
  /** The first thing the Translator could not read, in its own words. */
  reason?: string;
}

export interface RevisionComparison {
  from: ComparedSide;
  to: ComparedSide;
  /** Every Model Change from the one to the other. Empty when either side is Unreadable. */
  changes: ModelChange[];
}

export interface ComparisonOptions {
  /** The model's directory. */
  dir: string;
  translator: Translator;
  /** The earlier Commit, by any name Git knows it by. The newest Commit checked out, when none is given. */
  from?: string;
  /** The later Commit. The Working Copy, when none is given. */
  to?: string;
  /**
   * A branch that `to` (or the Commit checked out) grew from. When given, the earlier side is the
   * Commit at which the two parted, which is how a branch is reviewed before it is merged.
   */
  base?: string;
}

/** Every Model Change between two Revisions, or between a Revision and the Working Copy, compared directly. */
export async function compareRevisions(options: ComparisonOptions): Promise<RevisionComparison> {
  const { translator } = options;
  const repository = await repositoryOf(options.dir);
  const named = async (name: string): Promise<Commit> => {
    const commit = await commitAt(repository, name);
    if (!commit) throw new HistoryError(`There is no commit called "${name}".`);
    return commit;
  };
  let fromName = options.from ?? "HEAD";
  if (options.base) {
    const parted = await partingCommit(repository, options.base, options.to ?? "HEAD");
    if (!parted) throw new HistoryError(`"${options.base}" and "${options.to ?? "HEAD"}" share no commit.`);
    fromName = parted;
  }
  const from = await named(fromName);
  const to = options.to ? await named(options.to) : null;

  // Either Commit may hold the model in another directory than it is in now.
  const head = await commitHash(repository, "HEAD");
  const now: Placed | null = head
    ? { commit: head, dir: repository.prefix, files: await filesAt(repository, head, translator.holdsModel) }
    : null;
  const placed = async (commit: Commit, later: Placed | null): Promise<Placed> =>
    later && later.commit !== commit.hash
      ? placedBefore(repository, translator, commit.hash, later)
      : (later ?? {
          commit: commit.hash,
          dir: repository.prefix,
          files: await filesAt(repository, commit.hash, translator.holdsModel),
        });
  const toPlaced = to ? await placed(to, now) : null;
  const before = await revisionIn((await placed(from, toPlaced ?? now)).files, translator);
  const after = toPlaced
    ? await revisionIn(toPlaced.files, translator)
    : reading(await translator.load(options.dir), false);
  return {
    from: { commit: from, unreadable: !before.model, ...(before.reason ? { reason: before.reason } : {}) },
    to: { commit: to, unreadable: !after.model, ...(after.reason ? { reason: after.reason } : {}) },
    changes: before.model && after.model ? compare(before.model, after.model).changes : [],
  };
}
