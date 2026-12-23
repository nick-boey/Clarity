import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { translator } from "@clarity/authoring";
import { filesAt, repositoryAt } from "../src/git.ts";
import { compareRevisions, memoryStore, openHistory } from "../src/history.ts";
import type { History, HistoryStore, Lineage, StoredRevision } from "../src/history.ts";

const MAP = `---
glossary-format: 1
---

# Shipping

Moving cargo.

## Contexts

- [Routing](routing/GLOSSARY.md) \`routing\` (core)
- [Voyages](voyages/GLOSSARY.md) \`voyages\` (supporting)

## Relationships

- **Voyages → Routing** (customer-supplier): Voyages.
`;
const glossary = (title: string, terms: string[]): string =>
  `# ${title}\n\nA context.\n\n## Language\n\n### Things\n\n${terms.join("\n\n")}\n`;
const ITINERARY = "**Itinerary**: A way from one place to another.\n- _has_: one or more **Stretch**";
const STRETCH = "**Stretch**: One part of a journey.";
const VOYAGE = "**Voyage**: One sailing of a ship.";

/** A repository in a new directory, with what a test needs to write files and make commits in it. */
function repository(inside = "") {
  const root = mkdtempSync(join(tmpdir(), "clarity-history-"));
  const dir = join(root, inside);
  const git = (...args: string[]): string =>
    execFileSync("git", args, {
      cwd: root,
      encoding: "utf8",
      env: {
        ...process.env,
        GIT_CONFIG_GLOBAL: "/dev/null",
        GIT_CONFIG_NOSYSTEM: "1",
        GIT_AUTHOR_NAME: "Ada",
        GIT_AUTHOR_EMAIL: "ada@example.com",
        GIT_COMMITTER_NAME: "Ada",
        GIT_COMMITTER_EMAIL: "ada@example.com",
      },
    }).trim();
  const write = (files: Record<string, string | null>): void => {
    for (const [path, text] of Object.entries(files)) {
      mkdirSync(dirname(join(dir, path)), { recursive: true });
      if (text === null) rmSync(join(dir, path));
      else writeFileSync(join(dir, path), text);
    }
  };
  const commit = (subject: string, files: Record<string, string | null> = {}): string => {
    write(files);
    git("add", "-A");
    git("commit", "--quiet", "--allow-empty", "-m", subject);
    return git("rev-parse", "HEAD");
  };
  git("init", "--quiet", "-b", "main");
  return { root, dir, git, write, commit };
}

const routing = (...terms: string[]): Record<string, string> => ({ "routing/GLOSSARY.md": glossary("Routing", terms) });
const start = (repo: ReturnType<typeof repository>): string =>
  repo.commit("Start the model", {
    "GLOSSARY-MAP.md": MAP,
    ...routing(ITINERARY, STRETCH),
    "voyages/GLOSSARY.md": glossary("Voyages", [VOYAGE]),
  });
const open = (
  repo: ReturnType<typeof repository>,
  store: HistoryStore = memoryStore(),
  rebuild = false,
): Promise<History> => openHistory({ dir: repo.dir, translator, store, rebuild });
const kinds = (revision: StoredRevision): string[] => revision.changes.map((c) => c.kind);
const lineage = (history: History, name: string): Lineage => {
  const found = [...history.lineages.values()].find((l) => l.name === name);
  assert.ok(found, `no lineage is called ${name}`);
  return found;
};
const told = (l: Lineage): string[] => l.changes.map((c) => `${c.commit.subject}: ${c.change.kind}`);

test("each commit that changed the model is a revision, with what it changed and who made it", async () => {
  const repo = repository();
  start(repo);
  repo.commit("Write a README", { "README.md": "Hello.\n" });
  repo.commit("Accept a quantity", routing(ITINERARY.replace("one or more", "any number of"), STRETCH));
  const history = await open(repo);
  assert.deepEqual(
    history.revisions.map((r) => r.commit.subject),
    ["Start the model", "Accept a quantity"],
  );
  assert.equal(history.revisions[0].commit.author, "Ada");
  assert.deepEqual(
    kinds(history.revisions[0]).filter((k) => k !== "context-map-changed"),
    ["term-added", "relation-added", "term-added", "term-added"],
  );
  assert.deepEqual(kinds(history.revisions[1]), ["quantity-changed"]);
  assert.equal(history.lineages.size, 3);
});

