// node --test
// Fidelity and lint against the canonical example, then every format-specific rule: the model is
// broken in a scratch copy in each way the format invites, and the adapter must name the file and line.

import assert from "node:assert/strict";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { CANONICAL_DIR, compare, compareDiagnostics, loadCanonical } from "../../core/src/fidelity.mjs";
import { check } from "../../core/src/model.mjs";
import { load as loadYaml } from "../00-yaml/adapter.mjs";
import { load, parseClassDiagram, parseMapDiagram } from "./adapter.mjs";
import { generate } from "./generate.mjs";

const MODEL = fileURLToPath(new URL("./model/", import.meta.url));

/** A scratch copy of model/ with some files edited: { "booking/GLOSSARY.md": (text) => text }. */
async function broken(edits) {
  const dir = mkdtempSync(join(tmpdir(), "clarity-03-"));
  try {
    cpSync(MODEL, dir, { recursive: true });
    for (const [file, edit] of Object.entries(edits)) {
      mkdirSync(join(dir, file, ".."), { recursive: true });
      const before = existsSync(join(dir, file)) ? readFileSync(join(dir, file), "utf8") : "";
      const after = edit(before);
      if (after === null) rmSync(join(dir, file));
      else {
        assert.notEqual(after, before, `the edit to ${file} changed nothing`);
        writeFileSync(join(dir, file), after);
      }
    }
    const raw = await load(dir);
    return { ...check(raw), fromAdapter: raw.diagnostics, dir };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** The line number of the first line of `file` that contains `needle`. */
const lineOf = (text, needle) => text.split("\n").findIndex((l) => l.includes(needle)) + 1;
const fileText = (file) => readFileSync(join(MODEL, file), "utf8");

/** Assert that exactly one diagnostic with this code was reported, at this file and line. */
function expectOne(diagnostics, code, file, line, pattern) {
  const found = diagnostics.filter((d) => d.code === code);
  assert.equal(found.length, 1, `expected one ${code}, got ${found.length}: ${JSON.stringify(diagnostics.filter((d) => d.severity !== "info"), null, 1)}`);
  assert.equal(found[0].file, file);
  assert.equal(found[0].line, line);
  if (pattern) assert.match(found[0].message, pattern);
  return found[0];
}

const addLine = (after, line) => (text) => text.replace(`${after}\n`, `${after}\n${line}\n`);

// ---------------------------------------------------------------------------------------------

test("fidelity: every field of the canonical example survives", async () => {
  const canonical = await loadCanonical();
  const { model } = check(await load(MODEL));
  const result = compare(canonical, model);
  assert.deepEqual(result.mismatches, []);
  assert.equal(model.terms.length, 86);
  assert.equal(model.terms.reduce((n, t) => n + t.relations.length, 0), 109);
});

test("lint: the same findings as the YAML baseline, each at the line of its term or relation", async () => {
  const canonical = check(await loadYaml(CANONICAL_DIR)).diagnostics;
  const raw = await load(MODEL);
  assert.deepEqual(raw.diagnostics, [], "the adapter itself has nothing to report on the example");
  const { diagnostics } = check(raw);
  assert.deepEqual(compareDiagnostics(canonical, diagnostics), { missing: [], extra: [] });
  assert.equal(diagnostics.filter((d) => d.severity === "error").length, 0);
  assert.equal(diagnostics.filter((d) => d.severity === "warning").length, 5);

  const at = (code) => diagnostics.find((d) => d.code === code);
  // A finding about a relation points into the diagram; a finding about a term points at its definition.
  const billing = fileText("billing/GLOSSARY.md");
  assert.deepEqual([at("unrelated-mention").file, at("unrelated-mention").line], ["billing/GLOSSARY.md", lineOf(billing, "`handling/Unload`")]);
  assert.deepEqual([at("deprecated-without-replacement").file, at("deprecated-without-replacement").line], ["billing/GLOSSARY.md", lineOf(billing, "**Surcharge**:")]);
  assert.deepEqual([at("orphan-term").file, at("orphan-term").line], ["tracking/GLOSSARY.md", lineOf(fileText("tracking/GLOSSARY.md"), "**Dwell Time**:")]);
  assert.deepEqual([at("uses-deprecated").file, at("uses-deprecated").line], ["voyages/GLOSSARY.md", lineOf(fileText("voyages/GLOSSARY.md"), "**Schedule**:")]);
});

test("every term and every relation has a source line that holds it", async () => {
  const { model } = check(await load(MODEL));
  for (const term of model.terms) {
    const lines = fileText(term.source.file).split("\n");
    assert.ok(lines[term.source.line - 1].startsWith(`**${term.name}**:`), `${term.id} -> ${term.source.file}:${term.source.line}`);
    for (const r of term.relations) {
      assert.ok(lines[r.source.line - 1].includes(term.name), `${term.id} relation -> ${r.source.file}:${r.source.line}`);
    }
  }
});

test("generate.mjs reproduces model/ exactly", async () => {
  for (const [path, text] of generate(await loadCanonical())) assert.equal(fileText(path), text, path);
});

// ---------------------------------------------------------------------------------------------
// The subset parser on its own.

const lines = (text) => text.split("\n").map((t, i) => ({ text: t, line: i + 1 }));

test("class diagram subset: the five arrows, cardinality, label, backticked names", () => {
  const { relations, classes, problems } = parseClassDiagram(
    lines(
      [
        "classDiagram",
        "  direction LR",
        "  %% a comment",
        "  class `Dwell Time`",
        "  Port --|> Location",
        '  Itinerary *-- "1..*" Leg',
        '  Leg --> "1" `voyages/Voyage` : is sailed on',
        "  Misrouted ..|> `booking/Cargo`",
        "  Book ..> `Booking Confirmation`",
        '  Location *-- "1" `UN/LOCODE` : is identified by',
      ].join("\n"),
    ),
  );
  assert.deepEqual(problems, []);
  assert.deepEqual(classes, [{ name: "Dwell Time", line: 4 }]);
  assert.deepEqual(relations.map((r) => [r.source, r.type, r.cardinality ?? null, r.target, r.label ?? null, r.line]), [
    ["Port", "is-a", null, "Location", null, 5],
    ["Itinerary", "has", "1..*", "Leg", null, 6],
    ["Leg", "references", "1", "voyages/Voyage", "is sailed on", 7],
    ["Misrouted", "state-of", null, "booking/Cargo", null, 8],
    ["Book", "produces", null, "Booking Confirmation", null, 9],
    ["Location", "has", "1", "UN/LOCODE", "is identified by", 10],
  ]);
});

test("class diagram subset: valid Mermaid that is not data is refused, with the reason", () => {
  const cases = [
    ["Location <|-- Port", "unknown-arrow", /source on the left/],
    ["Voyage o-- Vessel", "unknown-arrow", /Aggregation/],
    ["Leg -- Voyage", "unknown-arrow", /no type/],
    ["Leg <--> Voyage", "unknown-arrow", /one direction/],
    ['Itinerary "1" *-- "1..*" Leg', "source-cardinality", /target end/],
    ["class Cargo {", "syntax", /Class bodies/],
    ["<<entity>> Cargo", "syntax", /_Kind_/],
    ['class routeSpec["Route Specification"]', "syntax", /named by the term's own name/],
    ["note for Cargo \"the goods\"", "syntax", /holds no data/],
    ["namespace Booking {", "syntax", /holds no data/],
    ["Route Specification *-- Origin", "syntax", /backticks/],
    ["Cargo-->Itinerary", "syntax", /space on both sides/],
    ["Cargo --> `Route Specification", "syntax", /not closed/],
    ["Cargo --> Itinerary : is assigned: maybe", "unsupported-label", /Mermaid rejects/],
    ["Cargo --> note", "unsupported-name", /keyword/],
    ["Cargo --> `List~Leg~`", "unsupported-name", /generics/],
    ["direction sideways", "syntax", /LR, RL, TB, BT/],
  ];
  for (const [line, code, pattern] of cases) {
    const { problems, relations } = parseClassDiagram(lines(`classDiagram\n  ${line}`));
    assert.equal(problems.length, 1, line);
    assert.equal(problems[0].code, code, line);
    assert.equal(problems[0].line, 2);
    assert.match(problems[0].message, pattern, line);
    assert.equal(relations.length, 0);
  }
});

test("map diagram subset: nodes and edges, styling skipped", () => {
  const { nodes, edges, problems } = parseMapDiagram(
    lines('flowchart LR\n  booking["Booking"]\n  feed(["Carrier Schedule Feed"])\n  classDef core stroke-width:3px\n  booking -->|customer-supplier| routing\n  locations <-->|shared-kernel| booking'),
  );
  assert.deepEqual(problems, []);
  assert.deepEqual(nodes.map((n) => [n.id, n.label]), [["booking", "Booking"], ["feed", "Carrier Schedule Feed"]]);
  assert.deepEqual(edges.map((e) => [e.from, e.to, e.pattern, e.symmetric]), [["booking", "routing", "customer-supplier", false], ["locations", "booking", "shared-kernel", true]]);
});

// ---------------------------------------------------------------------------------------------
// Drift between the glossary and the diagrams.

const ROUTING = "routing/GLOSSARY.md";
const routing = fileText(ROUTING);
const SAILED = '  Leg --> "1" `voyages/Voyage` : is sailed on';

test("unknown-class: a diagram names a term the glossary lacks", async () => {
  const { diagnostics } = await broken({ [ROUTING]: addLine(SAILED, "  Leg --> Waypoint : passes") });
  expectOne(diagnostics, "unknown-class", ROUTING, lineOf(routing, SAILED) + 1, /Routing defines no such term/);
});

test("unknown-class: a term is renamed in the glossary and not in the diagram", async () => {
  const { diagnostics } = await broken({ [ROUTING]: (t) => t.replace("**Transshipment**:", "**Transfer Point**:") });
  const found = diagnostics.filter((d) => d.code === "unknown-class");
  assert.deepEqual(found.map((d) => d.line), [lineOf(routing, "Itinerary *-- \"0..*\" Transshipment"), lineOf(routing, "Transshipment --> Leg"), lineOf(routing, "--> Transshipment : limits")]);
});

test("unknown-class: a stub for a term its context does not define", async () => {
  const { diagnostics } = await broken({ [ROUTING]: (t) => t.replace("`voyages/Voyage`", "`voyages/Sailing`") });
  expectOne(diagnostics, "unknown-class", ROUTING, lineOf(routing, SAILED), /Voyage Scheduling defines no term "Sailing"/);
});

test("unknown-class: a term of another context written without its context", async () => {
  const { diagnostics } = await broken({ [ROUTING]: (t) => t.replace("`voyages/Voyage`", "Voyage") });
  expectOne(diagnostics, "unknown-class", ROUTING, lineOf(routing, SAILED), /written `voyages\/Voyage`/);
});

test("unknown-class: wrong case gets a suggestion", async () => {
  const { diagnostics } = await broken({ [ROUTING]: (t) => t.replace("Transshipment --> Leg", "Transshipment --> leg") });
  expectOne(diagnostics, "unknown-class", ROUTING, lineOf(routing, "Transshipment --> Leg"), /Did you mean "Leg"/);
});

test("relation-in-wrong-diagram: a relation drawn under a heading that does not define its source", async () => {
  const { diagnostics, model } = await broken({ [ROUTING]: addLine("  Reroute --|> Route", "  Leg --> Transshipment : ends at") });
  expectOne(diagnostics, "relation-in-wrong-diagram", ROUTING, lineOf(routing, "  Reroute --|> Route") + 1, /### Itineraries/);
  // The fact is unambiguous, so it is still loaded: the error is about where it is written.
  assert.ok(model.terms.find((t) => t.id === "routing/leg").relations.some((r) => r.label === "ends at"));
});

test("duplicate-relation: the same relation drawn in two diagrams", async () => {
  const { diagnostics, model } = await broken({ [ROUTING]: addLine("  Reroute --|> Route", "  Transshipment --> Leg : joins two") });
  const line = lineOf(routing, "  Reroute --|> Route") + 1;
  expectOne(diagnostics, "duplicate-relation", ROUTING, line, new RegExp(`already drawn at routing/GLOSSARY.md:${lineOf(routing, "Transshipment --> Leg")}`));
  expectOne(diagnostics, "relation-in-wrong-diagram", ROUTING, line);
  assert.equal(model.terms.find((t) => t.id === "routing/transshipment").relations.length, 1);
});

test("two relations between the same terms with different labels are not duplicates", async () => {
  const { model } = check(await load(MODEL));
  const toLocation = model.terms.find((t) => t.id === "routing/leg").relations.filter((r) => r.target === "locations/location");
  assert.deepEqual(toLocation.map((r) => r.label), ["loads at", "unloads at"]);
});

test("foreign-source: a relation that starts at another context's term", async () => {
  const { diagnostics } = await broken({ [ROUTING]: addLine(SAILED, "  `voyages/Voyage` --> Leg : carries") });
  expectOne(diagnostics, "foreign-source", ROUTING, lineOf(routing, SAILED) + 1, /voyages\/GLOSSARY.md/);
});

test("unknown-arrow and source-cardinality point at the line", async () => {
  const { diagnostics, model } = await broken({
    [ROUTING]: (t) => t.replace("`Route Candidate` --|> Itinerary", "Itinerary <|-- `Route Candidate`").replace('Itinerary *-- "1..*" Leg', 'Itinerary "1" *-- "1..*" Leg'),
  });
  expectOne(diagnostics, "unknown-arrow", ROUTING, lineOf(routing, "`Route Candidate` --|> Itinerary"), /Child --\|> Parent/);
  expectOne(diagnostics, "source-cardinality", ROUTING, lineOf(routing, 'Itinerary *-- "1..*" Leg'));
  assert.equal(model.terms.find((t) => t.id === "routing/route-candidate").relations.length, 0);
});

test("term-not-drawn: a term added to the glossary and to no diagram", async () => {
  const added = "**Detour**: A **Leg** added to an **Itinerary** to avoid a closed **Location**.\n_Kind_: value\n\n";
  const { diagnostics } = await broken({ [ROUTING]: (t) => t.replace("### Routing\n", `${added}### Routing\n`) });
  expectOne(diagnostics, "term-not-drawn", ROUTING, lineOf(routing, "### Routing"), /add the line "class Detour" there/);
  // Saying so on purpose silences it.
  const { diagnostics: quiet } = await broken({ [ROUTING]: (t) => addLine(SAILED, "  class Detour")(t.replace("### Routing\n", `${added}### Routing\n`)) });
  assert.equal(quiet.filter((d) => d.code === "term-not-drawn").length, 0);
});

test("stray-class: a term declared on its own under another heading", async () => {
  const { diagnostics } = await broken({ [ROUTING]: addLine(SAILED, "  class Reroute") });
  expectOne(diagnostics, "stray-class", ROUTING, lineOf(routing, SAILED) + 1, /### Routing/);
});

test("duplicate-diagram: a second class diagram under one heading, unless it is marked as an illustration", async () => {
  const second = "```mermaid\nclassDiagram\n  Route ..> Itinerary\n```\n\n";
  const at = lineOf(routing, "**Route Candidate**:");
  const { diagnostics } = await broken({ [ROUTING]: (t) => t.replace("**Route Candidate**:", `${second}**Route Candidate**:`) });
  expectOne(diagnostics, "duplicate-diagram", ROUTING, at, /%% illustration/);
  const marked = second.replace("classDiagram", "%% illustration\nclassDiagram");
  const { fromAdapter } = await broken({ [ROUTING]: (t) => t.replace("**Route Candidate**:", `${marked}**Route Candidate**:`) });
  assert.deepEqual(fromAdapter, []);
});

test("other diagrams are left alone: another diagram type under a group, any diagram outside ## Language", async () => {
  const sequence = "```mermaid\nsequenceDiagram\n  Clerk->>Routing: Route\n```\n\n";
  const outside = "\n## Notes\n\n```mermaid\nclassDiagram\n  Anything --> Whatever\n```\n";
  const { fromAdapter, model } = await broken({ [ROUTING]: (t) => `${t.replace("**Route Candidate**:", `${sequence}**Route Candidate**:`)}${outside}` });
  assert.deepEqual(fromAdapter, []);
  assert.equal(model.terms.filter((t) => t.context === "routing").length, 11);
});

test("redundant-prefix: an own term written with its context", async () => {
  const { diagnostics, model } = await broken({ [ROUTING]: (t) => t.replace("Transshipment --> Leg", "Transshipment --> `routing/Leg`") });
  expectOne(diagnostics, "redundant-prefix", ROUTING, lineOf(routing, "Transshipment --> Leg"));
  assert.equal(model.terms.find((t) => t.id === "routing/transshipment").relations[0].target, "routing/leg");
});

test("unknown-annotation: relations written as text under a term are not read", async () => {
  const { diagnostics } = await broken({ [ROUTING]: (t) => t.replace("_Avoid_: Segment, Hop, Stage\n", "_Avoid_: Segment, Hop, Stage\n_Has_: Waypoint\n") });
  expectOne(diagnostics, "unknown-annotation", ROUTING, lineOf(routing, "_Avoid_: Segment, Hop, Stage") + 1, /drawn in the diagram/);
});

test("a dangling replacement and a deleted target are caught by the core at the right line", async () => {
  const { diagnostics } = await broken({ [ROUTING]: (t) => t.replace(/\*\*Leg\*\*: [^]*?_Kind_: value\n\n/, "") });
  const unknown = diagnostics.filter((d) => d.code === "unknown-class");
  assert.ok(unknown.some((d) => d.file === ROUTING && d.line === lineOf(routing, 'Itinerary *-- "1..*" Leg')));
  assert.ok(unknown.some((d) => d.file === "tracking/GLOSSARY.md" && /Routing defines no term "Leg"/.test(d.message)));
});

// ---------------------------------------------------------------------------------------------
// The map.

const MAP = "GLOSSARY-MAP.md";
const map = fileText(MAP);

test("map-diagram-stale: the picture and the Relationships list disagree", async () => {
  const blockStart = lineOf(map, "flowchart LR") - 1;
  // A relationship removed from the list only.
  let { diagnostics } = await broken({ [MAP]: (t) => t.replace(/- \*\*Booking → Billing\*\*[^\n]*\n/, "") });
  expectOne(diagnostics, "map-diagram-stale", MAP, lineOf(map, "booking -->|customer-supplier| billing"), /not in the Relationships list/);
  // A relationship added to the list only.
  ({ diagnostics } = await broken({ [MAP]: (t) => t.replace("- **Locations ↔ Booking**", "- **Routing → Billing** (customer-supplier): Itinerary.\n- **Locations ↔ Booking**") }));
  expectOne(diagnostics, "map-diagram-stale", MAP, blockStart, /lacks routing -> billing/);
  // A pattern changed in the list only.
  ({ diagnostics } = await broken({ [MAP]: (t) => t.replace("**Handling → Tracking** (published-language)", "**Handling → Tracking** (open-host-service)") }));
  expectOne(diagnostics, "map-diagram-stale", MAP, lineOf(map, "handling -->|published-language| tracking"), /says open-host-service/);
  // A direction turned round in the picture only.
  ({ diagnostics } = await broken({ [MAP]: (t) => t.replace("routing -->|customer-supplier| tracking", "tracking -->|customer-supplier| routing") }));
  assert.equal(diagnostics.filter((d) => d.code === "map-diagram-stale" && /has routing upstream/.test(d.message)).length, 1);
});

test("the map: a missing picture, a missing glossary, an unlisted glossary, a title that differs", async () => {
  let { diagnostics } = await broken({ [MAP]: (t) => t.replace(/```mermaid\nflowchart[^]*?```\n/, "") });
  expectOne(diagnostics, "map-diagram-missing", MAP, undefined);
  ({ diagnostics } = await broken({ "billing/GLOSSARY.md": () => null }));
  expectOne(diagnostics, "missing-glossary", MAP, lineOf(map, "[Billing]"));
  ({ diagnostics } = await broken({ "customs/GLOSSARY.md": () => "# Customs\n\nHolds.\n\n## Language\n\n**Hold**: A stop.\n" }));
  expectOne(diagnostics, "unlisted-glossary", "customs/GLOSSARY.md", 1);
  ({ diagnostics } = await broken({ "voyages/GLOSSARY.md": (t) => t.replace("# Voyage Scheduling", "# Voyages") }));
  expectOne(diagnostics, "title-mismatch", "voyages/GLOSSARY.md", 1);
});

// ---------------------------------------------------------------------------------------------
// Real Mermaid, when the prototype's dependencies are installed.

const installed = existsSync(fileURLToPath(new URL("./node_modules/mermaid/package.json", import.meta.url))) && existsSync(fileURLToPath(new URL("./node_modules/jsdom/package.json", import.meta.url)));

test("mermaid-check: real Mermaid parses every block and reads it as the adapter does", { skip: installed ? false : "run `npm install` in this directory" }, async () => {
  const { mermaidCheck } = await import("./mermaid-check.mjs");
  const out = [];
  const code = await mermaidCheck({ modelDir: MODEL, flags: new Set(), args: [], print: (t) => out.push(t) });
  assert.equal(code, 0, out.join("\n"));
  assert.match(out.join("\n"), /parsed 21 blocks \(19 relation diagrams, 1 map, 1 illustrations\): 0 failed/);
});

test("mermaid-check: a block Mermaid rejects is reported at its line", { skip: installed ? false : "run `npm install` in this directory" }, async () => {
  const { mermaidCheck } = await import("./mermaid-check.mjs");
  const dir = mkdtempSync(join(tmpdir(), "clarity-03-"));
  try {
    cpSync(MODEL, dir, { recursive: true });
    // `Leg --> Voyage : a; b` passes no check but Mermaid's own; an illustration is checked too.
    writeFileSync(join(dir, MAP), readFileSync(join(dir, MAP), "utf8").replace("Action ..> Result : produces", "Action ..> Result : produces; sometimes"));
    const out = [];
    const code = await mermaidCheck({ modelDir: dir, flags: new Set(), args: [], print: (t) => out.push(t) });
    assert.equal(code, 1);
    assert.match(out.join("\n"), new RegExp(`FAIL  GLOSSARY-MAP.md:${lineOf(map, "Action ..> Result")}`));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
