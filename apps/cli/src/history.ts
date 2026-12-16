// The commands that tell of the past: the History of the model, the Timeline of one Term, and a
// Revision Comparison. They print what @clarity/history works out.

import { HistoryError, compareRevisions, openHistory } from "@clarity/history";
import type { Commit, Lineage, StoredRevision } from "@clarity/history";
import type { Model, Translator } from "@clarity/model";
import type { HistoryPayload } from "@clarity/site";
import { changeCounts, changeSentence, moveSentence } from "@clarity/viewing";

export interface HistoryCommandContext {
  translator: Translator;
  modelDir: string;
  /** The model as its files stand now, for the names of its contexts. */
  model: Model;
  /** The words after the command that are neither options nor their values. */
  args: string[];
  flags: Set<string>;
  /** The value given to an option, when it was given. */
  option: (name: string, short?: string) => string | undefined;
  print: (text?: string) => void;
}

const day = (commit: Commit): string => commit.time.slice(0, 10);
const short = (commit: Commit): string => commit.hash.slice(0, 7);
const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

/**
 * Says how far a long read of the commits has got. It writes only to a terminal, only once the
 * read has taken a second, and takes its line away when the read is over.
 */
function progress(): (read: number, toRead: number) => void {
  const started = Date.now();
  let last = 0;
  return (read, toRead) => {
    if (!process.stderr.isTTY) return;
    const now = Date.now();
    if (read === toRead) {
      if (last) process.stderr.write("\r\u001b[K");
    } else if (now - started > 1000 && now - last > 100) {
      last = now;
      process.stderr.write(`\rReading commit ${read} of ${toRead}`);
    }
  };
}

/** Run a command, and say plainly why the past could not be read when it could not. */
export async function telling(run: () => Promise<number>): Promise<number> {
  try {
    return await run();
  } catch (error) {
    if (!(error instanceof HistoryError)) throw error;
    process.stderr.write(`${error.message}\n`);
    return 2;
  }
}

/**
 * What the Site shows of the past: the History of the model, and what the Working Copy changes
 * that is not yet committed. It never throws for want of a repository or a commit: it says why
 * there is nothing to show.
 */
export async function historyPayload({
  translator,
  modelDir,
  branch,
}: {
  translator: Translator;
  modelDir: string;
  /** The branch whose Mainline to follow. The one checked out, when none is given. */
  branch?: string;
}): Promise<HistoryPayload> {
  let history: HistoryPayload["history"];
  try {
    const opened = await openHistory({ dir: modelDir, translator, branch });
    history = {
      branch: opened.branch,
      tip: opened.tip,
      shallow: opened.shallow,
      revisions: opened.revisions,
      lineages: [...opened.lineages.values()],
      lineageOf: Object.fromEntries(opened.lineageOf),
      joined: Object.fromEntries(opened.joined),
    };
  } catch (error) {
    if (!(error instanceof HistoryError)) throw error;
    return { history: null, uncommitted: null, error: error.message };
  }
  try {
    const { from, to, changes } = await compareRevisions({ dir: modelDir, translator });
    // The Working Copy belongs to the commit checked out. Against the newest commit of another
    // branch, everything the two branches differ by would be told as not yet committed.
    if (from.commit && from.commit.hash !== history.tip) {
      return {
        history,
        uncommitted: null,
        uncommittedError: `What is not yet committed is not shown: the files here belong to the commit checked out, ${short(from.commit)}, and this History follows ${history.branch}, whose newest commit is ${history.tip.slice(0, 7)}.`,
      };
    }
    const unreadable = [from, to].find((side) => side.unreadable);
    if (!unreadable) return { history, uncommitted: changes };
    const where = unreadable.commit ? `the newest commit, ${short(unreadable.commit)},` : "the Working Copy";
    return {
      history,
      uncommitted: null,
      uncommittedError: `What is not yet committed cannot be told: the model in ${where} could not be read in full.${unreadable.reason ? ` ${unreadable.reason}` : ""}`,
    };
  } catch (error) {
    if (!(error instanceof HistoryError)) throw error;
    return { history, uncommitted: null, uncommittedError: error.message };
  }
}

