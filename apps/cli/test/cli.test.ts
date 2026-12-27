import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { splitArgv } from "../src/cli.ts";

const BIN = fileURLToPath(new URL("../bin/clarity.ts", import.meta.url));
const EXAMPLE = fileURLToPath(new URL("../../../examples/cargo-shipping", import.meta.url));

/** Run the command in a directory, and give what it printed and its exit code. */
function clarity(cwd: string, ...args: string[]): { out: string; err: string; code: number | null } {
  const { stdout, stderr, status } = spawnSync(process.execPath, [BIN, ...args], { cwd, encoding: "utf8" });
  return { out: stdout, err: stderr, code: status };
}

/** A new, empty directory with a name that reads as two words. */
function emptyRepository(): string {
  const dir = join(mkdtempSync(join(tmpdir(), "clarity-cli-")), "corner-shop");
  mkdirSync(dir);
  return dir;
}

function write(dir: string, path: string, text: string): void {
  mkdirSync(dirname(join(dir, path)), { recursive: true });
  writeFileSync(join(dir, path), text);
}

test("--version prints the version of the package and the format versions it reads", () => {
  const manifest: unknown = JSON.parse(readFileSync(new URL("../../../package.json", import.meta.url), "utf8"));
  assert.ok(typeof manifest === "object" && manifest !== null && "version" in manifest);
  const { out, code } = clarity(tmpdir(), "--version");
  assert.equal(code, 0);
  assert.deepEqual(out.trim().split("\n"), [`clarity ${String(manifest.version)}`, "Glossary Format 3, 2, 1"]);
});

test("the help text shows init, --version and that options go either side of the command", () => {
  const { out, code } = clarity(tmpdir(), "--help");
  assert.equal(code, 0);
  assert.match(out, /^ {2}init \[directory\]/m);
  assert.match(out, /^ {2}--version/m);
  assert.match(out, /Options go before or after the command\./);
});