test("a lineage follows a term through a rename, and renaming adds no term relationships", async () => {
  const repo = repository();
  start(repo);
  repo.commit("Call it a Leg", routing(ITINERARY.replace("Stretch", "Leg"), STRETCH.replace("Stretch", "Leg")));
  const history = await open(repo);
  assert.deepEqual(kinds(history.revisions[1]), ["term-renamed"]);
  const leg = lineage(history, "Leg");
  assert.deepEqual(leg.names, ["Stretch", "Leg"]);
  assert.equal(leg.term, "routing/leg");
  assert.equal(history.lineageOf.get("routing/leg"), leg.id);
  assert.deepEqual(told(leg), ["Start the model: term-added", "Call it a Leg: term-renamed"]);
  // The relation is one relation still: it runs between the same two lineages.
  assert.deepEqual(told(lineage(history, "Itinerary")), [
    "Start the model: term-added",
    "Start the model: relation-added",
  ]);
});

test("an unreadable revision is passed over, and what changed across it falls to the next one read", async () => {
  const repo = repository();
  start(repo);
  repo.commit("Lose a glossary", { "voyages/GLOSSARY.md": null });
  repo.commit("Put it back, with a ship", {
    "voyages/GLOSSARY.md": glossary("Voyages", [VOYAGE, "**Ship**: A vessel."]),
  });
  const history = await open(repo);
  assert.deepEqual(
    history.revisions.map((r) => r.unreadable ?? false),
    [false, true, false],
  );
  assert.match(history.revisions[1].reason ?? "", /there is no such file/);
  assert.deepEqual(kinds(history.revisions[2]), ["term-added"]);
});

test("catching up reads only the commits made since, and gives what reading them all again gives", async () => {
  const repo = repository();
  start(repo);
  const store = memoryStore();
  assert.equal((await open(repo, store)).read, 1);
  repo.commit("Call it a Leg", routing(ITINERARY.replace("Stretch", "Leg"), STRETCH.replace("Stretch", "Leg")));
  repo.commit("Drop the Itinerary", routing("**Leg**: One part of a journey."));
  repo.commit("Bring in a Segment", routing("**Segment**: A piece of a route between two ports."));
  repo.commit("Say what it was", routing("**Segment**: A piece of a route between two ports.\n- _Renamed from_: Leg"));
  const caughtUp = await open(repo, store);
  assert.equal(caughtUp.read, 4);
  assert.equal(caughtUp.rebuilt, false);
  assert.equal((await open(repo, store)).read, 0);
  const again = await open(repo, store, true);
  assert.equal(again.rebuilt, true);
  assert.deepEqual(again.revisions, caughtUp.revisions);
  assert.deepEqual([...again.lineages], [...caughtUp.lineages]);
  // One more commit on top of a store that was only replayed, not read: the lineages still hold.
  repo.commit(
    "Accept it",
    routing("**Segment**: A piece of a route between two ports.\n- _Renamed from_: Leg\n- _Kind_: value"),
  );
  const later = await open(repo, store);
  assert.deepEqual(later.revisions, (await open(repo, memoryStore())).revisions);
});

