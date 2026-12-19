import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { check } from "@clarity/checking";
import { verbs } from "@clarity/model";
import type { Finding, Model, Severity, Term } from "@clarity/model";
import { contextMapMermaid } from "@clarity/viewing";
import { load, startModel } from "../src/glossary-format.ts";

const MAP = `# Shipping

Moving cargo.

## Contexts

- [Routing](routing/GLOSSARY.md) \`routing\` (core)
- [Voyages](voyages/GLOSSARY.md) \`voyages\` (supporting)

## Relationships

- **Voyages → Routing** (customer-supplier): Voyages.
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
const term = (m: Model, name: string): Term => {
  const found = m.terms.find((t) => t.name === name);
  assert.ok(found, `there is no term "${name}"`);
  return found;
};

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
  const known = await read(files("1"));
  assert.deepEqual(codes(known.diagnostics, "error"), []);
  assert.equal(known.model.summary, "Moving cargo.");
  const unknown = await read(files("9"));
  assert.deepEqual(codes(unknown.diagnostics, "error"), ["unknown-format-version"]);
  assert.equal(unknown.diagnostics.find((d) => d.code === "unknown-format-version")?.line, 2);
});

test("front matter keeps every line's number, and the version is reported where it does not belong", async () => {
  const plain = await model(["- _has_: one or more **Nothing**"]);
  const fronted = await read({
    "GLOSSARY-MAP.md": `---\ntitle: Shipping\nglossary-format: "1"\ntags:\n  - domain\n---\n${MAP}`,
    "routing/GLOSSARY.md": `---\nglossary-format: 1\n---\n${routing(["- _has_: one or more **Nothing**"])}`,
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
    "GLOSSARY-MAP.md": MAP.replace("## Contexts", "- _Format version_: 1\n\n## Contexts"),
    "routing/GLOSSARY.md": routing([]),
    "voyages/GLOSSARY.md": VOYAGES,
  });
  assert.match(
    inBody.diagnostics.find((d) => d.code === "format-version-misplaced")?.message ?? "",
    /glossary-format: 1/,
  );
  const open = await read({
    "GLOSSARY-MAP.md": `---\nglossary-format: 1\n${MAP}`,
    "routing/GLOSSARY.md": routing([]),
    "voyages/GLOSSARY.md": VOYAGES,
  });
  assert.ok(codes(open.diagnostics, "error").includes("syntax"));
});

test("a relationship whose pattern is unknown relates the two contexts, and is reported until one is chosen", async () => {
  const { diagnostics } = await read({
    "GLOSSARY-MAP.md": MAP.replace(
      "- **Voyages → Routing** (customer-supplier): Voyages.",
      "- **Voyages ↔ Routing** (unknown): Voyages.",
    ),
    "routing/GLOSSARY.md": routing(["- _is sailed on_: exactly one **Voyage** (Voyages)"]),
    "voyages/GLOSSARY.md": VOYAGES,
  });
  assert.deepEqual(codes(diagnostics, "error"), []);
  assert.deepEqual(codes(diagnostics, "warning"), ["unknown-pattern"]);
});

test("contexts that go separate ways are not related, and a relation across them says so", async () => {
  const map = MAP.replace(
    "- **Voyages → Routing** (customer-supplier): Voyages.",
    "- **Voyages ↔ Routing** (separate-ways): Routing plans without live schedules.",
  );
  const files = {
    "GLOSSARY-MAP.md": map,
    "routing/GLOSSARY.md": routing(["- _is sailed on_: exactly one **Voyage** (Voyages)"]),
    "voyages/GLOSSARY.md": VOYAGES,
  };
  const { diagnostics } = await read(files);
  const [finding] = diagnostics.filter((d) => d.code === "unrelated-mention");
  assert.match(finding.message, /go separate ways/);
  const both = await read({
    ...files,
    "GLOSSARY-MAP.md": map.replace(
      "## Relationships\n",
      "## Relationships\n\n- **Voyages → Routing** (customer-supplier): Voyages.",
    ),
  });
  assert.ok(codes(both.diagnostics, "warning").includes("contradictory-relationship"));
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
      "- **Voyages → Routing** (customer-supplier): Voyages.",
      line,
    );
  const files = (line: string): Record<string, string> => ({
    "GLOSSARY-MAP.md": map(line),
    "routing/GLOSSARY.md": routing(["- _is priced in_: exactly one **Currency** (Money)"]),
    "voyages/GLOSSARY.md": VOYAGES,
    "money/GLOSSARY.md":
      "# Money\n\nAmounts.\n\n## Language\n\n### Amounts\n\n**Currency**: What a **Voyage** is priced in.\n",
  });

  const shared = await read(files("- **Money ↔ Every other context** (shared-kernel): Amounts and currencies."));
  assert.deepEqual(codes(shared.diagnostics, "error"), []);
  assert.ok(!codes(shared.diagnostics).includes("unrelated-mention"));
  assert.deepEqual(
    shared.model.contextRelationships.map((r) => [r.upstream, r.downstream, r.patterns.join(", "), r.description]),
    [
      ["money", "routing", "shared-kernel", "Amounts and currencies."],
      ["money", "voyages", "shared-kernel", "Amounts and currencies."],
    ],
  );
  const edges = contextMapMermaid(shared.model)
    .split("\n")
    .filter((l) => l.includes("<-->"));
  assert.deepEqual(edges, ['  money <-->|"shared-kernel"| routing', '  money <-->|"shared-kernel"| voyages']);

  // It may be the upstream end, and it relates nothing where the pattern is separate ways.
  const upstream = await read(files("- **every other context → Money** (conformist): Prices."));
  assert.deepEqual(
    upstream.model.contextRelationships.map((r) => [r.upstream, r.downstream]),
    [
      ["routing", "money"],
      ["voyages", "money"],
    ],
  );
  const apart = await read(files("- **Money ↔ every other context** (separate-ways): Nothing is priced yet."));
  assert.equal(apart.diagnostics.filter((d) => /go separate ways/.test(d.message)).length, 2);

  // Other words for it are not read, and the Error names the words that are.
  for (const line of [
    "- **Money ↔ all contexts** (shared-kernel): Amounts.",
    "- **Money ↔ every context** (shared-kernel): Amounts.",
    "- **every other context ↔ every other context** (shared-kernel): Amounts.",
  ]) {
    const { model: read_, diagnostics } = await read(files(line));
    assert.deepEqual(read_.contextRelationships, []);
    const [error] = diagnostics.filter((d) => d.severity === "error");
    assert.equal(error.code, "syntax");
    assert.match(error.message, /"every other context"/);
    assert.equal(error.line, 13);
  }
});

test("a relationship's patterns are separated by commas, one for each end", async () => {
  const { model: read_, diagnostics } = await read({
    "GLOSSARY-MAP.md": MAP.replace("(customer-supplier)", "(open-host-service, published-language , conformist)"),
    "routing/GLOSSARY.md": routing([]),
    "voyages/GLOSSARY.md": VOYAGES,
  });
  assert.deepEqual(read_.contextRelationships[0].patterns, ["open-host-service", "published-language", "conformist"]);
  assert.deepEqual(codes(diagnostics, "error"), []);
  assert.match(contextMapMermaid(read_), /voyages -->\|"open-host-service, published-language, conformist"\| routing/);

  const disagreeing = await read({
    "GLOSSARY-MAP.md": MAP.replace("(customer-supplier)", "(conformist, anticorruption-layer)"),
    "routing/GLOSSARY.md": routing([]),
    "voyages/GLOSSARY.md": VOYAGES,
  });
  const [finding] = disagreeing.diagnostics.filter((d) => d.code === "patterns-disagree");
  assert.equal(finding.severity, "error");
  assert.equal(finding.line, 12);
});

test("the front matter of the map allows shared kernel and partnership", async () => {
  const withFrontMatter = async (front: string, pattern = "shared-kernel") =>
    read({
      "GLOSSARY-MAP.md": `---\n${front}\n---\n${MAP.replace("→", "↔").replace("(customer-supplier)", `(${pattern})`)}`,
      "routing/GLOSSARY.md": routing([]),
      "voyages/GLOSSARY.md": VOYAGES,
    });
  const refused = await withFrontMatter("glossary-format: 1");
  const notAllowed = (diagnostics: Finding[]): number =>
    diagnostics.filter((d) => d.code === "pattern-not-allowed").length;
  assert.equal(notAllowed(refused.diagnostics), 1);
  assert.deepEqual(refused.model.allowedPatterns, []);

  const allowed = await withFrontMatter("glossary-format: 1\nallow-patterns: shared-kernel, partnership");
  assert.equal(notAllowed(allowed.diagnostics), 0);
  assert.deepEqual(allowed.model.allowedPatterns, ["shared-kernel", "partnership"]);
  assert.equal(notAllowed((await withFrontMatter("allow-patterns: partnership")).diagnostics), 1);

  // Only those two can be allowed. Anything else there is told what to write.
  const message = async (value: string): Promise<string> => {
    const { diagnostics } = await withFrontMatter(`allow-patterns: ${value}`, "customer-supplier");
    const [error] = diagnostics.filter((d) => d.severity === "error");
    assert.equal(error.code, "invalid-value");
    assert.equal(error.line, 2);
    return error.message;
  };
  assert.match(await message("Shared Kernel"), /write it "shared-kernel"/);
  assert.match(await message("conformist"), /needs no allowing/);
  assert.match(await message("everything"), /not a pattern that can be allowed/);
});

test("a pattern spelt another way is an error that names the accepted spelling", async () => {
  const withPattern = async (pattern: string): Promise<string> => {
    const { diagnostics } = await read({
      "GLOSSARY-MAP.md": MAP.replace("(customer-supplier)", `(${pattern})`),
      "routing/GLOSSARY.md": routing([]),
      "voyages/GLOSSARY.md": VOYAGES,
    });
    const [finding] = diagnostics.filter((d) => d.code === "invalid-value");
    assert.equal(finding.severity, "error");
    assert.equal(finding.line, 12);
    return finding.message;
  };
  assert.match(await withPattern("Customer–Supplier"), /write it "customer-supplier"/);
  assert.match(await withPattern("shared kernel"), /write it "shared-kernel"/);
  assert.match(await withPattern("Published Language"), /write it "published-language"/);
  assert.match(await withPattern("ACL"), /write it "anticorruption-layer"/);
  assert.match(await withPattern("conformst"), /write it "conformist"/);
});

test("a word that names no pattern is kept as written and is a Warning, for a Domain Owner to settle", async () => {
  const withWord = async (word: string) => {
    const { model: m, diagnostics } = await read({
      "GLOSSARY-MAP.md": MAP.replace("(customer-supplier)", `(${word})`),
      "routing/GLOSSARY.md": routing([]),
      "voyages/GLOSSARY.md": VOYAGES,
    });
    assert.deepEqual(codes(diagnostics, "error"), []);
    assert.deepEqual(m.contextRelationships[0].patterns, [word]);
    const finding = diagnostics.find((d) => d.code === "unrecognised-pattern");
    assert.equal(finding?.severity, "warning");
    assert.equal(finding?.line, 12);
    return finding?.message ?? "";
  };
  // A word near one pattern in meaning is told which, and that it is only the nearest.
  assert.match(
    await withWord("translation"),
    /"translation", which is not a pattern\..*the nearest is "anticorruption-layer"/,
  );
  // Nothing near: the patterns are listed.
  assert.match(
    await withWord("friendly"),
    /"friendly", which is not a pattern\. .* The patterns are customer-supplier, /,
  );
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
    "GLOSSARY-MAP.md": `---\nglossary-format: 1\n---\n\n${UNDER_REVIEW_MAP}`,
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

  const old = await described(`---\nglossary-format: 1\n---\n\n${MAP}`);
  assert.equal(old.model.contexts.find((c) => c.id === "routing")?.groupDescriptions, undefined);
  assert.match(
    old.diagnostics.find((d) => d.code === "syntax")?.message ?? "",
    /A group may open with a description from version 2/,
  );
});

test("text under ## Language before any group belongs to no term, in any version", async () => {
  const { diagnostics } = await model([], {
    "voyages/GLOSSARY.md": VOYAGES.replace("## Language\n", "## Language\n\nStray words.\n"),
  });
  assert.ok(codes(diagnostics, "warning").includes("syntax"));
});