test("format prints the Glossary Format, or how architecture is written", () => {
  assert.match(clarity(tmpdir(), "format").out, /^# The Glossary Format\n/);
  assert.match(clarity(tmpdir(), "format", "architecture").out, /^# How architecture is written down\n/);
  const { err, code } = clarity(tmpdir(), "format", "music");
  assert.notEqual(code, 0);
  assert.match(err, /There is no format named "music"/);
});

test("an option is read before the command as well as after it", () => {
  const after = clarity(tmpdir(), "contexts", "--model", EXAMPLE);
  const before = clarity(tmpdir(), "--model", EXAMPLE, "contexts");
  const joined = clarity(tmpdir(), `--model=${EXAMPLE}`, "contexts");
  assert.equal(after.code, 0);
  assert.match(after.out, /^Routing {2}\(routing/m);
  assert.deepEqual(before, after);
  assert.deepEqual(joined, after);
});

test("the command is the first word that is neither an option nor the value of one", () => {
  assert.deepEqual(splitArgv(["--model", "lint", "lint", "--json"]), {
    command: "lint",
    rest: ["--model", "lint", "--json"],
    args: [],
  });
  assert.deepEqual(splitArgv(["-c", "routing", "term", "Leg", "--json"]), {
    command: "term",
    rest: ["-c", "routing", "Leg", "--json"],
    args: ["Leg"],
  });
  assert.deepEqual(splitArgv(["--port=4700", "serve"]), { command: "serve", rest: ["--port", "4700"], args: [] });
  assert.deepEqual(splitArgv(["--version"]), { command: undefined, rest: ["--version"], args: [] });
});

test("init in an empty repository starts a model that lints with no errors and no warnings", () => {
  const dir = emptyRepository();
  const init = clarity(dir, "init");
  assert.equal(init.code, 0, init.err);
  assert.match(init.out, /^Wrote GLOSSARY-MAP\.md\nWrote GLOSSARY\.md\n/);
  const map = readFileSync(join(dir, "GLOSSARY-MAP.md"), "utf8");
  assert.match(map, /^---\nglossary-format: 3\n---\n\n# Corner Shop\n/);
  assert.match(map, /^- \[Corner Shop\]\(GLOSSARY\.md\) `corner-shop`$/m);
  assert.match(readFileSync(join(dir, "GLOSSARY.md"), "utf8"), /^\*\*Example Term\*\*: /m);
  const lint = clarity(dir, "lint");
  assert.equal(lint.code, 0);
  assert.match(lint.out, /^0 errors, 0 warnings, /m);
});

test("init puts the first glossary in the directory it is given", () => {
  const dir = emptyRepository();
  assert.equal(clarity(dir, "init", "src/order-taking").code, 0);
  assert.match(readFileSync(join(dir, "src/order-taking/GLOSSARY.md"), "utf8"), /^# Order Taking\n/);
  assert.match(
    readFileSync(join(dir, "GLOSSARY-MAP.md"), "utf8"),
    /^- \[Order Taking\]\(src\/order-taking\/GLOSSARY\.md\) `order-taking`$/m,
  );
  assert.match(clarity(dir, "lint").out, /^0 errors, 0 warnings, /m);
});

test("init in a repository with one glossary and no map writes a map that lists it, and nothing else", () => {
  const dir = emptyRepository();
  const glossary =
    "# Billing\n\nWhat is owed.\n\n## Language\n\n### Money\n\n**Invoice**: A request for payment.\n- _has_: one or more **Line**\n\n**Line**: One thing charged for on an **Invoice**.\n";
  write(dir, "billing/GLOSSARY.md", glossary);
  assert.match(clarity(dir, "lint").out, /map-missing/);
  const init = clarity(dir, "init");
  assert.equal(init.code, 0, init.err);
  assert.match(init.out, /^Wrote GLOSSARY-MAP\.md\n\n/);
  assert.match(
    readFileSync(join(dir, "GLOSSARY-MAP.md"), "utf8"),
    /^- \[Billing\]\(billing\/GLOSSARY\.md\) `billing`$/m,
  );
  assert.equal(readFileSync(join(dir, "billing/GLOSSARY.md"), "utf8"), glossary);
  const lint = clarity(dir, "lint");
  assert.equal(lint.code, 0);
  assert.match(lint.out, /^0 errors, 0 warnings, /m);
});

test("init writes nothing where a model has been started", () => {
  const dir = emptyRepository();
  write(dir, "GLOSSARY-MAP.md", "# Mine\n");
  const init = clarity(dir, "init");
  assert.equal(init.code, 1);
  assert.match(init.err, /already a model here/);
  assert.equal(readFileSync(join(dir, "GLOSSARY-MAP.md"), "utf8"), "# Mine\n");
});

test("init --dry-run shows the files and writes none", () => {
  const dir = emptyRepository();
  const init = clarity(dir, "init", "--dry-run");
  assert.equal(init.code, 0);
  assert.match(init.out, /^Would write GLOSSARY-MAP\.md:/m);
  assert.match(clarity(dir, "lint").out, /map-missing/);
});

test("terms lists a context in Dependency Order when asked, and term says where a term stands in each Order", () => {
  const listed = clarity(EXAMPLE, "terms", "routing", "--order", "dependency");
  assert.equal(listed.code, 0);
  assert.match(listed.out, /## Dependency Order/);
  const at = (name: string): number => listed.out.indexOf(`- ${name} (`);
  assert.ok(at("Leg") >= 0 && at("Leg") < at("Itinerary"), "Leg comes before the Itinerary that is made of Legs");

  const narrative = clarity(EXAMPLE, "terms", "routing");
  assert.ok(narrative.out.indexOf("- Itinerary:") < narrative.out.indexOf("- Leg:"), "as the glossary is written");

  const card = clarity(EXAMPLE, "term", "Leg");
  assert.match(card.out, /Narrative Order, \d+ of \d+ in Routing: /);
  assert.match(card.out, /Dependency Order, \d+ of \d+ in Routing: /);

  const wrong = clarity(EXAMPLE, "terms", "--order", "alphabetical");
  assert.equal(wrong.code, 2);
  assert.match(wrong.err, /narrative, dependency/);
});

test("questions, term and review tell what is open, and to whom it is asked", () => {
  const dir = emptyRepository();
  write(
    dir,
    "GLOSSARY-MAP.md",
    "---\nglossary-format: 3\n---\n\n# Shipping\n\n## Contexts\n\n- [Routing](routing/GLOSSARY.md) `routing`\n- [Voyages](voyages/GLOSSARY.md) `voyages`\n",
  );
  write(
    dir,
    "routing/GLOSSARY.md",
    "# Routing\n\n## Language\n\n**Leg**: One part of a way.\n\n## Open questions\n\n- **Leg**: how long.\n  - _Asked of_: Voyages\n  - _Option_: A day.\n",
  );
  write(dir, "voyages/GLOSSARY.md", "# Voyages\n\n## Language\n\n**Voyage**: One sailing.\n");
  const { out, code } = clarity(dir, "questions");
  assert.equal(code, 0);
  assert.match(
    out,
    /# For a Domain Owner of Voyages\n\n- Leg: how long\.\n {4}- A day\.\n {4}routing\/[0-9a-f]{8} {2}routing\/GLOSSARY\.md:9/,
  );
  assert.match(clarity(dir, "questions", "voyages").out, /1 open\./);
  assert.match(clarity(dir, "term", "Voyage").out, /^Voyage/);
  assert.doesNotMatch(clarity(dir, "term", "Voyage").out, /Open Questions/);
  assert.match(clarity(dir, "term", "Leg").out, /Open Questions, not settled:\n {4}- .*how long\. {2}\[for Voyages\]/);
  assert.match(clarity(dir, "review").out, /Open Questions \(1\)\n {2}- Leg: how long\. \[for Voyages\]/);
});
