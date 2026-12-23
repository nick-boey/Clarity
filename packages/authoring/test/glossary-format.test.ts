import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { check } from "@clarity/checking";
import { verbs } from "@clarity/model";
import type { Finding, Model, Severity, Term } from "@clarity/model";
import { contextMapMermaid } from "@clarity/viewing";
import { load, readGlossary, startModel } from "../src/glossary-format.ts";

const MAP = `# Shipping

Moving cargo.

## Contexts

- [Routing](routing/GLOSSARY.md) \`routing\` (core)
- [Voyages](voyages/GLOSSARY.md) \`voyages\` (supporting)

## Relationships

- **Routing -> Voyages**: Voyages.
`;
const VOYAGES = `# Voyages

Sailings.

## Language

### Sailing

**Voyage**: One sailing of a ship.
`;
const routing = (lines: string[]): string => `# Routing

Finding a way.

## Language

### Routes

**Itinerary**: The way a cargo is to go.
- _Avoid_: Route plan, Path
- _has_: one or more **Leg**

**Leg**: One stretch of an **Itinerary**.
${lines.join("\n")}
${lines.some((line) => line.includes("**Voyage**")) ? OUTSIDE : ""}`;
// What Routing declares when a line of it points at a Voyage.
const OUTSIDE = `
## From other contexts

### Voyages

- **Voyage**
`;

async function read(files: Record<string, string>): Promise<ReturnType<typeof check>> {
  const dir = mkdtempSync(join(tmpdir(), "clarity-"));
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
  return check(await load(dir));
}
const model = (lines: string[], extra: Record<string, string> = {}) =>
  read({
    "GLOSSARY-MAP.md": MAP,
    "routing/GLOSSARY.md": routing(lines),
    "voyages/GLOSSARY.md": VOYAGES,
    ...extra,
  });
const codes = (diagnostics: Finding[], severity?: Severity): string[] =>
  diagnostics.filter((d) => !severity || d.severity === severity).map((d) => d.code);
/** The findings but for a term that nothing uses, which a small model made for one test often has. */
const used = (diagnostics: Finding[]): Finding[] => diagnostics.filter((d) => d.code !== "orphan-term");
const term = (m: Model, name: string): Term => {
  const found = m.terms.find((t) => t.name === name);
  assert.ok(found, `there is no term "${name}"`);
  return found;
};

test("a glossary can list all its terms directly under Language", () => {
  const glossary = readGlossary(routing([]).replace("### Routes\n\n", ""), "routing/GLOSSARY.md");
  assert.deepEqual(glossary.groups, []);
  assert.deepEqual(
    glossary.terms.map(({ group }) => group),
    [null, null],
  );
  assert.deepEqual(glossary.diagnostics, []);
});

test("a glossary with groups still reports terms outside them", () => {
  const mixed = routing([])
    .replace("### Routes\n\n", "")
    .replace("**Leg**: One stretch", "### Routes\n\n**Leg**: One stretch");
  const glossary = readGlossary(mixed, "routing/GLOSSARY.md");
  assert.deepEqual(codes(glossary.diagnostics), ["ungrouped-term"]);
  assert.match(glossary.diagnostics[0].message, /Itinerary/);
});

test("a key that is not reserved is a verb, and the item is a relation told by it", async () => {
  const { model: m, diagnostics } = await model([
    "- _Kind_: value",
    "- _Is sailed on_: exactly one **Voyage** (Voyages)",
  ]);
  assert.deepEqual(codes(diagnostics), []);
  assert.deepEqual(term(m, "Itinerary").avoid, ["Route plan", "Path"]);
  const [relation] = term(m, "Leg").relations;
  assert.deepEqual(
    {
      type: relation.type,
      verb: relation.verb,
      target: relation.target,
      cardinality: relation.cardinality,
    },
    {
      type: "verb",
      verb: "is sailed on",
      target: "voyages/voyage",
      cardinality: "1",
    },
  );
  assert.equal(relation.source?.line, 15);
  assert.deepEqual(
    verbs(m).map((v) => [v.verb, v.uses]),
    [
      ["has", 1],
      ["is sailed on", 1],
    ],
  );
});

test("Is a and State of are reserved, and name only a term", async () => {
  const { model: m, diagnostics } = await model(["- _Is a_: **Itinerary**"]);
  assert.deepEqual(codes(diagnostics, "error"), []);
  assert.equal(term(m, "Leg").relations[0].type, "is-a");
  assert.equal(term(m, "Leg").relations[0].verb, undefined);
  const bad = await model(["- _State of_: exactly one **Itinerary**"]);
  assert.deepEqual(codes(bad.diagnostics, "error"), ["malformed-relation"]);
});

test("a slip in a reserved key is not read as a verb", async () => {
  const { diagnostics } = await model(["- _Staus_: proposed", "- _Synonyms_: Hop"]);
  const errors = diagnostics.filter((d) => d.severity === "error");
  assert.deepEqual(
    errors.map((d) => d.code),
    ["unknown-annotation", "unknown-annotation"],
  );
  assert.match(errors[0].message, /Did you mean "_Status_"/);
  assert.match(errors[1].message, /Did you mean "_Avoid_"/);
});

test("a word that looks like a reserved key is a verb when the line reads as a relation", async () => {
  const { model: m, diagnostics } = await model([
    "- _extends_: exactly one **Itinerary**",
    "- _kind of_: **Voyage** (Voyages)",
    "- _supersedes_: at most one **Itinerary**",
  ]);
  assert.deepEqual(codes(diagnostics, "error"), []);
  assert.deepEqual(codes(diagnostics, "warning"), []);
  assert.deepEqual(
    term(m, "Leg").relations.map((r) => [r.type, r.verb, r.target, r.cardinality]),
    [
      ["verb", "extends", "routing/itinerary", "1"],
      ["verb", "kind of", "voyages/voyage", undefined],
      ["verb", "supersedes", "routing/itinerary", "0..1"],
    ],
  );
});