test("the files read through one Git process are the files each commit holds, in whatever order they are asked for", async () => {
  const repo = repository("model");
  start(repo);
  repo.commit("Add a context", { "handling/GLOSSARY.md": glossary("Handling", ["**Receive**: Taking cargo in."]) });
  repo.commit("Change something that is no model file", { "notes.md": "Nothing of the model." });
  repo.commit("Move a glossary", {
    "handling/GLOSSARY.md": null,
    "terminal/GLOSSARY.md": glossary("Handling", ["**Receive**: Taking cargo in."]),
  });
  repo.git("checkout", "--quiet", "-b", "side");
  repo.commit("Call it a Leg, on a branch", routing(ITINERARY.replace("Stretch", "Leg"), "**Leg**: One part."));
  repo.commit("Take the Voyages out, on a branch", { "voyages/GLOSSARY.md": null });
  repo.git("checkout", "--quiet", "main");
  repo.commit("Keep another model below this one", {
    "other/GLOSSARY-MAP.md": MAP,
    "other/routing/GLOSSARY.md": glossary("Routing", [STRETCH]),
  });
  repo.git("merge", "--quiet", "--no-ff", "-m", "Merge the branch", "side");
  repo.commit("Take the other model out", { "other/GLOSSARY-MAP.md": null, "other/routing/GLOSSARY.md": null });
  repo.commit("Put the Voyages back", { "voyages/GLOSSARY.md": glossary("Voyages", [VOYAGE]) });

  const git = await repositoryAt(repo.dir);
  assert.ok(git);
  const { holdsModel } = translator;
  // What Git itself lists at a commit, asked afresh: every file below a directory, and what it holds.
  const listed = (commit: string, prefix: string): [string, string][] =>
    repo
      .git("ls-tree", "-r", "--full-tree", commit)
      .split("\n")
      .filter(Boolean)
      .map((line) => line.split("\t"))
      .filter(([about, path]) => about.split(" ")[1] === "blob" && path.startsWith(prefix))
      .map(([about, path]): [string, string] => [path.slice(prefix.length), about.split(" ")[2]])
      .filter(([path]) => holdsModel(path))
      .map(([path, blob]) => [path, repo.git("cat-file", "blob", blob)]);
  const held = async (commit: string, prefix: string): Promise<[string, string | undefined][]> => {
    const files = await filesAt({ ...git, prefix }, commit, holdsModel);
    return files.paths().map((path) => [path, files.read(path)?.trim()]);
  };
  // Every commit, on the Mainline or not, in the order made and then backwards, as History reads them.
  const commits = repo.git("rev-list", "--reverse", "--all").split("\n");
  assert.equal(commits.length, 10);
  for (const commit of [...commits, ...commits.toReversed()]) {
    for (const prefix of ["model/", "", "model/other/", "model/nowhere/"]) {
      assert.deepEqual(await held(commit, prefix), listed(commit, prefix), `${commit} ${prefix}`);
    }
  }
  assert.ok((await held(commits.at(-1) ?? "", "model/")).length > 2);
  assert.deepEqual(await held("no-such-commit", "model/"), []);

  const progress: [number, number][] = [];
  const history = await openHistory({
    dir: repo.dir,
    translator,
    store: memoryStore(),
    onProgress: (read, toRead) => progress.push([read, toRead]),
  });
  assert.equal(history.revisions.length, 7);
  assert.deepEqual(progress.at(-1), [progress.length, progress.length]);
  assert.ok(progress.length >= 7);
});

test("a Former Name written later joins the two lineages after the fact", async () => {
  const repo = repository();
  start(repo);
  repo.commit(
    "Bring in a Segment",
    routing(ITINERARY.replace("Stretch", "Segment"), "**Segment**: A piece of a route."),
  );
  const apart = await open(repo);
  assert.equal(lineage(apart, "Stretch").term, null);
  assert.notEqual(lineage(apart, "Stretch").id, lineage(apart, "Segment").id);
  repo.commit(
    "Say what it was",
    routing(ITINERARY.replace("Stretch", "Segment"), "**Segment**: A piece of a route.\n- _Renamed from_: Stretch"),
  );
  const joined = await open(repo);
  const segment = lineage(joined, "Segment");
  assert.deepEqual(segment.names, ["Stretch", "Segment"]);
  assert.deepEqual(told(segment), [
    "Start the model: term-added",
    "Bring in a Segment: term-removed",
    "Bring in a Segment: term-added",
    "Say what it was: term-amended",
  ]);
  assert.equal(joined.lineageOf.get("routing/segment"), segment.id);
  assert.equal([...joined.lineages.values()].filter((l) => l.names.includes("Stretch")).length, 1);
});

