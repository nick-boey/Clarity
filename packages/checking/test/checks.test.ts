import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { load } from "@clarity/authoring";
import type { Finding } from "@clarity/model";
import { CHECK_ADAPTERS, check, runChecks, scopeOf } from "../src/check.ts";
import { codeOnly, wordsOf } from "../src/avoided-words.ts";
import type { CheckAdapter } from "../src/checks.ts";

const map = (front: string): string => `---
glossary-format: 1
${front}
---

# Shipping

Moving cargo.

## Contexts

- [Routing](src/routing/GLOSSARY.md) \`routing\` (core)
- [Voyages](src/voyages/GLOSSARY.md) \`voyages\` (supporting)

## Relationships

- **Voyages → Routing** (customer-supplier): Voyages.

## Left out

- \`fixtures/\` — Test data.
`;
const ROUTING = `# Routing

Finding a way.

## Language

### Routes

**Itinerary**: The way a cargo is to go, as **Leg**s.
- _Avoid_: Route plan, Path, Journey
- _has_: one or more **Leg**

**Leg**: One stretch of an **Itinerary**.
- _Avoid_: Segment, Hop

**Leg Plan**: How one **Leg** is to be sailed.

**Stretch**: An older word for a **Leg**.
- _Status_: deprecated
- _Replaced by_: **Leg**
`;
const VOYAGES = `# Voyages

Sailings.

## Language

### Sailing

**Voyage**: One sailing of a ship.
- _Avoid_: Trip
`;

async function run(
  code: Record<string, string>,
  front = "checks: avoided-words",
  adapters: readonly CheckAdapter[] = CHECK_ADAPTERS,
): Promise<{ ran: string[]; findings: Finding[] }> {
  const dir = mkdtempSync(join(tmpdir(), "clarity-check-"));
  const files = {
    "GLOSSARY-MAP.md": map(front),
    "src/routing/GLOSSARY.md": ROUTING,
    "src/voyages/GLOSSARY.md": VOYAGES,
    ...code,
  };
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
  const translated = await load(dir);
  const { model, diagnostics } = check(translated);
  assert.deepEqual(
    diagnostics.filter((d) => d.severity === "error"),
    [],
  );
  return runChecks({
    model,
    dir,
    asked: translated.checks ?? [],
    scopes: translated.scopes ?? [],
    leftOut: translated.leftOut,
    adapters: [...adapters],
  });
}
const told = (findings: Finding[]): string[] => findings.map((f) => `${f.code} ${f.file}:${f.line ?? "-"}`);

test("a name split into words reads the same however it is joined", () => {
  for (const name of ["routePlan", "RoutePlan", "route_plan", "ROUTE_PLAN", "route-plan", "$routePlan"])
    assert.deepEqual(wordsOf(name), ["route", "plan"]);
  assert.deepEqual(wordsOf("HTTPServer2Path"), ["http", "server", "2", "path"]);
});

test("comments and strings are set aside, and every line keeps its number", () => {
  const ts = "const a = \"a path\"; // the path\n/* path\n path */ let b = `path ${path}`;\nlet c = 'p\\'ath'; path();";
  const code = codeOnly(ts, "ts");
  assert.equal(code.split("\n").length, 4);
  assert.deepEqual(code.match(/path/g), ["path"]);
  assert.equal(codeOnly('x = 1 # path\n"""path\npath"""\ny = path', "py").match(/path/g)?.length, 1);
});

test("a file that names something with an Avoided Word is reported with its path and line", async () => {
  const { ran, findings } = await run({
    "src/routing/plan.ts": "export function leg() {}\n\nexport const routePlans = [];\nroutePlans.push(1);\n",
  });
  assert.deepEqual(ran, ["avoided-words"]);
  assert.deepEqual(told(findings), ["avoided-word-in-code src/routing/plan.ts:3"]);
  assert.equal(findings[0].severity, "warning");
  assert.equal(findings[0].term, "routing/itinerary");
  assert.match(findings[0].message, /"routePlans" uses "Route plan", which Routing says to avoid/);
  assert.match(findings[0].message, /The term is "Itinerary"/);
  assert.match(findings[0].message, /used 2 times/);
});

test("a Deprecated term in a name is reported, with the term to use instead", async () => {
  const { findings } = await run({ "src/routing/old.py": "def next_stretch(leg):\n    return leg\n" });
  assert.deepEqual(told(findings), ["deprecated-term-in-code src/routing/old.py:1"]);
  assert.match(findings[0].message, /deprecated in Routing. The term to use instead is "Leg"/);
});

