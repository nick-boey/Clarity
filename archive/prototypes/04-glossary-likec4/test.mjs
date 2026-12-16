import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import { CANONICAL_DIR, compare, compareDiagnostics, loadCanonical } from "../../core/src/fidelity.mjs";
import { check } from "../../core/src/model.mjs";
import { load as loadYaml } from "../00-yaml/adapter.mjs";
import { elementId, load } from "./adapter.mjs";

const here = fileURLToPath(new URL("./", import.meta.url));
const dir = join(here, "model");
const scratch = mkdtempSync(join(tmpdir(), "clarity-04-"));
after(() => rmSync(scratch, { recursive: true, force: true }));

/** A copy of model/ with one thing changed, loaded and checked. */
async function broken(name, change) {
  const copy = join(scratch, name);
  cpSync(dir, copy, { recursive: true });
  const edit = (file, from, to) => {
    const before = readFileSync(join(copy, file), "utf8");
    assert.ok(before.includes(from), `${file} contains ${JSON.stringify(from)}`);
    writeFileSync(join(copy, file), before.replace(from, to));
  };
  change(edit, copy);
  return check(await load(copy)).diagnostics;
}
const lineOf = (file, text) => readFileSync(join(dir, file), "utf8").split("\n").findIndex((l) => l.includes(text)) + 1;
const found = (diagnostics, code) => diagnostics.filter((d) => d.code === code).map((d) => `${d.file}:${d.line}`);
const files = (root) => readdirSync(root).sort().flatMap((n) => (statSync(join(root, n)).isDirectory() ? files(join(root, n)) : [join(root, n)]));

test("the example loads with exactly the planted findings, each with a file and a line", async () => {
  const { model, diagnostics } = check(await load(dir));
  assert.equal(model.contexts.length, 7);
  assert.equal(model.terms.length, 86);
  assert.equal(model.terms.reduce((n, t) => n + t.relations.length, 0), 109);
  assert.equal(diagnostics.filter((d) => d.severity === "error").length, 0);
  assert.deepEqual(
    diagnostics.filter((d) => d.severity === "warning").map((d) => `${d.code} ${d.term}`).sort(),
    [
      "deprecated-without-replacement billing/surcharge",
      "orphan-term tracking/dwell-time",
      "undefined-mention voyages/capacity",
      "unrelated-mention billing/demurrage",
      "uses-deprecated voyages/schedule",
    ],
  );
  for (const d of diagnostics) assert.ok(d.file && d.line, `${d.code} has a file and line`);
});

test("fidelity: every field of the canonical example survives, and no lint finding is lost or invented", async () => {
  const actual = check(await load(dir));
  const result = compare(await loadCanonical(), actual.model);
  assert.deepEqual(result.mismatches, []);
  assert.equal(result.matched, result.fields);
  const canonical = check(await loadYaml(CANONICAL_DIR));
  assert.deepEqual(compareDiagnostics(canonical.diagnostics, actual.diagnostics), { missing: [], extra: [] });
});

test("findings point at the file that holds the thing: definitions in the glossary, relations in LikeC4", async () => {
  const { model, diagnostics } = check(await load(dir));
  const at = (code) => found(diagnostics, code)[0];
  assert.equal(at("orphan-term"), `tracking/GLOSSARY.md:${lineOf("tracking/GLOSSARY.md", "**Dwell Time**")}`);
  assert.match(at("unrelated-mention"), /^billing\/billing\.c4:\d+$/);
  const leg = model.terms.find((t) => t.id === "routing/leg");
  assert.equal(`${leg.source.file}:${leg.source.line}`, `routing/GLOSSARY.md:${lineOf("routing/GLOSSARY.md", "**Leg**:")}`);
  assert.equal(`${leg.relations[0].source.file}:${leg.relations[0].source.line}`, `routing/routing.c4:${lineOf("routing/routing.c4", "voyages.voyage 'is sailed on'")}`);
});

test("generate.mjs writes model/ exactly as it is committed", () => {
  const out = join(scratch, "generated");
  execFileSync(process.execPath, [join(here, "generate.mjs"), out]);
  assert.deepEqual(files(out).map((f) => relative(out, f)), files(dir).map((f) => relative(dir, f)));
  for (const f of files(dir)) assert.equal(readFileSync(join(out, relative(dir, f)), "utf8"), readFileSync(f, "utf8"), relative(dir, f));
  assert.equal(readFileSync(join(dir, "_spec.c4"), "utf8"), readFileSync(join(here, "template/_spec.c4"), "utf8"));
});

test("element identifiers: the slug of the name, with an underscore where LikeC4 would refuse it", () => {
  assert.equal(elementId("Route Specification"), "route-specification");
  assert.equal(elementId("UN/LOCODE"), "un-locode");
  assert.equal(elementId("Order"), "_order");
  assert.equal(elementId("View"), "_view");
  assert.equal(elementId("3PL"), "_3pl");
});