test("a word that looks like a reserved key is a slip when the line is not a relation", async () => {
  for (const [line, meant] of [
    ["- _extends_: Itinerary", "Is a"],
    ["- _extends_: **Itinerary** and **Voyage**", "Is a"],
    ["- _status of_: several **Itinerary**", "State of"],
  ]) {
    const { model: m, diagnostics } = await model([line]);
    assert.deepEqual(codes(diagnostics, "error"), ["unknown-annotation"], line);
    assert.match(
      diagnostics.find((d) => d.code === "unknown-annotation")?.message ?? "",
      new RegExp(`Did you mean "_${meant}_"`),
    );
    assert.deepEqual(term(m, "Leg").relations, [], line);
  }
});

test("another spelling of a reserved key is a slip even when a term in bold follows", async () => {
  for (const [line, meant] of [
    ["- _is a kind of_: **Itinerary**", "Is a"],
    ["- _is-a_: **Itinerary**", "Is a"],
    ["- _state-of_: **Itinerary**", "State of"],
    ["- _superseded by_: **Itinerary**", "Replaced by"],
  ]) {
    const { model: m, diagnostics } = await model([line]);
    assert.deepEqual(codes(diagnostics, "error"), ["unknown-annotation"], line);
    assert.match(
      diagnostics.find((d) => d.code === "unknown-annotation")?.message ?? "",
      new RegExp(`Did you mean "_${meant}_"`),
    );
    assert.deepEqual(term(m, "Leg").relations, [], line);
  }
});

test("a verb written inside the value is reported with the line to write instead", async () => {
  const { diagnostics } = await model(["- _Refers to_: is sailed on exactly one **Voyage** (Voyages)"]);
  const [error] = diagnostics.filter((d) => d.severity === "error");
  assert.equal(error.code, "malformed-relation");
  assert.ok(error.message.includes(`write "- _is sailed on_: exactly one **Voyage** (Voyages)"`), error.message);
});

test("Avoid on a plain line is still read, and reported once for the file", async () => {
  const text = routing([]).replace("- _Avoid_: Route plan, Path", "_Avoid_: Route plan, Path");
  const { model: m, diagnostics } = await read({
    "GLOSSARY-MAP.md": MAP,
    "routing/GLOSSARY.md": text,
    "voyages/GLOSSARY.md": VOYAGES,
  });
  assert.deepEqual(term(m, "Itinerary").avoid, ["Route plan", "Path"]);
  assert.deepEqual(
    codes(diagnostics, "warning").filter((c) => c === "annotation-layout"),
    ["annotation-layout"],
  );
});

test("a directory with a map of its own is another model", async () => {
  const nested = {
    "examples/GLOSSARY-MAP.md": MAP,
    "examples/routing/GLOSSARY.md": routing([]),
  };
  const { diagnostics } = await model([], nested);
  assert.ok(!codes(diagnostics).includes("glossary-unlisted"));
  const loose = await model([], { "elsewhere/GLOSSARY.md": VOYAGES });
  assert.ok(codes(loose.diagnostics).includes("glossary-unlisted"));
});

test("a glossary under a path the map leaves out is not reported as unlisted", async () => {
  const map = `${MAP}\n## Left out\n\n- \`fixtures/\` — Test data.\n`;
  const files = {
    "GLOSSARY-MAP.md": map,
    "routing/GLOSSARY.md": routing([]),
    "voyages/GLOSSARY.md": VOYAGES,
    "fixtures/old/GLOSSARY.md": VOYAGES,
    "elsewhere/GLOSSARY.md": VOYAGES,
  };
  const { diagnostics } = await read(files);
  const unlisted = diagnostics.filter((d) => d.code === "glossary-unlisted").map((d) => d.file);
  assert.deepEqual(unlisted, ["elsewhere/GLOSSARY.md"]);
});

test("Renamed from gives a term its former names, in this context or another", async () => {
  const { model: m, diagnostics } = await model(["- _Renamed from_: Stretch, Sailing (Voyages)"]);
  assert.deepEqual(codes(diagnostics, "error"), []);
  assert.deepEqual(term(m, "Leg").renamedFrom, [
    { name: "Stretch", context: "routing" },
    { name: "Sailing", context: "voyages" },
  ]);
  const still = await model(["- _Renamed from_: Itinerary"]);
  assert.ok(codes(still.diagnostics, "warning").includes("renamed-from-current"));
  const slip = await model(["- _Supersedes_: Stretch"]);
  assert.match(
    slip.diagnostics.find((d) => d.code === "unknown-annotation")?.message ?? "",
    /Did you mean "_Renamed from_"/,
  );
});

test("a verb may be any word, even one that names something built into the language", async () => {
  const { model: m, diagnostics } = await model(["- _constructor_: exactly one **Itinerary**"]);
  assert.deepEqual(codes(diagnostics, "error"), []);
  assert.ok(verbs(m).some((v) => v.verb === "constructor"));
});

test("the map states the format version, and an unknown one is reported", async () => {
  const withVersion = (v: string): string => `---\nglossary-format: ${v}\n---\n\n${MAP}`;
  const files = (v: string): Record<string, string> => ({
    "GLOSSARY-MAP.md": withVersion(v),
    "routing/GLOSSARY.md": routing([]),
    "voyages/GLOSSARY.md": VOYAGES,
  });
  const known = await read(files("3"));
  assert.deepEqual(codes(used(known.diagnostics)), []);
  assert.equal(known.model.summary, "Moving cargo.");
  const unknown = await read(files("9"));
  assert.deepEqual(codes(unknown.diagnostics, "error"), ["unknown-format-version"]);
  assert.equal(unknown.diagnostics.find((d) => d.code === "unknown-format-version")?.line, 2);
});