test("the mainline takes the first parent, so a merged branch's changes appear once, at the merge", async () => {
  const repo = repository();
  start(repo);
  repo.git("checkout", "--quiet", "-b", "ships");
  repo.commit("Add a ship", { "voyages/GLOSSARY.md": glossary("Voyages", [VOYAGE, "**Ship**: A vessel."]) });
  repo.commit("Add a port", {
    "voyages/GLOSSARY.md": glossary("Voyages", [VOYAGE, "**Ship**: A vessel.", "**Port**: A harbour."]),
  });
  repo.git("checkout", "--quiet", "main");
  repo.commit("Write a README", { "README.md": "Hello.\n" });
  repo.git("merge", "--quiet", "--no-ff", "-m", "Merge ships", "ships");
  const history = await open(repo);
  assert.deepEqual(
    history.revisions.map((r) => r.commit.subject),
    ["Start the model", "Merge ships"],
  );
  assert.deepEqual(kinds(history.revisions[1]), ["term-added", "term-added"]);
  const onBranch = await openHistory({ dir: repo.dir, translator, store: memoryStore(), branch: "ships" });
  assert.deepEqual(
    onBranch.revisions.map((r) => r.commit.subject),
    ["Start the model", "Add a ship", "Add a port"],
  );
});

test("a store whose checkpoint was rewritten away is rebuilt", async () => {
  const repo = repository();
  start(repo);
  repo.commit("Call it a Leg", routing(ITINERARY.replace("Stretch", "Leg"), STRETCH.replace("Stretch", "Leg")));
  const store = memoryStore();
  await open(repo, store);
  repo.git("commit", "--quiet", "--amend", "-m", "Call it a Leg, said better");
  const history = await open(repo, store);
  assert.equal(history.rebuilt, true);
  assert.deepEqual(
    history.revisions.map((r) => r.commit.subject),
    ["Start the model", "Call it a Leg, said better"],
  );
});

test("by default the store is a file among Git's own, and a damaged one is rebuilt", async () => {
  const repo = repository("docs/model");
  start(repo);
  const first = await openHistory({ dir: repo.dir, translator });
  assert.equal(first.revisions.length, 1);
  const path = join(repo.root, ".git", "clarity", "history-docs-model-main.jsonl");
  assert.ok(existsSync(path));
  assert.equal(repo.git("status", "--porcelain"), "");
  const second = await openHistory({ dir: repo.dir, translator });
  assert.equal(second.read, 0);
  assert.deepEqual(second.revisions, first.revisions);
  // Two programs that caught up at once leave a Revision written twice. It is read once.
  const lines = readFileSync(path, "utf8").split("\n").filter(Boolean);
  writeFileSync(path, `${[...lines, lines[1], lines[2]].join("\n")}\n`);
  assert.deepEqual((await openHistory({ dir: repo.dir, translator })).revisions, first.revisions);
  writeFileSync(path, "not what was written\n");
  const third = await openHistory({ dir: repo.dir, translator });
  assert.equal(third.rebuilt, true);
  assert.deepEqual(third.revisions, first.revisions);
});

test("a revision comparison compares two commits directly, or a commit with the working copy", async () => {
  const repo = repository();
  const first = start(repo);
  repo.commit("Add a ship", { "voyages/GLOSSARY.md": glossary("Voyages", [VOYAGE, "**Ship**: A vessel."]) });
  repo.commit("Take it away again", { "voyages/GLOSSARY.md": glossary("Voyages", [VOYAGE]) });
  const across = await compareRevisions({ dir: repo.dir, translator, from: first, to: "HEAD" });
  assert.deepEqual(across.changes, []);
  repo.write(routing(ITINERARY, STRETCH, "**Port**: A harbour."));
  const uncommitted = await compareRevisions({ dir: repo.dir, translator });
  assert.equal(uncommitted.to.commit, null);
  assert.deepEqual(
    uncommitted.changes.map((c) => c.kind),
    ["term-added"],
  );
  repo.git("checkout", "--quiet", "-b", "ports");
  repo.commit("Add a port");
  repo.git("checkout", "--quiet", "main");
  repo.commit("Add a ship again", { "voyages/GLOSSARY.md": glossary("Voyages", [VOYAGE, "**Ship**: A vessel."]) });
  const branch = await compareRevisions({ dir: repo.dir, translator, base: "main", to: "ports" });
  assert.equal(branch.from.commit?.subject, "Take it away again");
  assert.deepEqual(
    branch.changes.map((c) => c.kind),
    ["term-added"],
  );
  repo.write({ "GLOSSARY-MAP.md": MAP.replace("glossary-format: 1", "glossary-format: 9") });
  const broken = await compareRevisions({ dir: repo.dir, translator });
  assert.equal(broken.to.unreadable, true);
  assert.deepEqual(broken.changes, []);
});