test("drift: a term defined in the glossary with no element", async () => {
  const d = await broken("no-element", (edit) => edit("booking/GLOSSARY.md", "### Customers", "**Hazardous Cargo**: A **Cargo** whose contents need special handling.\n\n### Customers"));
  assert.deepEqual(found(d, "term-without-element"), [`booking/GLOSSARY.md:${lineOf("booking/GLOSSARY.md", "### Customers")}`]);
});

test("drift: an element with no term in the glossary", async () => {
  const d = await broken("no-term", (edit) => edit("routing/routing.c4", "    leg = value 'Leg' {", "    detour = concept 'Detour'\n\n    leg = value 'Leg' {"));
  assert.deepEqual(found(d, "element-without-term"), [`routing/routing.c4:${lineOf("routing/routing.c4", "leg = value 'Leg'")}`]);
});

test("drift: the element's title is not the term's name", async () => {
  const d = await broken("title", (edit) => edit("routing/routing.c4", "leg = value 'Leg'", "leg = value 'Legs'"));
  assert.deepEqual(found(d, "title-mismatch"), [`routing/routing.c4:${lineOf("routing/routing.c4", "leg = value 'Leg'")}`]);
});

test("drift: a definition moved to another context while its element stayed behind", async () => {
  const d = await broken("moved", (edit, copy) => {
    const from = join(copy, "booking/GLOSSARY.md");
    const lines = readFileSync(from, "utf8").split("\n");
    const start = lines.findIndex((l) => l.startsWith("**Tracking ID**:"));
    const end = lines.findIndex((l, i) => i > start && l === "");
    const moved = lines.splice(start, end - start + 1);
    writeFileSync(from, lines.join("\n"));
    edit("tracking/GLOSSARY.md", "## Language\n", `## Language\n\n### Identity\n\n${moved.join("\n")}`);
  });
  assert.deepEqual(found(d, "wrong-context"), [`booking/booking.c4:${lineOf("booking/booking.c4", "tracking-id = ")}`]);
  assert.deepEqual(found(d, "term-without-element"), []);
});

test("a relation kind that is not in the template is refused, by LikeC4 and by the adapter", async () => {
  const line = lineOf("routing/routing.c4", "-[has]-> leg");
  const owns = await broken("owns", (edit) => edit("routing/routing.c4", "-[has]-> leg", "-[owns]-> leg"));
  assert.deepEqual(found(owns, "likec4"), [`routing/routing.c4:${line}`]);
  const bare = await broken("bare", (edit) => edit("routing/routing.c4", "-[has]-> leg", "-> leg"));
  assert.deepEqual(found(bare, "unknown-relation-kind"), [`routing/routing.c4:${line}`]);
});

test("a relation to an element that does not exist is LikeC4's error, at the line of the relation", async () => {
  const d = await broken("dangling", (edit) => edit("routing/routing.c4", "-[is-a]-> itinerary", "-[is-a]-> itinery"));
  assert.ok(found(d, "likec4").includes(`routing/routing.c4:${lineOf("routing/routing.c4", "-[is-a]-> itinerary")}`));
});

test("a cardinality outside the four allowed is an error at the line of the relation", async () => {
  const d = await broken("cardinality", (edit) => edit("routing/routing.c4", "-[has]-> leg { technology '1..*' }", "-[has]-> leg { technology 'many' }"));
  assert.deepEqual(found(d, "invalid-value"), [`routing/routing.c4:${lineOf("routing/routing.c4", "-[has]-> leg")}`]);
});

test("a syntax error is reported once; what follows from it is held back", async () => {
  const d = await broken("syntax", (edit) => edit("routing/routing.c4", "    leg = value 'Leg' {", "    leg = value 'Leg'"));
  const errors = d.filter((x) => x.severity === "error");
  assert.deepEqual(errors.map((x) => x.code), ["likec4"]);
  assert.equal(found(d, "checks-skipped").length, 1);
  assert.ok(errors[0].message.length < 300, "the parser's list of alternatives is cut");
});

test("a LikeC4 keyword as an identifier gets a hint", async () => {
  const d = await broken("keyword", (edit) => {
    edit("booking/GLOSSARY.md", "### Customers", "**Order**: What a **Customer** sends.\n\n### Customers");
    edit("booking/booking.c4", "    cargo = entity 'Cargo'", "    order = entity 'Order'\n\n    cargo = entity 'Cargo'");
  });
  const [error] = d.filter((x) => x.code === "likec4" && x.severity === "error");
  assert.match(error.message, /write `_order`/);
});

test("meaning is written once: a description on a term's element, or a kind in the glossary, is flagged", async () => {
  const d = await broken("twice", (edit) => {
    edit("routing/routing.c4", "leg = value 'Leg' {", "leg = value 'Leg' {\n      description 'One stretch of an Itinerary.'");
    edit("routing/GLOSSARY.md", "_Avoid_: Segment, Hop, Stage", "_Avoid_: Segment, Hop, Stage\n_Kind_: entity");
  });
  assert.equal(found(d, "definition-in-likec4").length, 1);
  assert.equal(found(d, "kind-in-glossary").length, 1);
});