test("front matter keeps every line's number, and the version is reported where it does not belong", async () => {
  const plain = await model(["- _has_: one or more **Nothing**"]);
  const fronted = await read({
    "GLOSSARY-MAP.md": `---\ntitle: Shipping\nglossary-format: "3"\ntags:\n  - domain\n---\n${MAP}`,
    "routing/GLOSSARY.md": `---\nglossary-format: 3\n---\n${routing(["- _has_: one or more **Nothing**"])}`,
    "voyages/GLOSSARY.md": VOYAGES,
  });
  assert.equal(fronted.model.name, "Shipping");
  assert.deepEqual(codes(fronted.diagnostics, "error"), codes(plain.diagnostics, "error"));
  const line = (found: Finding[]): number | undefined => found.find((d) => d.severity === "error")?.line;
  assert.equal(line(fronted.diagnostics), (line(plain.diagnostics) ?? 0) + 3);
  const misplaced = fronted.diagnostics.filter((d) => d.code === "format-version-misplaced");
  assert.deepEqual(
    misplaced.map((d) => [d.file, d.line]),
    [["routing/GLOSSARY.md", 2]],
  );
  const inBody = await read({
    "GLOSSARY-MAP.md": MAP.replace("## Contexts", "- _Format version_: 3\n\n## Contexts"),
    "routing/GLOSSARY.md": routing([]),
    "voyages/GLOSSARY.md": VOYAGES,
  });
  assert.match(
    inBody.diagnostics.find((d) => d.code === "format-version-misplaced")?.message ?? "",
    /glossary-format: 3/,
  );
  const open = await read({
    "GLOSSARY-MAP.md": `---\nglossary-format: 3\n${MAP}`,
    "routing/GLOSSARY.md": routing([]),
    "voyages/GLOSSARY.md": VOYAGES,
  });
  assert.ok(codes(open.diagnostics, "error").includes("syntax"));
});

test("a relationship is written from the end that needs to the end that is needed", async () => {
  const { model: m, diagnostics } = await model(["- _is sailed on_: exactly one **Voyage** (Voyages)"]);
  assert.deepEqual(codes(diagnostics), []);
  assert.deepEqual(m.contextRelationships, [
    {
      upstream: "voyages",
      downstream: "routing",
      description: "Voyages.",
      source: { file: "GLOSSARY-MAP.md", line: 12 },
    },
  ]);
  assert.deepEqual(contextMapMermaid(m).split("\n")[3], "  routing --> voyages");

  // The other way round, the same line of Routing points at a context that needs Routing.
  const flipped = await read({
    "GLOSSARY-MAP.md": MAP.replace("**Routing -> Voyages**", "**Voyages -> Routing**"),
    "routing/GLOSSARY.md": routing(["- _is sailed on_: exactly one **Voyage** (Voyages)"]),
    "voyages/GLOSSARY.md": VOYAGES,
  });
  assert.deepEqual(codes(flipped.diagnostics, "warning"), ["relationship-points-downstream"]);

  // Where each needs the other, one relationship says so for both. Either arrow is read.
  for (const arrow of ["<->", "↔"]) {
    const both = await read({
      "GLOSSARY-MAP.md": MAP.replace("**Routing -> Voyages**", `**Voyages ${arrow} Routing**`),
      "routing/GLOSSARY.md": routing(["- _is sailed on_: exactly one **Voyage** (Voyages)"]),
      "voyages/GLOSSARY.md": VOYAGES,
    });
    assert.deepEqual(codes(both.diagnostics), []);
    assert.equal(both.model.contextRelationships[0].mutual, true);
    assert.deepEqual(contextMapMermaid(both.model).split("\n")[3], "  voyages <--> routing");
  }
  const unicode = await read({
    "GLOSSARY-MAP.md": MAP.replace("**Routing -> Voyages**", "**Routing → Voyages**"),
    "routing/GLOSSARY.md": routing([]),
    "voyages/GLOSSARY.md": VOYAGES,
  });
  assert.deepEqual(unicode.model.contextRelationships[0].upstream, "voyages");
});

test("a relationship has no pattern, and one written in brackets is an error that says what to write", async () => {
  const { model: m, diagnostics } = await read({
    "GLOSSARY-MAP.md": `---\nglossary-format: 3\n---\n${MAP.replace("**Routing -> Voyages**:", "**Voyages → Routing** (customer-supplier):")}`,
    "routing/GLOSSARY.md": routing([]),
    "voyages/GLOSSARY.md": VOYAGES,
  });
  const [error] = diagnostics.filter((d) => d.severity === "error");
  assert.equal(error.code, "pattern-written");
  assert.equal(error.line, 15);
  assert.match(error.message, /take "\(customer-supplier\)" out/);
  assert.deepEqual(m.contextRelationships, []);

  const allowing = await read({
    "GLOSSARY-MAP.md": `---\nglossary-format: 3\nallow-patterns: shared-kernel\n---\n${MAP}`,
    "routing/GLOSSARY.md": routing([]),
    "voyages/GLOSSARY.md": VOYAGES,
  });
  assert.deepEqual(
    used(allowing.diagnostics).map((d) => [d.severity, d.code, d.line]),
    [["warning", "pattern-written", 3]],
  );
});