test("outside a repository there is no history, and it says so", async () => {
  const dir = mkdtempSync(join(tmpdir(), "clarity-nowhere-"));
  await assert.rejects(openHistory({ dir, translator }), /not inside a Git repository/);
});

test("a model whose directory moved is followed to where it was, and its terms carry across", async () => {
  const repo = repository();
  const first = repo.commit("Start the model", {
    "core/GLOSSARY-MAP.md": MAP,
    "core/routing/GLOSSARY.md": glossary("Routing", [ITINERARY, STRETCH]),
    "core/voyages/GLOSSARY.md": glossary("Voyages", [VOYAGE]),
    // Another model, which the History must not mistake for this one.
    "examples/GLOSSARY-MAP.md": MAP.replace("# Shipping", "# Example"),
    "examples/routing/GLOSSARY.md": glossary("Routing", ["**Path**: A way."]),
    "examples/voyages/GLOSSARY.md": glossary("Voyages", ["**Sailing**: A trip."]),
    "examples/notes/GLOSSARY.md": glossary("Notes", ["**Note**: A remark."]),
  });
  repo.commit("Add a ship", { "core/voyages/GLOSSARY.md": glossary("Voyages", [VOYAGE, "**Ship**: A vessel."]) });
  repo.commit("Change the example", { "examples/routing/GLOSSARY.md": glossary("Routing", ["**Path**: A road."]) });
  repo.git("mv", "core/GLOSSARY-MAP.md", "GLOSSARY-MAP.md");
  repo.git("mv", "core/routing", "routing");
  repo.git("mv", "core/voyages", "voyages");
  repo.commit("Move the model to the top");
  const store = memoryStore();
  const moved = await open(repo, store);
  assert.deepEqual(
    moved.revisions.map((r) => [r.commit.subject, r.unreadable ?? false, r.dir, r.moved]),
    [
      ["Start the model", false, "core/", undefined],
      ["Add a ship", false, "core/", undefined],
      // The commit that changed the example is not one of this model's.
      ["Move the model to the top", false, undefined, { from: "core/", to: "" }],
    ],
  );
  assert.deepEqual(kinds(moved.revisions[2]), []);
  assert.deepEqual(told(lineage(moved, "Voyage")), ["Start the model: term-added"]);

  // And on to a directory below, with a change made in the same commit.
  mkdirSync(join(repo.root, "model"));
  repo.git("mv", "GLOSSARY-MAP.md", "model/GLOSSARY-MAP.md");
  repo.git("mv", "routing", "model/routing");
  repo.git("mv", "voyages", "model/voyages");
  repo.commit("Move the model down, and add a port", {
    "model/routing/GLOSSARY.md": glossary("Routing", [ITINERARY, STRETCH, "**Port**: A harbour."]),
  });
  const below = { ...repo, dir: join(repo.root, "model") };
  const history = await open(below);
  assert.deepEqual(
    history.revisions.map((r) => [r.unreadable ?? false, r.dir, r.moved]),
    [
      [false, "core/", undefined],
      [false, "core/", undefined],
      [false, "", { from: "core/", to: "" }],
      [false, undefined, { from: "", to: "model/" }],
    ],
  );
  assert.deepEqual(kinds(history.revisions[3]), ["term-added"]);
  assert.deepEqual(told(lineage(history, "Itinerary")), [
    "Start the model: term-added",
    "Start the model: relation-added",
  ]);

  // Catch Up across a move gives what a Rebuild gives.
  repo.git("mv", "model", "domain");
  repo.commit("Call the directory domain");
  const renamed = { ...repo, dir: join(repo.root, "domain") };
  const kept = memoryStore();
  await openHistory({ dir: renamed.dir, translator, store: kept });
  repo.git("mv", "domain", "language");
  repo.commit("Call the directory language");
  repo.git("mv", "language", "domain");
  repo.commit("Call it domain after all", {
    "domain/voyages/GLOSSARY.md": glossary("Voyages", [VOYAGE]),
  });
  const caughtUp = await open(renamed, kept);
  assert.equal(caughtUp.rebuilt, false);
  assert.equal(caughtUp.read, 2);
  assert.deepEqual(caughtUp.revisions, (await open(renamed)).revisions);
  assert.deepEqual(caughtUp.revisions.at(-2)?.moved, { from: "domain/", to: "language/" });

  // A Revision Comparison finds the earlier model where it was.
  const across = await compareRevisions({ dir: renamed.dir, translator, from: first });
  assert.equal(across.from.unreadable, false);
  assert.deepEqual(
    across.changes.map((c) => c.kind),
    ["term-added"],
  );
});