test("a word is held against the code of the context that avoids it, and no other", async () => {
  const { findings } = await run({
    // Voyages does not avoid "path"; Routing does not avoid "trip". Outside every scope nothing is held.
    "src/voyages/files.ts": "const path = 1;\nconst trip = 2;\n",
    "src/routing/files.ts": "const trip = 1;\n",
    "tools/build.ts": "const path = 1; const trip = 2;\n",
  });
  assert.deepEqual(told(findings), ["avoided-word-in-code src/voyages/files.ts:2"]);
});

test("comments, strings, keywords, other files and paths left out are not read", async () => {
  const { findings } = await run({
    "src/routing/a.ts": '// a path\nconst a = "path";\nimport { join } from "node:path";\n',
    "src/routing/notes.md": "the path",
    "src/routing/node_modules/x/index.js": "const path = 1;",
    "fixtures/GLOSSARY.md": ROUTING,
    "fixtures/b.ts": "const path = 1;",
  });
  assert.deepEqual(told(findings), []);
});

test("an Avoided Word inside the name of a term is not held against the name", async () => {
  // "Leg Plan" is a term; were "Plan" avoided it would not be blamed. "Hop" stands alone and is.
  const { findings } = await run({ "src/routing/a.ts": "let legPlan, legPlans, hopCount;\n" });
  assert.deepEqual(
    findings.map((f) => f.message.split(",")[0]),
    ['"hopCount" uses "Hop"'],
  );
});

test("a file's own name is a name", async () => {
  const { findings } = await run({ "src/routing/route-plan.ts": "export {};\n" });
  assert.deepEqual(told(findings), ["avoided-word-in-code src/routing/route-plan.ts:-"]);
  assert.match(findings[0].message, /^The file name "route-plan.ts"/);
});

test("the map says which words to pass over and which files to read", async () => {
  const code = { "src/routing/a.ts": "let path, journey;\n", "src/routing/a.lua": "local journey = 1\n" };
  const skipped = await run(code, "checks: avoided-words\navoided-words-skip: Path");
  assert.deepEqual(told(skipped.findings), ["avoided-word-in-code src/routing/a.ts:1"]);
  const lua = await run(code, "checks: avoided-words\navoided-words-extensions: lua");
  assert.deepEqual(told(lua.findings), ["avoided-word-in-code src/routing/a.lua:1"]);
});

test("no Check runs unless the model asks for it, and an unknown one is an Error", async () => {
  const code = { "src/routing/a.ts": "let path;\n" };
  assert.deepEqual(await run(code, "other-tool: yes"), { ran: [], findings: [] });
  const { ran, findings } = await run(code, "checks: avoided-words, speling");
  assert.deepEqual(ran, ["avoided-words"]);
  assert.deepEqual(told(findings), ["unknown-check GLOSSARY-MAP.md:3", "avoided-word-in-code src/routing/a.ts:1"]);
  assert.equal(findings[0].severity, "error");
});

test("a Check Adapter plugged in is given the model and the Context Scopes", async () => {
  const seen: string[] = [];
  const adapter: CheckAdapter = {
    check: "names",
    summary: "A Check of our own.",
    run: ({ model, scopes, options }) => {
      seen.push(`${model.terms.length} terms`, ...scopes.map((s) => `${s.context}=${s.dir}`), options.level);
      return [{ severity: "info", code: "seen", message: "Seen.", file: "src/x.ts", line: 1 }];
    },
  };
  const { ran, findings } = await run({}, "checks: names\nnames-level: strict", [adapter]);
  assert.deepEqual(ran, ["names"]);
  assert.deepEqual(seen, ["5 terms", "routing=src/routing", "voyages=src/voyages", "strict"]);
  assert.equal(findings[0].code, "seen");
});

test("where Context Scopes nest, the innermost holds", () => {
  const scopes = [
    { context: "all", dir: "" },
    { context: "routing", dir: "src/routing" },
    { context: "legs", dir: "src/routing/legs" },
  ];
  assert.equal(scopeOf(scopes, "src/routing/legs/a.ts"), "legs");
  assert.equal(scopeOf(scopes, "src/routing/a.ts"), "routing");
  assert.equal(scopeOf(scopes, "src/routing-old/a.ts"), "all");
  assert.equal(scopeOf(scopes.slice(1), "tools/a.ts"), null);
});