test("format version 1 is still read: the needed end first, and its patterns are not kept", async () => {
  const v1 = (line: string, front = "---\nglossary-format: 1\n---\n"): Record<string, string> => ({
    "GLOSSARY-MAP.md": front + MAP.replace("- **Routing -> Voyages**: Voyages.", line),
    // Version 1 declared no Outside Terms, and a name was looked for in every context.
    "routing/GLOSSARY.md": routing(["- _is sailed on_: exactly one **Voyage** (Voyages)"]).replace(OUTSIDE, ""),
    "voyages/GLOSSARY.md": VOYAGES,
  });
  const supplied = await read(v1("- **Voyages → Routing** (customer-supplier, open-host-service): Voyages."));
  assert.deepEqual(codes(supplied.diagnostics), ["old-format-version"]);
  assert.match(supplied.diagnostics[0].message, /"clarity upgrade" rewrites the files/);
  assert.deepEqual(
    supplied.model.contextRelationships.map((r) => [r.upstream, r.downstream, r.mutual, r.description]),
    [["voyages", "routing", undefined, "Voyages."]],
  );
  assert.equal(term(supplied.model, "Leg").relations[0].target, "voyages/voyage");

  // A pattern that spoke for both ends is read as each needing the other, however it was spelt.
  for (const pattern of ["shared-kernel", "Partnership", "unknown"]) {
    const both = await read(v1(`- **Voyages ↔ Routing** (${pattern}): Voyages.`));
    assert.equal(both.model.contextRelationships[0].mutual, true, pattern);
  }
  // Separate ways related nothing, so it is read as no relationship.
  const apart = await read(v1("- **Voyages ↔ Routing** (separate-ways): Routing plans without live schedules."));
  assert.deepEqual(apart.model.contextRelationships, []);
  assert.ok(codes(apart.diagnostics, "warning").includes("unrelated-mention"));

  // A map that states no version is read as version 1 where a relationship has patterns.
  const unstated = await read(v1("- **Voyages → Routing** (conformist): Voyages.", ""));
  assert.deepEqual(codes(unstated.diagnostics), ["old-format-version"]);
  assert.equal(unstated.model.contextRelationships[0].upstream, "voyages");
});

test("a glossary declares the Outside Terms it takes from other contexts, and a name resolves nowhere else", async () => {
  const money =
    "# Money\n\nAmounts.\n\n## Language\n\n### Amounts\n\n**Voyage**: A trip that is paid for.\n\n**Currency**: What a price is in.\n";
  const map = MAP.replace("(supporting)\n", "(supporting)\n- [Money](money/GLOSSARY.md) `money` (generic)\n").replace(
    "- **Routing -> Voyages**: Voyages.",
    "- **Routing -> Voyages, Money**: Voyages and prices.",
  );
  const files = (
    declared: string,
    definition = "One stretch of an **Itinerary** on one **Voyage**.",
  ): Record<string, string> => ({
    "GLOSSARY-MAP.md": map,
    "routing/GLOSSARY.md":
      routing([]).replace("One stretch of an **Itinerary**.", definition) +
      (declared ? `\n## From other contexts\n${declared}` : ""),
    "voyages/GLOSSARY.md": VOYAGES,
    "money/GLOSSARY.md": money,
  });
  const mention = (m: Model): Term["mentions"][number] | undefined =>
    term(m, "Leg").mentions.find((x) => x.text === "Voyage");

  // Two contexts define Voyage. The one Routing declares is the one its definitions mean.
  const declared = await read(files("\n### Voyages\n\n- **Voyage**: Here, only one that carries cargo.\n"));
  assert.deepEqual(codes(declared.diagnostics, "error"), []);
  assert.deepEqual(codes(used(declared.diagnostics), "warning"), []);
  assert.equal(mention(declared.model)?.target, "voyages/voyage");
  assert.deepEqual(declared.model.outsideTerms, [
    {
      context: "routing",
      from: "voyages",
      name: "Voyage",
      target: "voyages/voyage",
      note: "Here, only one that carries cargo.",
      source: { file: "routing/GLOSSARY.md", line: 20 },
    },
  ]);
  const other = await read(files("\n### Money\n\n- **Voyage**\n"));
  assert.equal(mention(other.model)?.target, "money/voyage");

  // Declared nowhere, the mention points at nothing, and is told which contexts define the name.
  const none = await read(files(""));
  assert.deepEqual(codes(used(none.diagnostics), "warning"), ["undeclared-outside-term"]);
  assert.equal(mention(none.model)?.target, null);
  assert.deepEqual(mention(none.model)?.undeclared, ["money/voyage", "voyages/voyage"]);
  assert.match(
    none.diagnostics.find((d) => d.code === "undeclared-outside-term")?.message ?? "",
    /Money and Voyages each define/,
  );

  // A relationship says which context it crosses to, and its target is to be declared too.
  const related = await read({
    ...files(""),
    "routing/GLOSSARY.md": routing(["- _is sailed on_: exactly one **Voyage** (Voyages)"]).replace(OUTSIDE, ""),
  });
  assert.deepEqual(codes(used(related.diagnostics), "warning"), ["undeclared-outside-term"]);
  assert.equal(term(related.model, "Leg").relations[0].target, "voyages/voyage");

  // What is declared must be there, be used, come from one context, and sit under a context.
  const found = async (declaredLines: string): Promise<string[]> =>
    used((await read(files(declaredLines))).diagnostics)
      .filter((d) => d.severity !== "info")
      .map((d) => d.code);
  assert.deepEqual(await found("\n### Voyages\n\n- **Voyage**\n- **Currency**\n"), ["dangling-outside-term"]);
  assert.deepEqual(await found("\n### Voyages\n\n- **Voyage**\n\n### Money\n\n- **Currency**\n"), [
    "unused-outside-term",
  ]);
  assert.deepEqual(await found("\n### Voyages\n\n- **Voyage**\n\n### Money\n\n- **Voyage**\n"), [
    "ambiguous-outside-term",
    "unused-outside-term",
  ]);
  assert.deepEqual(await found("\n### Voyages\n\n- **Voyage**\n\n### Billing\n\n- **Invoice**\n"), ["unknown-context"]);
  assert.deepEqual(await found("\n- **Voyage**\n"), ["syntax", "undeclared-outside-term"]);
  assert.deepEqual(await found("\n### Voyages\n\n- Voyage\n"), ["syntax", "undeclared-outside-term"]);
  assert.deepEqual(await found("\n### Routing\n\n- **Itinerary**\n\n### Voyages\n\n- **Voyage**\n"), [
    "redundant-outside-term",
  ]);
});