test("a model in a directory that held none before began there, and is not taken for another", async () => {
  const repo = repository("example");
  repo.commit("Start a model at the top", {
    "../GLOSSARY-MAP.md": MAP,
    "../routing/GLOSSARY.md": glossary("Routing", [ITINERARY, STRETCH]),
    "../voyages/GLOSSARY.md": glossary("Voyages", [VOYAGE]),
  });
  repo.commit("Start an example", {
    "GLOSSARY-MAP.md": MAP.replace("# Shipping", "# Example"),
    "routing/GLOSSARY.md": glossary("Routing", ["**Path**: A way."]),
    "voyages/GLOSSARY.md": glossary("Voyages", ["**Sailing**: A trip."]),
  });
  const history = await open(repo);
  assert.deepEqual(
    history.revisions.map((r) => [r.commit.subject, r.dir, r.moved]),
    [["Start an example", undefined, undefined]],
  );
});

const withQuestions = (path: string, ...questions: string[]): Record<string, string> => ({
  [path]: `${routing(ITINERARY, STRETCH)["routing/GLOSSARY.md"]}\n## Open questions\n\n${questions.map((q) => `- ${q}`).join("\n")}\n`,
});

test("a question is asked and settled in the Lineage of every term it mentions, and of no other", async () => {
  const repo = repository();
  start(repo);
  repo.commit("Ask", withQuestions("routing/GLOSSARY.md", "**Stretch**: whether an **Itinerary** can have none."));
  repo.commit("Answer it", routing(ITINERARY, STRETCH));
  const history = await open(repo);
  assert.deepEqual(kinds(history.revisions[1]), ["question-asked"]);
  assert.deepEqual(kinds(history.revisions[2]), ["question-settled"]);
  for (const name of ["Stretch", "Itinerary"])
    assert.deepEqual(told(lineage(history, name)).slice(-2), ["Ask: question-asked", "Answer it: question-settled"]);
  assert.ok(!told(lineage(history, "Voyage")).some((line) => line.includes("question")));
  assert.equal(history.lineages.size, 3);
});

test("a question stays with a term that is renamed while it is open", async () => {
  const repo = repository();
  start(repo);
  repo.commit("Ask", withQuestions("routing/GLOSSARY.md", "**Stretch**: how long one can be."));
  const leg = "**Leg**: One part of a journey.\n- _Renamed from_: Stretch";
  const renamed = routing(ITINERARY.replace("Stretch", "Leg"), leg);
  repo.commit("Rename", {
    "routing/GLOSSARY.md": `${renamed["routing/GLOSSARY.md"]}\n## Open questions\n\n- **Leg**: how long one can be.\n`,
  });
  repo.commit("Answer it", renamed);
  const history = await open(repo);
  const questions = told(lineage(history, "Leg")).filter((line) => line.includes("question"));
  assert.deepEqual(questions, ["Ask: question-asked", "Answer it: question-settled"]);
});

test("a question settled in the commit that takes a term out ends that term's story", async () => {
  const repo = repository();
  start(repo);
  repo.commit("Ask", withQuestions("routing/GLOSSARY.md", "**Stretch**: whether we say it."));
  repo.commit("We do not", routing("**Itinerary**: A way from one place to another."));
  const history = await open(repo);
  const story = told(lineage(history, "Stretch"));
  assert.ok(story.includes("We do not: term-removed"));
  assert.ok(story.includes("We do not: question-settled"));
});