/** clarity history: every Revision of the Mainline, newest first. */
export async function historyCommand({ translator, modelDir, model, flags, option, print }: HistoryCommandContext) {
  const history = await openHistory({
    dir: modelDir,
    translator,
    branch: option("branch"),
    rebuild: flags.has("--rebuild"),
    onProgress: progress(),
  });
  if (flags.has("--json")) {
    const { lineages, lineageOf, joined, ...rest } = history;
    print(
      JSON.stringify(
        {
          ...rest,
          lineages: [...lineages.values()],
          lineageOf: Object.fromEntries(lineageOf),
          joined: Object.fromEntries(joined),
        },
        null,
        2,
      ),
    );
    return 0;
  }
  const contextName = (id: string): string => model.contexts.find((c) => c.id === id)?.name ?? id;
  const unreadable = history.revisions.filter((r) => r.unreadable).length;
  const limit = Number(option("limit") ?? history.revisions.length);
  const shown = history.revisions.toReversed().slice(0, limit);
  const line = (r: StoredRevision): string =>
    `${day(r.commit)}  ${short(r.commit)}  ${r.commit.author}  ${r.commit.subject}`;
  for (const r of shown) {
    print(line(r));
    if (r.moved) print(`    ${moveSentence(r.moved)}`);
    if (r.unreadable) print(`    unreadable${r.reason ? `: ${r.reason}` : ""}`);
    else if (flags.has("--changes"))
      for (const change of r.changes) print(`    ${changeSentence(change, contextName)}`);
    else print(`    ${changeCounts(r.changes)}`);
  }
  print();
  print(
    `${plural(history.revisions.length, "revision", "revisions")} on ${history.branch}${unreadable ? `, ${unreadable} of them unreadable` : ""}. ` +
      (history.rebuilt
        ? "Every commit was read again."
        : `${plural(history.read, "commit was", "commits were")} read; the rest came from the store.`),
  );
  if (history.shallow) {
    print("Only the newest commits of this repository were fetched, so the history starts later than it began.");
  }
  return 0;
}

/** clarity timeline <term>: the Model Changes of one Lineage, oldest first. */
export async function timelineCommand({
  translator,
  modelDir,
  model,
  args,
  flags,
  option,
  print,
}: HistoryCommandContext) {
  const query = args.join(" ").trim().toLowerCase();
  if (!query) {
    process.stderr.write("Usage: clarity timeline <term name> [-c context]\n");
    return 2;
  }
  const history = await openHistory({
    dir: modelDir,
    translator,
    branch: option("branch"),
    onProgress: progress(),
  });
  const contextName = (id: string): string => model.contexts.find((c) => c.id === id)?.name ?? id;
  const context = option("context", "c")?.toLowerCase();
  const contextOf = (lineage: Lineage): string | undefined => lineage.term?.split("/")[0];
  const named = [...history.lineages.values()].filter(
    (l) =>
      l.names.some((n) => n.toLowerCase() === query) &&
      (!context || contextOf(l) === context || contextName(contextOf(l) ?? "").toLowerCase() === context),
  );
  // A Term that is in the model now comes before one that has gone.
  const found = named.filter((l) => l.term).length ? named.filter((l) => l.term) : named;
  if (!found.length) {
    process.stderr.write(`No term has gone by the name "${args.join(" ")}" on ${history.branch}.\n`);
    return 1;
  }
  if (flags.has("--json")) {
    print(JSON.stringify(found, null, 2));
    return 0;
  }
  for (const [i, lineage] of found.entries()) {
    if (i) print();
    const where = contextOf(lineage);
    const commits = new Set(lineage.changes.map((c) => c.commit.hash)).size;
    print(
      `${lineage.name}  [${where ? contextName(where) : "no longer in the model"}]  ` +
        `${plural(lineage.changes.length, "change", "changes")} in ${plural(commits, "commit", "commits")}`,
    );
    const others = lineage.names.filter((n) => n !== lineage.name);
    if (others.length) print(`Also went by: ${others.join(", ")}`);
    print();
    for (const { commit, change } of lineage.changes) {
      print(`${day(commit)}  ${short(commit)}  ${commit.author}  ${changeSentence(change, contextName)}`);
    }
  }
  return 0;
}

/** clarity comparison [from] [to]: the Revision Comparison, every Model Change between two Revisions, or up to the Working Copy. */
export async function comparisonCommand({
  translator,
  modelDir,
  model,
  args,
  flags,
  option,
  print,
}: HistoryCommandContext) {
  const base = option("base");
  const [first, second] = args;
  const comparison = await compareRevisions({
    dir: modelDir,
    translator,
    ...(base ? { base, to: first } : { from: first, to: second }),
  });
  if (flags.has("--json")) {
    print(JSON.stringify(comparison, null, 2));
    return 0;
  }
  const contextName = (id: string): string => model.contexts.find((c) => c.id === id)?.name ?? id;
  const side = (commit: Commit | null): string =>
    commit ? `${short(commit)} (${day(commit)}, ${commit.subject})` : "the working copy";
  print(`From ${side(comparison.from.commit)}`);
  print(`to   ${side(comparison.to.commit)}`);
  print();
  for (const { commit, unreadable, reason } of [comparison.from, comparison.to]) {
    if (!unreadable) continue;
    print(`The model at ${side(commit)} could not be read in full, so the two cannot be compared.`);
    if (reason) print(`  ${reason}`);
    if (!commit) print("Run `clarity lint` to see everything that is wrong.");
    return 1;
  }
  for (const change of comparison.changes) print(`  ${changeSentence(change, contextName)}`);
  if (comparison.changes.length) print();
  print(`${changeCounts(comparison.changes)}.`.replace(/^./, (c) => c.toUpperCase()));
  return 0;
}