test("an external system that names a glossary has terms, and stands as a context does for a name", async () => {
  const map = `${MAP.replace("- **Routing -> Voyages**: Voyages.", "- **Routing -> Voyages**: Voyages.\n- **Routing -> Customs**: Holds.")}
## External systems

- [Customs](external/customs/GLOSSARY.md) \`customs\`
- **Weather Feed** \`weather\` — Forecasts.
`;
  const customs = (terms: string): string =>
    `# Customs\n\nThe authority that may hold cargo.\n\n## Language\n\n### Notices\n\n${terms}`;
  const files = (terms: string): Record<string, string> => ({
    "GLOSSARY-MAP.md": map,
    "routing/GLOSSARY.md": `${routing(["- _may be stopped by_: any number of **Hold** (Customs)"])}\n## From other contexts\n\n### Customs\n\n- **Hold**\n`,
    "voyages/GLOSSARY.md": VOYAGES,
    "external/customs/GLOSSARY.md": customs(terms),
  });
  const { model: m, diagnostics } = await read(files("**Hold**: An order that cargo may not move.\n"));
  assert.deepEqual(codes(used(diagnostics)), []);
  assert.deepEqual(
    m.externalSystems.map((s) => [s.id, s.summary, s.groups]),
    [
      ["customs", "The authority that may hold cargo.", ["Notices"]],
      ["weather", "Forecasts.", []],
    ],
  );
  assert.equal(term(m, "Hold").id, "customs/hold");
  assert.equal(term(m, "Leg").relations[0].target, "customs/hold");
  assert.deepEqual(
    m.contexts.map((c) => c.id),
    ["routing", "voyages"],
  );

  // It holds only the words the model takes from it.
  const more = await read(files("**Hold**: An order that cargo may not move.\n\n**Tariff**: A duty on goods.\n"));
  assert.deepEqual(
    used(more.diagnostics)
      .filter((d) => d.severity !== "info")
      .map((d) => [d.code, d.term]),
    [["unused-external-term", "customs/tariff"]],
  );
  const { "external/customs/GLOSSARY.md": _gone, ...rest } = files("");
  const missing = await read(rest);
  assert.ok(codes(missing.diagnostics, "error").includes("glossary-missing"));
});

