// node --test: the example in this format is the canonical example, and the format's own rules fire.

import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { CANONICAL_DIR, compare, compareDiagnostics, loadCanonical } from "../../core/src/fidelity.mjs";
import { check } from "../../core/src/model.mjs";
import { load as loadYaml } from "../00-yaml/adapter.mjs";
import { load, loadFile, parseRelationValue, readGlossary, suggestRelationLine, withoutExtension } from "./adapter.mjs";
import { render, write } from "./generate.mjs";

const MODEL = fileURLToPath(new URL("./model/", import.meta.url));
const loaded = check(await load(MODEL));

const walk = (dir, root = dir) => readdirSync(dir).flatMap((name) => (statSync(join(dir, name)).isDirectory() ? walk(join(dir, name), root) : [relative(root, join(dir, name))]));

/** A scratch copy of the canonical model in this format, changed by `edit`, loaded and linted. */
async function broken(edit) {
  const dir = mkdtempSync(join(tmpdir(), "clarity-02-"));
  try {
    const files = render(await loadCanonical());
    edit(files);
    write(dir, files);
    return check(await load(dir)).diagnostics;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
const replace = (file, from, to) => (files) => {
  assert.ok(files[file].includes(from), `"${from}" is in ${file}`);
  files[file] = files[file].replace(from, to);
};
const found = (diagnostics, code, file, line) => diagnostics.find((d) => d.code === code && (!file || d.file === file) && (!line || d.line === line));
const lineOf = (text, needle) => text.split("\n").findIndex((l) => l.includes(needle)) + 1;

test("fidelity: every field of the canonical example survives", async () => {
  const result = compare(await loadCanonical(), loaded.model);
  assert.deepEqual(result.mismatches, []);
  assert.equal(result.matched, result.fields);
});

test("lint: the planted flaws and nothing else", async () => {
  const canonical = check(await loadYaml(CANONICAL_DIR)).diagnostics;
  assert.deepEqual(compareDiagnostics(canonical, loaded.diagnostics), { missing: [], extra: [] });
  assert.equal(loaded.diagnostics.filter((d) => d.severity === "error").length, 0);
  assert.equal(loaded.diagnostics.filter((d) => d.severity === "warning").length, 5);
  assert.equal(loaded.diagnostics.filter((d) => d.severity === "info").length, 8);
});

test("every term and every relation says where it was read from", () => {
  for (const term of loaded.model.terms) {
    const lines = readFileSync(join(MODEL, term.source.file), "utf8").split("\n");
    assert.ok(lines[term.source.line - 1].startsWith(`**${term.name}**:`), `${term.id} at ${term.source.file}:${term.source.line}`);
    for (const relation of term.relations) {
      assert.match(lines[relation.source.line - 1], /^- _(Is a|Has|Refers to|State of|Produces)_: /, `${term.id} relation at line ${relation.source.line}`);
      assert.ok(relation.source.line > term.source.line);
    }
  }
});

test("a finding about a relation points at the relation's line", () => {
  const demurrage = loaded.diagnostics.find((d) => d.code === "unrelated-mention");
  const text = readFileSync(join(MODEL, demurrage.file), "utf8");
  assert.equal(demurrage.line, lineOf(text, "is counted from **Unload** (Handling)"));
});

test("generate.mjs writes exactly what is in model/", async () => {
  const files = render(await loadCanonical());
  assert.deepEqual(walk(MODEL).sort(), Object.keys(files).sort());
  for (const [path, contents] of Object.entries(files)) assert.equal(readFileSync(join(MODEL, path), "utf8"), contents, path);
});

test("a relation line: [verb] [number] **Target** [(Context)]", () => {
  assert.deepEqual(parseRelationValue("one or more **Leg**"), { name: "Leg", cardinality: "1..*" });
  assert.deepEqual(parseRelationValue("**Itinerary**"), { name: "Itinerary" });
  assert.deepEqual(parseRelationValue("is sailed on exactly one **Voyage** (Voyage Scheduling)"), { name: "Voyage", context: "Voyage Scheduling", label: "is sailed on", cardinality: "1" });
  assert.deepEqual(parseRelationValue("joins two **Leg**"), { name: "Leg", label: "joins two" });
  assert.deepEqual(parseRelationValue("is identified by exactly one **UN/LOCODE**"), { name: "UN/LOCODE", label: "is identified by", cardinality: "1" });
  assert.deepEqual(parseRelationValue("is assigned at most one **Itinerary** (Routing)"), { name: "Itinerary", context: "Routing", label: "is assigned", cardinality: "0..1" });
  assert.deepEqual(parseRelationValue("Any Number Of **Charge**"), { name: "Charge", cardinality: "0..*" });
  assert.equal(parseRelationValue("one or more Leg").problem.code, "target-not-bold");
  assert.equal(parseRelationValue("[Voyage](../voyages/GLOSSARY.md)").problem.code, "target-not-bold");
  assert.equal(parseRelationValue("one or more **Leg**s").problem.code, "malformed-relation");
  assert.equal(parseRelationValue("**Leg** and **Transshipment**").problem.code, "malformed-relation");
  assert.equal(parseRelationValue("1..* **Leg**").problem.code, "malformed-relation");
  assert.equal(parseRelationValue("zero or more **Leg**").problem.code, "malformed-relation");
  assert.equal(parseRelationValue("**Leg** is joined").problem.code, "malformed-relation");
});

test("a term name with a slash survives, in its own context and from another", async () => {
  const location = loaded.model.terms.find((t) => t.id === "locations/location");
  assert.ok(location.relations.some((r) => r.target === "locations/un-locode"));
  const diagnostics = await broken(replace("booking/GLOSSARY.md", "- _Refers to_: exactly one **Location** (Locations)", "- _Refers to_: exactly one **UN/LOCODE** (Locations)"));
  assert.equal(found(diagnostics, "dangling-relation"), undefined);
});

test("a glossary in the standard format is valid as it stands", () => {
  const standard = ["# Lending", "", "What the lending desk says.", "", "## Language", "", "### Loans", "", "**Loan**: The lending of one **Copy** to a **Member**.", "_Avoid_: Checkout, Issue", "", "**Copy**:", "One physical example of a title.", "", "**Member**: A person registered to borrow. _Avoid_: Patron", ""].join("\n");
  const glossary = readGlossary(standard, "GLOSSARY.md");
  assert.deepEqual(glossary.diagnostics, []);
  assert.deepEqual(glossary.terms.map((t) => [t.name, t.avoid.length, t.relations.length]), [["Loan", 2, 0], ["Copy", 0, 0], ["Member", 1, 0]]);
  assert.equal(glossary.terms[1].definition, "One physical example of a title.");
});

test("taking the extension's lines out leaves a standard glossary with the same terms", () => {
  const text = readFileSync(join(MODEL, "routing/GLOSSARY.md"), "utf8");
  const plain = readGlossary(withoutExtension(text), "routing/GLOSSARY.md");
  const full = readGlossary(text, "routing/GLOSSARY.md");
  assert.deepEqual(plain.diagnostics, []);
  assert.deepEqual(plain.terms.map((t) => [t.name, t.definition, t.avoid]), full.terms.map((t) => [t.name, t.definition, t.avoid]));
  assert.ok(plain.terms.every((t) => t.relations.length === 0 && !t.kind && !t.status));
});

const R = "routing/GLOSSARY.md";
const cases = [
  ["unknown-annotation, with a suggestion", replace(R, "- _Has_: one or more **Leg**", "- _Hass_: one or more **Leg**"), "unknown-annotation", R, 12, /Did you mean "_Has_"/],
  ["unknown-annotation, the model's own word", replace(R, "- _Refers to_: limits", "- _References_: limits"), "unknown-annotation", R, 29, /Did you mean "_Refers to_"/],
  ["target-not-bold", replace(R, "one or more **Leg**", "one or more Leg"), "target-not-bold", R, 12, /\*\*Leg\*\*/],
  ["target-not-bold, a link", replace(R, "**Voyage** (Voyage Scheduling)", "[Voyage](../voyages/GLOSSARY.md)"), "target-not-bold", R, 18, /A link is not read/],
  ["malformed-relation, plural", replace(R, "one or more **Leg**", "one or more **Leg**s"), "malformed-relation", R, 12, /without a plural ending/],
  ["malformed-relation, UML numbers", replace(R, "one or more **Leg**", "1..* **Leg**"), "malformed-relation", R, 12, /Write "one or more"/],
  ["unknown-context in brackets", replace(R, "(Voyage Scheduling)", "(Voyage Schedule)"), "unknown-context", R, 18, /Did you mean \(Voyage Scheduling\)/],
  ["unqualified-target", replace(R, "**Voyage** (Voyage Scheduling)", "**Voyage**"), "unqualified-target", R, 18, /\*\*Voyage\*\* \(Voyage Scheduling\)/],
  ["redundant-qualifier", replace(R, "- _Is a_: **Itinerary**", "- _Is a_: **Itinerary** (Routing)"), "redundant-qualifier", R, 35],
  ["duplicate-annotation, Kind twice", replace(R, "- _Kind_: policy\n- _Refers to_: limits", "- _Kind_: policy\n- _Kind_: value\n- _Refers to_: limits"), "duplicate-annotation", R, 29],
  ["duplicate-annotation, a relation twice", replace(R, "- _Is a_: **Route**", "- _Is a_: **Route**\n- _Is a_: **Route**"), "duplicate-annotation", R, 51],
  ["annotation-layout, a bare extension line", replace(R, "- _Is a_: **Route**", "_Is a_: **Route**"), "annotation-layout", R, 50, /list item/],
  ["annotation-layout, Avoid as a list item", replace(R, "_Avoid_: Segment, Hop, Stage", "- _Avoid_: Segment, Hop, Stage"), "annotation-layout", R, 16],
  ["syntax, text after the list", replace(R, "- _Is a_: **Route**", "- _Is a_: **Route**\nIt keeps the Tracking ID."), "syntax", R, 51],
  ["syntax, text after Avoid", replace(R, "_Avoid_: Segment, Hop, Stage", "_Avoid_: Segment, Hop, Stage\nA Leg never changes Vessel."), "syntax", R, 17],
  ["ungrouped-term", replace(R, "## Language\n", "## Language\n\n**Plan**: What Routing makes for a **Cargo**.\n"), "ungrouped-term", R, 7],
  ["no-language-section", replace("locations/GLOSSARY.md", "## Language", "## Terms"), "no-language-section", "locations/GLOSSARY.md", 1],
  ["replacement-without-deprecation", replace("booking/GLOSSARY.md", "- _Status_: deprecated\n- _Replaced by_", "- _Replaced by_"), "replacement-without-deprecation", "booking/GLOSSARY.md", 32],
  ["title-mismatch", replace("voyages/GLOSSARY.md", "# Voyage Scheduling", "# Voyages"), "title-mismatch", "voyages/GLOSSARY.md", 1],
  ["glossary-missing", (files) => delete files["billing/GLOSSARY.md"], "glossary-missing", "GLOSSARY-MAP.md", 12],
  ["glossary-unlisted", (files) => (files["customs/GLOSSARY.md"] = "# Customs\n\n## Language\n\n### Holds\n\n**Hold**: An order to keep a cargo.\n"), "glossary-unlisted", "customs/GLOSSARY.md", 1],
  ["duplicate-context", replace("GLOSSARY-MAP.md", "- [Routing](routing/GLOSSARY.md) `routing` (core)\n", "- [Routing](routing/GLOSSARY.md) `routing` (core)\n- [Routing](routing/GLOSSARY.md) `routing` (core)\n"), "duplicate-context", "GLOSSARY-MAP.md", 9],
  ["unknown-map-section", replace("GLOSSARY-MAP.md", "## Relationships", "## Context relationships"), "unknown-map-section", "GLOSSARY-MAP.md", 22, /Did you mean "## Relationships"/],
  ["summary-mismatch", replace("GLOSSARY-MAP.md", "`routing` (core)", "`routing` (core) — Plans journeys."), "summary-mismatch", "GLOSSARY-MAP.md", 8],
  ["prose-relationship", (files) => (files[R] += "\n## Relationships\n\n- An **Itinerary** has one or more **Leg**s.\n- A **Route Candidate** is tested by **Satisfies**.\n"), "prose-relationship", R, 69, /_Refers to_: is tested by \*\*Satisfies\*\*/],
];
for (const [name, edit, code, file, line, message] of cases) {
  test(`format lint: ${name}`, async () => {
    const diagnostics = await broken(edit);
    const d = found(diagnostics, code, file, line);
    assert.ok(d, `${code} at ${file}:${line}; got ${diagnostics.filter((x) => x.code === code).map((x) => `${x.file}:${x.line}`).join(", ") || "none"}`);
    if (message) assert.match(d.message, message);
  });
}

test("the canonical example trips none of the format's own rules", async () => {
  assert.deepEqual(await broken(() => {}).then((ds) => ds.filter((d) => d.severity !== "info").map((d) => d.code).sort()), ["deprecated-without-replacement", "orphan-term", "undefined-mention", "unrelated-mention", "uses-deprecated"]);
});

test("sentences in an old ## Relationships section become suggested relation lines", () => {
  assert.equal(suggestRelationLine(" has one or more ", "Copy"), "- _Has_: one or more **Copy**");
  assert.equal(suggestRelationLine(" is a kind of ", "Loan"), "- _Is a_: **Loan**");
  assert.equal(suggestRelationLine(" is made to exactly one ", "Member"), "- _Refers to_: is made to exactly one **Member**");
  assert.equal(suggestRelationLine(" creates a ", "Loan"), "- _Produces_: creates **Loan**");
});

test("migrate reads one standard-format file on its own", async () => {
  const dir = mkdtempSync(join(tmpdir(), "clarity-02-"));
  try {
    mkdirSync(join(dir, "lending"));
    const path = join(dir, "lending", "GLOSSARY.md");
    writeFileSync(path, "# Lending\n\n## Language\n\n### Loans\n\n**Loan**: The lending of one **Copy** to a **Member**.\n_Avoid_: Copy\n\n**Copy**: One physical example.\n\n**Fine**: Money owed.\n\n## Relationships\n\n- A **Loan** is for exactly one **Copy**.\n");
    const { model, diagnostics } = check(await loadFile(path));
    assert.equal(model.terms.length, 3);
    assert.deepEqual(diagnostics.filter((d) => d.severity === "error"), []);
    assert.deepEqual(diagnostics.map((d) => d.code).sort(), ["avoid-collides", "orphan-term", "orphan-term", "prose-relationship", "undefined-mention"]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
