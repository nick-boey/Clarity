import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { translator } from "@clarity/authoring";
import { check } from "@clarity/checking";
import { memoryStore, openHistory } from "@clarity/history";
import { renameCommand } from "../src/rename.ts";

const MAP = `---
glossary-format: 2
---

# Shipping

Moving cargo.

## Contexts

- [Routing](routing/GLOSSARY.md) \`routing\` (core)
- [Voyages](voyages/GLOSSARY.md) \`voyages\` (supporting)

## Relationships

- **Voyages -> Routing**: Legs.
`;
const ROUTING = `# Routing

Finding a way.

## Language

### Routes

**Itinerary**: The way a cargo is to go, as an ordered list of **Leg**s.
- _Avoid_: Route plan
- _has_: one or more **Leg**

**Leg**: One stretch of an **Itinerary**.
- _Avoid_: Segment
- _belongs to_: exactly one **Itinerary**
`;
const VOYAGES = `# Voyages

Sailings.

## Language

### Sailing

**Voyage**: One sailing of a ship, along one **Leg** or more.
- _sails_: one or more **Leg** (Routing)

**Ship**: What sails a **Voyage**.
- _makes_: any number of **Voyage**

## From other contexts

### Routing

- **Leg**
`;

/** A repository with the model committed once, and what a test needs to run the command in it. */
function repository() {
  const dir = mkdtempSync(join(tmpdir(), "clarity-rename-"));
  const git = (...args: string[]): string =>
    execFileSync("git", args, {
      cwd: dir,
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
  const files = { "GLOSSARY-MAP.md": MAP, "routing/GLOSSARY.md": ROUTING, "voyages/GLOSSARY.md": VOYAGES };
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
  git("init", "--quiet", "-b", "main");
  git("add", "-A");
  git("commit", "--quiet", "-m", "Start the model");
  const run = async (args: string[], options: Record<string, string> = {}, flags: string[] = []) => {
    const read = await translator.load(dir);
    const { model, diagnostics } = check(read);
    const printed: string[] = [];
    const code = await renameCommand({
      translator,
      modelDir: dir,
      model,
      diagnostics,
      files: read.files ?? [],
      args,
      flags: new Set(flags),
      option: (name) => options[name],
      print: (text = "") => printed.push(text),
    });
    return { code, printed: printed.join("\n") };
  };
  const text = (path: string): string => readFileSync(join(dir, path), "utf8");
  return { dir, git, run, text };
}

test("clarity rename leaves a model that lints clean and a History with one Term Renamed", async () => {
  const repo = repository();
  const { code, printed } = await repo.run(["Leg", "Passage"]);
  assert.equal(code, 0);
  assert.match(printed, /Renamed "Leg" to "Passage" in Routing: 7 lines in 2 files\./);
  assert.match(printed, /routing\/GLOSSARY\.md\n +9 {2}the definition of "Itinerary"/);
  assert.match(
    printed,
    /voyages\/GLOSSARY\.md\n +9 {2}the definition of "Voyage"\n +10 {2}a term relationship of "Voyage"/,
  );
  // The map's note of what crosses the boundary is plain words, and is left for a person.
  assert.match(printed, /Left alone: 1 line still says "Leg"[^\n]*\n {2}GLOSSARY-MAP\.md:16/);
  assert.doesNotMatch(printed, /Now reported/);

  const { model, diagnostics } = check(await translator.load(repo.dir));
  assert.deepEqual(diagnostics, []);
  assert.ok(model.terms.some((t) => t.id === "routing/passage"));
  assert.match(repo.text("routing/GLOSSARY.md"), /- _Avoid_: Segment\n- _Renamed from_: Leg\n- _belongs to_/);

  repo.git("add", "-A");
  repo.git("commit", "--quiet", "-m", "Call a Leg a Passage");
  const history = await openHistory({ dir: repo.dir, translator, store: memoryStore() });
  const changes = history.revisions.at(-1)?.changes ?? [];
  // One Term Renamed and the Former Name that says so. The definitions that mention the term by
  // its new name are not redefined. No term is added or removed, and no term relationship.
  assert.deepEqual(changes.map((c) => c.kind).toSorted(), ["term-amended", "term-renamed"]);
  const renamed = changes.find((c) => c.kind === "term-renamed");
  assert.ok(renamed?.kind === "term-renamed");
  assert.equal(renamed.from, "Leg");
  assert.equal(renamed.name, "Passage");
  const lineage = history.lineages.get(history.lineageOf.get("routing/passage") ?? "");
  assert.deepEqual(lineage?.names, ["Leg", "Passage"]);
});

test("clarity rename says what it would do with --dry-run, and refuses what it cannot do, changing nothing", async () => {
  const repo = repository();
  const dry = await repo.run(["Leg", "Passage"], {}, ["--dry-run"]);
  assert.equal(dry.code, 0);
  assert.match(dry.printed, /Would rename "Leg" to "Passage"/);
  assert.equal((await repo.run(["Leg", "Itinerary"])).code, 2);
  assert.equal((await repo.run(["Nothing", "Something"])).code, 2);
  assert.equal((await repo.run(["Leg", "Passage"], { context: "voyages" })).code, 2);
  assert.equal((await repo.run(["Leg"])).code, 2);
  assert.equal(repo.git("status", "--porcelain"), "");
});