test("starting a model lists every glossary found, gives each its own id, and leaves another model alone", () => {
  const texts: Record<string, string> = {
    "a/billing/GLOSSARY.md": "---\nowner: someone\n---\n\n# Billing\n",
    "b/billing/GLOSSARY.md": "No title here.\n",
    "other/GLOSSARY-MAP.md": "# Another model\n",
    "other/x/GLOSSARY.md": "# X\n",
  };
  const files = {
    paths: () => Object.keys(texts),
    read: (path: string) => texts[path] ?? null,
  };
  const started = startModel(files, { name: "corner-shop" });
  assert.deepEqual(
    started?.map((f) => f.path),
    ["GLOSSARY-MAP.md"],
  );
  assert.match(started?.[0].text ?? "", /^# Corner Shop$/m);
  assert.deepEqual(
    started?.[0].text.split("\n").filter((line) => line.startsWith("- ")),
    ["- [Billing](a/billing/GLOSSARY.md) `billing`", "- [Billing](b/billing/GLOSSARY.md) `billing-2`"],
  );
  assert.equal(startModel({ ...files, paths: () => ["GLOSSARY-MAP.md"] }, { name: "x" }), null);
});

test("one end of a relationship may be every other context, and is written out as one relationship for each", async () => {
  const map = (line: string): string =>
    MAP.replace("(supporting)\n", "(supporting)\n- [Money](money/GLOSSARY.md) `money` (generic)\n").replace(
      "- **Routing -> Voyages**: Voyages.",
      line,
    );
  const files = (line: string): Record<string, string> => ({
    "GLOSSARY-MAP.md": map(line),
    "routing/GLOSSARY.md": `${routing(["- _is priced in_: exactly one **Currency** (Money)"])}\n## From other contexts\n\n### Money\n\n- **Currency**\n`,
    "voyages/GLOSSARY.md": VOYAGES,
    "money/GLOSSARY.md": "# Money\n\nAmounts.\n\n## Language\n\n### Amounts\n\n**Currency**: What a price is in.\n",
  });

  const shared = await read(files("- **Money <-> Every other context**: Amounts and currencies."));
  assert.deepEqual(codes(shared.diagnostics, "error"), []);
  assert.ok(!codes(shared.diagnostics).includes("unrelated-mention"));
  assert.deepEqual(
    shared.model.contextRelationships.map((r) => [r.upstream, r.downstream, r.mutual, r.description]),
    [
      ["routing", "money", true, "Amounts and currencies."],
      ["voyages", "money", true, "Amounts and currencies."],
    ],
  );
  const edges = contextMapMermaid(shared.model)
    .split("\n")
    .filter((l) => l.includes("<-->"));
  assert.deepEqual(edges, ["  money <--> routing", "  money <--> voyages"]);

  // It may be the end that needs: every other context needs Money.
  const needing = await read(files("- **every other context -> Money**: Prices."));
  assert.deepEqual(
    needing.model.contextRelationships.map((r) => [r.downstream, r.upstream]),
    [
      ["routing", "money"],
      ["voyages", "money"],
    ],
  );
  assert.deepEqual(codes(used(needing.diagnostics), "warning"), []);

  // Other words for it are not read, and the Error names the words that are.
  for (const line of [
    "- **Money <-> all contexts**: Amounts.",
    "- **Money <-> every context**: Amounts.",
    "- **every other context <-> every other context**: Amounts.",
  ]) {
    const { model: read_, diagnostics } = await read(files(line));
    assert.deepEqual(read_.contextRelationships, []);
    const [error] = diagnostics.filter((d) => d.severity === "error");
    assert.equal(error.code, "syntax");
    assert.match(error.message, /"every other context"/);
    assert.equal(error.line, 13);
  }
});

const OLD_MAP = MAP.replace(
  "- **Routing -> Voyages**: Voyages.",
  "- **Voyages → Routing** (customer-supplier): Voyages.",
);

test("in a version 1 or 2 map, a word that names no pattern is a Warning and the relationship is read by its ends", async () => {
  for (const version of ["1", "2"]) {
    const { model: m, diagnostics } = await read({
      "GLOSSARY-MAP.md": `---\nglossary-format: ${version}\n---\n\n${OLD_MAP.replace("(customer-supplier)", "(translation)")}`,
      "routing/GLOSSARY.md": routing([]),
      "voyages/GLOSSARY.md": VOYAGES,
    });
    assert.deepEqual(codes(diagnostics, "error"), []);
    const [relationship] = m.contextRelationships;
    assert.deepEqual(
      [relationship.downstream, relationship.upstream, relationship.mutual],
      ["routing", "voyages", undefined],
    );
    const finding = diagnostics.find((d) => d.code === "unrecognised-pattern");
    assert.equal(finding?.severity, "warning");
    assert.equal(finding?.line, 16);
    assert.match(finding?.message ?? "", /"translation" is not a pattern of format version \d, and no pattern is read/);
    assert.ok(codes(diagnostics, "warning").includes("old-format-version"));
  }
});

const UNDER_REVIEW_MAP = MAP.replace(
  "- [Voyages](voyages/GLOSSARY.md) `voyages` (supporting)\n",
  "\n## To review\n\n- [Voyages](voyages/GLOSSARY.md) `voyages` (supporting)\n",
);

async function reviewing(voyages: string, leg: string[] = []) {
  const dir = mkdtempSync(join(tmpdir(), "clarity-"));
  const files = {
    "GLOSSARY-MAP.md": UNDER_REVIEW_MAP,
    "routing/GLOSSARY.md": routing(leg),
    "voyages/GLOSSARY.md": voyages,
  };
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
  return check(await load(dir));
}

test("a context listed under To review is read as a context of the model, under Review", async () => {
  const { model: m, diagnostics } = await reviewing(VOYAGES);
  assert.deepEqual(codes(diagnostics, "error"), []);
  assert.equal(m.contexts.find((c) => c.id === "voyages")?.underReview, true);
  assert.equal(m.contexts.find((c) => c.id === "routing")?.underReview, undefined);
  assert.equal(term(m, "Voyage").context, "voyages");
  assert.ok(!codes(diagnostics).includes("unknown-map-section"));
  assert.ok(!codes(diagnostics).includes("glossary-unlisted"));
});

test("the Design Warnings of a context under Review are held back, and its form Warnings are not", async () => {
  const voyages = VOYAGES.replace(
    "**Voyage**: One sailing of a ship.",
    "**Voyage**: One sailing of a ship.\n_Avoid_: Trip",
  );
  const { diagnostics, heldBack } = await reviewing(voyages);
  assert.deepEqual(codes(heldBack), ["orphan-term"]);
  assert.ok(heldBack.every((d) => d.context === "voyages"));
  assert.ok(codes(diagnostics, "warning").includes("annotation-layout"));
  assert.ok(!codes(diagnostics).includes("orphan-term"));
  const note = diagnostics.find((d) => d.code === "under-review");
  assert.match(note?.message ?? "", /Voyages is under Review: 1 Design Warning is held back/);
  assert.equal(note?.file, "GLOSSARY-MAP.md");
});

test("a context under Review counts its Unreviewed Terms, and says when it has none left", async () => {
  const sailed = ["- _is sailed on_: exactly one **Voyage** (Voyages)"];
  const left = await reviewing(
    VOYAGES.replace("**Voyage**: One sailing of a ship.", "**Voyage**: One sailing of a ship.\n- _Status_: unreviewed"),
    sailed,
  );
  assert.equal(term(left.model, "Voyage").status, "unreviewed");
  assert.ok(!codes(left.diagnostics).includes("unreviewed-term"));
  assert.match(left.diagnostics.find((d) => d.code === "under-review")?.message ?? "", /1 Unreviewed Term is left/);

  const done = await reviewing(VOYAGES, sailed);
  assert.deepEqual(done.heldBack, []);
  assert.ok(codes(done.diagnostics).includes("review-finished"));
  assert.ok(!codes(done.diagnostics).includes("under-review"));
});

test("an Unreviewed Term in a context that is not under Review is a Warning", async () => {
  const { diagnostics, heldBack } = await model(["- _Status_: unreviewed"]);
  assert.deepEqual(heldBack, []);
  assert.deepEqual(
    diagnostics.filter((d) => d.code === "unreviewed-term").map((d) => d.term),
    ["routing/leg"],
  );
});

test("a map that states version 1 is told to state version 2 for To review and the status unreviewed", async () => {
  const dir = mkdtempSync(join(tmpdir(), "clarity-"));
  const files = {
    "GLOSSARY-MAP.md": `---\nglossary-format: 1\n---\n\n${UNDER_REVIEW_MAP.replace("- **Routing -> Voyages**: Voyages.", "- **Voyages → Routing** (customer-supplier): Voyages.")}`,
    "routing/GLOSSARY.md": routing(["- _Status_: unreviewed"]),
    "voyages/GLOSSARY.md": VOYAGES,
  };
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
  const { model: m, diagnostics, heldBack } = check(await load(dir));
  const errors = diagnostics.filter((d) => d.severity === "error");
  assert.deepEqual(
    errors.map((d) => d.code),
    ["unknown-map-section", "invalid-value"],
  );
  assert.ok(errors.every((d) => /glossary-format: 2/.test(d.message)));
  assert.equal(m.contexts.find((c) => c.id === "voyages")?.underReview, undefined);
  assert.deepEqual(heldBack, []);
});

test("text under a group's heading, before its first term, describes the group", async () => {
  const described = (map: string) =>
    read({
      "GLOSSARY-MAP.md": map,
      "routing/GLOSSARY.md": routing([]).replace(
        "### Routes\n",
        "### Routes\n\nHow a cargo is to get where it is going.\nEach Route is planned before it is booked.\n",
      ),
      "voyages/GLOSSARY.md": VOYAGES,
    });
  const { model: m, diagnostics } = await described(MAP);
  assert.deepEqual(codes(diagnostics, "error"), []);
  assert.ok(!codes(diagnostics).includes("syntax"));
  assert.deepEqual(m.contexts.find((c) => c.id === "routing")?.groupDescriptions, {
    Routes: "How a cargo is to get where it is going. Each Route is planned before it is booked.",
  });
  assert.equal(m.contexts.find((c) => c.id === "voyages")?.groupDescriptions, undefined);

  const old = await described(`---\nglossary-format: 1\n---\n\n${OLD_MAP}`);
  assert.equal(old.model.contexts.find((c) => c.id === "routing")?.groupDescriptions, undefined);
  assert.match(
    old.diagnostics.find((d) => d.code === "syntax" && d.file === "routing/GLOSSARY.md")?.message ?? "",
    /A group may open with a description from version 2/,
  );
});

test("text under ## Language before any group belongs to no term, in any version", async () => {
  const { diagnostics } = await model([], {
    "voyages/GLOSSARY.md": VOYAGES.replace("## Language\n", "## Language\n\nStray words.\n"),
  });
  assert.ok(codes(diagnostics, "warning").includes("syntax"));
});

test("nesting follows the nearest enclosing context, without inheriting language or dependencies", async () => {
  const { model: nested, diagnostics } = await read({
    "GLOSSARY-MAP.md": `# Shipping

## Contexts

- [Stops](sea/routes/stops/GLOSSARY.md) \`stops\`
- [Routing](sea/GLOSSARY.md) \`routing\`
- [Inland](seaside/GLOSSARY.md) \`inland\`
- [Shipping](GLOSSARY.md) \`shipping\`
`,
    "GLOSSARY.md": "# Shipping\n\n## Language\n\n**Cargo**: Goods.",
    "sea/GLOSSARY.md": routing([]),
    "sea/routes/stops/GLOSSARY.md": "# Stops\n\n## Language\n\n**Stop**: The end of a **Leg**.",
    "seaside/GLOSSARY.md": "# Inland\n\n## Language\n\n**Road**: A way.",
  });
  assert.deepEqual(
    nested.contexts.map((c) => c.parent),
    ["routing", "shipping", "shipping", undefined],
  );
  assert.deepEqual(nested.contextRelationships, []);
  assert.ok(codes(diagnostics).includes("undeclared-outside-term"));
});

test("the Glossary Map nests peer directories and falls back to folders for flat entries", async () => {
  const { model: nested, diagnostics } = await read({
    "GLOSSARY-MAP.md": `# Shipping
## Contexts
- [Shipping](app/GLOSSARY.md) \`shipping\`
  - [Routing](sea/GLOSSARY.md) \`routing\` (core)
    - [Stops](stops/GLOSSARY.md) \`stops\`

  * [Voyages](voyages/GLOSSARY.md) \`voyages\`
- [Legs](sea/legs/GLOSSARY.md) \`legs\`
- [Inland](inland/GLOSSARY.md) \`inland\`
## External systems
  - **Partner** \`partner\` — Outside.
`,
    "app/GLOSSARY.md": "# Shipping\n\n## Language\n\n**Cargo**: Goods.",
    "sea/GLOSSARY.md": routing([]),
    "stops/GLOSSARY.md": "# Stops\n\n## Language\n\n**Stop**: The end of a **Leg**.",
    "voyages/GLOSSARY.md": VOYAGES,
    "sea/legs/GLOSSARY.md": "# Legs\n\n## Language",
    "inland/GLOSSARY.md": "# Inland\n\n## Language",
  });
  assert.deepEqual(
    nested.contexts.map((c) => c.parent),
    [undefined, "shipping", "routing", "shipping", "routing", undefined],
  );
  assert.equal(nested.externalSystems.length, 1);
  assert.deepEqual(nested.contextRelationships, []);
  assert.ok(codes(diagnostics).includes("undeclared-outside-term"));
  assert.ok(!codes(diagnostics).includes("context-parent-mismatch"));
});

test("a conflicting folder parent warns at the child entry and the stated parent wins", async () => {
  const files = {
    "GLOSSARY-MAP.md": `---
glossary-format: 3
---
# Shipping
## Contexts
- [Shipping](app/GLOSSARY.md) \`shipping\`
  - [Voyages](sea/voyages/GLOSSARY.md) \`voyages\`
- [Routing](sea/GLOSSARY.md) \`routing\`
`,
    "app/GLOSSARY.md": "# Shipping\n\n## Language",
    "sea/GLOSSARY.md": routing([]),
    "sea/voyages/GLOSSARY.md": VOYAGES,
  };
  const { model: nested, diagnostics } = await read(files);
  assert.equal(nested.contexts[1].parent, "shipping");
  const warnings = diagnostics.filter((f) => f.code === "context-parent-mismatch");
  assert.equal(warnings.length, 1);
  const [warning] = warnings;
  assert.equal(warning.severity, "warning");
  assert.equal(warning.file, "GLOSSARY-MAP.md");
  assert.equal(warning.line, 7);
  assert.equal(warning.context, "voyages");
  assert.match(warning.message, /Voyages.*Shipping.*Routing/);

  const reviewed = await read({
    ...files,
    "GLOSSARY-MAP.md": files["GLOSSARY-MAP.md"].replace("## Contexts", "## To review"),
  });
  assert.ok(!codes(reviewed.diagnostics).includes(warning.code));
  assert.ok(reviewed.heldBack.some((f) => f.code === warning.code && f.context === "voyages"));
});

test("nesting stops at a section heading and matching directory parents are quiet", async () => {
  const {
    model: nested,
    diagnostics,
    heldBack,
  } = await read({
    "GLOSSARY-MAP.md": `# Shipping
## Contexts
- [Routing](sea/GLOSSARY.md) \`routing\`
  - [Voyages](sea/voyages/GLOSSARY.md) \`voyages\`
## To review
  - [Stops](stops/GLOSSARY.md) \`stops\`
  - [Roads](roads/GLOSSARY.md) \`roads\`
`,
    "sea/GLOSSARY.md": routing([]),
    "sea/voyages/GLOSSARY.md": VOYAGES,
    "stops/GLOSSARY.md": "# Stops\n\n## Language",
    "roads/GLOSSARY.md": "# Roads\n\n## Language",
  });
  assert.deepEqual(
    nested.contexts.map((c) => c.parent),
    [undefined, "routing", undefined, undefined],
  );
  assert.ok(!codes([...diagnostics, ...heldBack]).includes("context-parent-mismatch"));
});

test("a cycle between map nesting and directory nesting is an error", async () => {
  const { model: nested, diagnostics } = await read({
    "GLOSSARY-MAP.md":
      "# Shipping\n## Contexts\n- [Routing](sea/routes/GLOSSARY.md) `routing`\n  - [Voyages](sea/GLOSSARY.md) `voyages`",
    "sea/routes/GLOSSARY.md": routing([]),
    "sea/GLOSSARY.md": VOYAGES,
  });
  assert.ok(codes(diagnostics, "error").includes("context-cycle"));
  assert.deepEqual(
    nested.contexts.map((c) => c.parent),
    [undefined, "routing"],
  );
});

const QUESTIONS = `
## Open questions

What we have still to ask.

- **Leg**: whether an **Itinerary** can have none,
  or only one.
- **Leg** -> **Voyage**: whether a **Leg** is still one when its ship is swapped.
  - _Asked of_: Voyages
  - _Option_: It is one Leg on two **Voyage**s.
  - _Option_: It is two Legs.

This is prose, and - so is this.

* Boundary: whether this context is the right one.

\`\`\`
- **Nothing**: in an example.
\`\`\`
`;

test("the list under Open questions is read, with the terms each question mentions", async () => {
  const { model: asked, diagnostics } = await read({
    "GLOSSARY-MAP.md": MAP,
    "voyages/GLOSSARY.md": VOYAGES,
    "routing/GLOSSARY.md": routing([]) + QUESTIONS + OUTSIDE,
  });
  assert.deepEqual(
    diagnostics.filter((d) => d.severity !== "info" && d.code !== "orphan-term").map((d) => d.message),
    [],
  );
  assert.deepEqual(
    asked.openQuestions.map((q) => [q.text, q.askedOf, q.mentions.map((m) => m.target)]),
    [
      [
        "**Leg**: whether an **Itinerary** can have none, or only one.",
        "routing",
        ["routing/leg", "routing/itinerary"],
      ],
      [
        "**Leg** -> **Voyage**: whether a **Leg** is still one when its ship is swapped.",
        "voyages",
        ["routing/leg", "voyages/voyage"],
      ],
      ["Boundary: whether this context is the right one.", "routing", []],
    ],
  );
  assert.deepEqual(asked.openQuestions[1].options, ["It is one Leg on two **Voyage**s.", "It is two Legs."]);
  assert.equal(diagnostics.filter((d) => d.code === "open-question").length, 3);
});

test("what is wrong with an Open Question is never an Error, so the model can still be read", async () => {
  const { diagnostics } = await read({
    "GLOSSARY-MAP.md": MAP,
    "voyages/GLOSSARY.md": VOYAGES,
    "routing/GLOSSARY.md":
      routing([]) +
      "\n## Open questions\n\n- **Voyage**: whose it is.\n- **Quay**: whether we say it.\n  - _Asked of_: Nobody\n",
  });
  assert.deepEqual(
    diagnostics
      .filter((d) => d.severity !== "info" && d.code !== "orphan-term")
      .map((d) => [d.severity, d.code, d.line]),
    [
      ["warning", "undeclared-outside-term", 18],
      ["warning", "unknown-context", 19],
      ["warning", "undefined-mention", 19],
    ],
  );
});

test("a nested context in a shared Glossary has Open Questions of its own", async () => {
  const { model: asked, diagnostics } = await read({
    "GLOSSARY-MAP.md": `# Shipping

## Contexts

- [Routing](routing/GLOSSARY.md) \`routing\`
  - [Ports](routing/GLOSSARY.md#ports) \`ports\`
`,
    "routing/GLOSSARY.md": `${routing([])}
## Open questions

- **Leg**: how long.

## Nested contexts

### Ports

**Quay**: Where a ship ties up.

**Berth**: A place at a **Quay**.

#### Open questions

- **Quay**: how wide.
`,
  });
  assert.deepEqual(
    diagnostics.filter((d) => d.severity === "error"),
    [],
  );
  assert.deepEqual(
    asked.openQuestions.map((q) => [q.context, q.text, q.source?.line]),
    [
      ["routing", "**Leg**: how long.", 18],
      ["ports", "**Quay**: how wide.", 30],
    ],
  );
});
