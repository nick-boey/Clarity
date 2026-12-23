import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { check } from "@clarity/checking";
import type { Finding, Model, ModelFiles, Written } from "@clarity/model";
import {
  declareOutsideTerms,
  fileLines,
  filesOnDisk,
  read,
  rename,
  translator,
  upgrade,
} from "../src/glossary-format.ts";

const root = fileURLToPath(new URL("../../../", import.meta.url));

const MAP = `---
glossary-format: 3
---

# Shipping

Moving cargo.

## Contexts

- [Routing](routing/GLOSSARY.md) \`routing\` (core)
- [Voyages](voyages/GLOSSARY.md) \`voyages\` (supporting)
- [Billing](billing/GLOSSARY.md) \`billing\` (generic)

## Relationships

- **Voyages -> Routing**: Each Leg, which a Voyage sails.
`;
const ROUTING = `# Routing

Finding a way. A Leg is one part of it.

## Language

### Routes

**Itinerary**: The way a cargo is to go, as an ordered list of **Legs**. Each **Leg**'s end
is the next **Leg**'s start.
- _Avoid_: Route plan, Path
- _has_: one or more **Leg**

**Leg**: One stretch of an **Itinerary**. A Leg is sailed once, and a **Leg** never
crosses land.
- _Avoid_: Segment, Stretch
- _Kind_: value
- _belongs to_: exactly one **Itinerary**

**Hop**: An older word.
- _Status_: deprecated
- _Replaced by_: **Leg**

**Transshipment**: Moving a cargo from one **Leg** to another.
- _Is a_: **Leg**
- _State of_: **Leg**

## Notes

A **Leg** was once called a hop.
`;
const VOYAGES = `# Voyages

Sailings.

## Language

### Sailing

**Voyage**: One sailing of a ship, which carries the cargo of any number of **Leg**s.
- _sails_: any number of **Leg** (Routing)

## From other contexts

### Routing

- **Leg**
`;
const BILLING = `# Billing

Charging.

## Language

### Charges

**Leg**: One part of an invoice, which has nothing to do with routing.

**Charge**: An amount owed for one **Leg**.
- _is for_: exactly one **Leg**
`;
const FILES: Record<string, string> = {
  "GLOSSARY-MAP.md": MAP,
  "routing/GLOSSARY.md": ROUTING,
  "voyages/GLOSSARY.md": VOYAGES,
  "billing/GLOSSARY.md": BILLING,
};

const inMemory = (files: Record<string, string>): ModelFiles => ({
  paths: () => Object.keys(files),
  read: (path) => files[path] ?? null,
});
const checked = async (files: Record<string, string>): Promise<{ model: Model; diagnostics: Finding[] }> =>
  check(await read(inMemory(files)));
const renamed = (files: Record<string, string>, term: string, to: string): Promise<Written> =>
  rename(inMemory(files), { term, to });
const lines = (written: Written, path: string): string[] => written.files[path].split("\n");

test("a file taken apart into its lines and put back together is the same, byte for byte", () => {
  const texts = [
    "",
    "one line",
    "ends with a newline\n",
    "\n\nblank lines\n\n",
    "﻿windows\r\nline endings\r\n",
    "mixed\r\nendings\nand none at the end",
  ];
  for (const dir of [root, join(root, "examples/cargo-shipping")]) {
    const paths = filesOnDisk(dir).paths();
    assert.ok(paths.length > 5);
    for (const path of paths) texts.push(readFileSync(join(dir, path), "utf8"));
  }
  for (const text of texts) assert.equal(fileLines(text).text(), text);
});

test("the Translator for the Glossary Format has a Writer", () => {
  assert.equal(typeof translator.writer?.rename, "function");
});

test("a rename the Writer refuses changes no file of Clarity's own model or of the example", async () => {
  // Every file is read and every term's lines are found before the rename is refused or made, so
  // a rename to the same name is the whole of reading and writing back with nothing changed.
  for (const dir of [root, join(root, "examples/cargo-shipping")]) {
    const files = filesOnDisk(dir);
    const { model } = check(await read(files));
    for (const term of model.terms.slice(0, 3)) {
      const written = await rename(files, { term: term.id, to: term.name });
      assert.ok(written.refused);
      assert.deepEqual(written.files, {});
    }
  }
});

test("renaming a term and renaming it back leaves every file as it was but for the Former Name", async () => {
  for (const dir of [root, join(root, "examples/cargo-shipping")]) {
    const files = filesOnDisk(dir);
    const { model } = check(await read(files));
    const before = Object.fromEntries(files.paths().map((path) => [path, files.read(path) ?? ""]));
    for (const term of model.terms.filter((t) => t.relations.length > 1).slice(0, 5)) {
      const there = await renamed(before, term.id, "Quite Another Name");
      assert.equal(there.refused, undefined);
      const between = { ...before, ...there.files };
      const back = await renamed(between, `${term.context}/quite-another-name`, term.name);
      assert.equal(back.refused, undefined);
      const after = { ...between, ...back.files };
      for (const path of Object.keys(before)) {
        // A term may already have Former Names. Remove only the addition made by this round trip.
        const kept = after[path]
          .replace(/^- _Renamed from_: Quite Another Name\n/m, "")
          .replace(/^(- _Renamed from_: .+), Quite Another Name$/m, "$1");
        assert.equal(kept, before[path], `${path} after renaming ${term.name} there and back`);
      }
    }
  }
});

test("a rename changes the name, the relations that point at it, the mentions of it, and notes the old name", async () => {
  const before = await checked(FILES);
  assert.deepEqual(
    before.diagnostics.filter((d) => d.severity === "error"),
    [],
  );
  const written = await renamed(FILES, "routing/leg", "Passage");
  assert.equal(written.refused, undefined);
  assert.deepEqual(Object.keys(written.files).toSorted(), ["routing/GLOSSARY.md", "voyages/GLOSSARY.md"]);

  const routing = written.files["routing/GLOSSARY.md"];
  // Plural and possessive endings stay as they were written, inside the bold or outside it.
  assert.match(
    routing,
    /an ordered list of \*\*Passages\*\*\. Each \*\*Passage\*\*'s end\nis the next \*\*Passage\*\*'s start\./,
  );
  assert.match(routing, /- _has_: one or more \*\*Passage\*\*\n/);
  // The term's own name, a bold mention of itself, and the old name noted after Avoid.
  assert.match(
    routing,
    /\*\*Passage\*\*: One stretch of an \*\*Itinerary\*\*\. A Leg is sailed once, and a \*\*Passage\*\* never\ncrosses land\.\n- _Avoid_: Segment, Stretch\n- _Renamed from_: Leg\n- _Kind_: value\n/,
  );
  assert.match(routing, /- _Replaced by_: \*\*Passage\*\*\n/);
  assert.match(routing, /- _Is a_: \*\*Passage\*\*\n- _State of_: \*\*Passage\*\*\n/);
  // Prose outside the language is not read, and so not rewritten.
  assert.match(routing, /A \*\*Leg\*\* was once called a hop\./);
  assert.match(routing, /Finding a way\. A Leg is one part of it\./);

  // Another context: the mention, and the relation with its context in brackets.
  const voyages = written.files["voyages/GLOSSARY.md"];
  assert.match(voyages, /any number of \*\*Passage\*\*s\.\n- _sails_: any number of \*\*Passage\*\* \(Routing\)\n/);

  // A term of the same name in a context that goes its own way is another term, and is left alone.
  assert.equal(written.files["billing/GLOSSARY.md"], undefined);
  assert.equal(written.files["GLOSSARY-MAP.md"], undefined);

  // Only the lines that say something of the term changed, and one was added.
  for (const path of Object.keys(written.files)) {
    const was = FILES[path].split("\n");
    const now = lines(written, path).filter((l) => l !== "- _Renamed from_: Leg");
    assert.equal(now.length, was.length);
    const differing = now.flatMap((l, i) => (l === was[i] ? [] : [i + 1]));
    assert.deepEqual(
      differing,
      written.changed.filter((c) => c.file === path && !c.what.startsWith("a Former Name")).map((c) => c.line),
    );
  }

  // What still says "Leg" in plain words is listed for a person, and bold words that mean Billing's Leg are not.
  const left = written.leftAlone.map((l) => `${l.file}:${l.line}`);
  assert.ok(left.includes("GLOSSARY-MAP.md:17"));
  assert.ok(left.includes("routing/GLOSSARY.md:3"));
  assert.ok(left.includes("routing/GLOSSARY.md:14"));
  assert.ok(left.includes("routing/GLOSSARY.md:30"));
  assert.ok(!left.some((l) => l.startsWith("billing/")));

  const after = await checked({ ...FILES, ...written.files });
  const told = (d: Finding): string => `${d.code}: ${d.message}`.replaceAll("Passage", "Leg");
  // The two terms called Leg no longer share a name, and nothing else is reported that was not before.
  const but = (found: Finding[]): string[] =>
    found
      .filter((d) => d.code !== "shared-name")
      .map(told)
      .toSorted();
  assert.deepEqual(but(after.diagnostics), but(before.diagnostics));
  const passage = after.model.terms.find((t) => t.id === "routing/passage");
  assert.deepEqual(passage?.renamedFrom, [{ name: "Leg", context: "routing" }]);
  const pointing = (m: Model, id: string): number =>
    m.terms.reduce((n, t) => n + t.relations.filter((r) => r.target === id).length + (t.replacedBy === id ? 1 : 0), 0);
  assert.equal(pointing(after.model, "routing/passage"), pointing(before.model, "routing/leg"));
  assert.equal(pointing(after.model, "billing/leg"), 1);
});

test("line endings, front matter and a missing last newline come through a rename", async () => {
  const files = {
    "GLOSSARY-MAP.md": MAP,
    "routing/GLOSSARY.md": `---\nowner: someone\n---\n${ROUTING}`.replaceAll("\n", "\r\n"),
    "voyages/GLOSSARY.md": VOYAGES.replace(/\n$/, ""),
    "billing/GLOSSARY.md": `${BILLING}\n**Fee**: A small charge`,
  };
  const written = await renamed(files, "routing/leg", "Passage");
  const routing = written.files["routing/GLOSSARY.md"];
  assert.ok(routing.startsWith("---\r\nowner: someone\r\n---\r\n# Routing\r\n"));
  assert.ok(!/[^\r]\n/.test(routing));
  assert.match(routing, /- _Avoid_: Segment, Stretch\r\n- _Renamed from_: Leg\r\n- _Kind_: value\r\n/);
  // The last line, which has no newline, is where Voyages declares the term as an Outside Term.
  assert.match(written.files["voyages/GLOSSARY.md"], /- _sails_: any number of \*\*Passage\*\* \(Routing\)\n/);
  assert.ok(written.files["voyages/GLOSSARY.md"].endsWith("### Routing\n\n- **Passage**"));

  // A term that is the last line of a file with no newline is given one, so that the Former Name has a line.
  const fee = await renamed(files, "billing/fee", "Surcharge");
  assert.ok(fee.files["billing/GLOSSARY.md"].endsWith("\n**Surcharge**: A small charge\n- _Renamed from_: Fee"));
});

test("a term that had Former Names keeps them, and one that takes a word it avoided no longer avoids it", async () => {
  const first = await renamed(FILES, "routing/leg", "Stretch");
  assert.match(first.files["routing/GLOSSARY.md"], /- _Avoid_: Segment\n- _Renamed from_: Leg\n- _Kind_: value\n/);
  const second = await renamed({ ...FILES, ...first.files }, "routing/stretch", "Passage");
  assert.match(
    second.files["routing/GLOSSARY.md"],
    /- _Avoid_: Segment\n- _Renamed from_: Leg, Stretch\n- _Kind_: value\n/,
  );
  // Taking an old name back takes it off the Former Names.
  const third = await renamed({ ...FILES, ...first.files, ...second.files }, "routing/passage", "Leg");
  assert.match(
    third.files["routing/GLOSSARY.md"],
    /\*\*Leg\*\*: One stretch.*\n.*\n- _Avoid_: Segment\n- _Renamed from_: Stretch, Passage\n/,
  );
});

test("a rename that would leave two terms of one name, or a term named by an Avoided Word, is refused", async () => {
  const refused = async (term: string, to: string): Promise<string> => {
    const written = await renamed(FILES, term, to);
    assert.deepEqual(written.files, {});
    assert.deepEqual(written.changed, []);
    return written.refused ?? "";
  };
  assert.match(await refused("routing/leg", "Itinerary"), /already a term in Routing/);
  assert.match(await refused("routing/leg", "path"), /Avoided Word of "Itinerary"/);
  assert.match(await refused("routing/leg", "Leg"), /already called that/);
  assert.match(await refused("routing/leg", "  "), /cannot be the name/);
  assert.match(await refused("routing/nothing", "Something"), /no term/);
  // The same word in another context is that context's own business.
  assert.equal((await renamed(FILES, "billing/charge", "Itinerary")).refused, undefined);
});

const V1_MAP = `# Shipping

Moving cargo.

## Contexts

- [Routing](routing/GLOSSARY.md) \`routing\` (core)
- [Voyages](voyages/GLOSSARY.md) \`voyages\` (supporting)
- [Billing](billing/GLOSSARY.md) \`billing\` (generic)
- [Places](places/GLOSSARY.md) \`places\` (generic)

## Relationships

A sentence between the lists stays as it is.

- **Routing → Voyages, Billing** (customer-supplier, open-host-service): Each Leg.
- **Places ↔ every other context** (shared-kernel): Port.
* **Billing ↔ Voyages** (separate-ways): Nothing.
`;
const V1_FILES: Record<string, string> = {
  "GLOSSARY-MAP.md": `---\nglossary-format: 1\nallow-patterns: shared-kernel\nchecks: avoided-words\n---\n\n${V1_MAP}`,
  "routing/GLOSSARY.md": ROUTING.replace("crosses land.", "crosses land, and ends at a **Port**."),
  "voyages/GLOSSARY.md": VOYAGES.replace(/\n## From other contexts[\s\S]*$/, ""),
  "billing/GLOSSARY.md": `${BILLING}\n**Route Fee**: What one **Itinerary** costs.\n`,
  "places/GLOSSARY.md": "# Places\n\nWhere things are.\n\n## Language\n\n### Places\n\n**Port**: Where a ship calls.\n",
};

test("upgrade rewrites a model of format version 1 as the newest, and it then reads the same", async () => {
  assert.equal(typeof translator.writer?.upgrade, "function");
  const before = await checked(V1_FILES);
  assert.deepEqual(
    before.diagnostics.filter((d) => d.code === "old-format-version").map((d) => d.line),
    [2],
  );
  const written = await upgrade(inMemory(V1_FILES));
  assert.equal(written.refused, undefined);
  assert.deepEqual(Object.keys(written.files).toSorted(), [
    "GLOSSARY-MAP.md",
    "billing/GLOSSARY.md",
    "routing/GLOSSARY.md",
    "voyages/GLOSSARY.md",
  ]);

  // The map: the version, no patterns, each relationship from the end that needs to the end that is needed.
  assert.equal(
    written.files["GLOSSARY-MAP.md"],
    `---\nglossary-format: 3\nchecks: avoided-words\n---\n\n${V1_MAP.slice(0, V1_MAP.indexOf("- **Routing"))}- **Voyages -> Routing**: Each Leg.
- **Billing -> Routing**: Each Leg.
- **Places <-> every other context**: Port.
`,
  );
  // Each glossary declares what it takes, under the context it comes from, in the map's order.
  assert.ok(
    written.files["routing/GLOSSARY.md"].endsWith(
      "A **Leg** was once called a hop.\n\n## From other contexts\n\n### Places\n\n- **Port**\n",
    ),
  );
  assert.ok(
    written.files["voyages/GLOSSARY.md"].endsWith(
      "- _sails_: any number of **Leg** (Routing)\n\n## From other contexts\n\n### Routing\n\n- **Leg**\n",
    ),
  );
  assert.ok(
    written.files["billing/GLOSSARY.md"].endsWith("\n## From other contexts\n\n### Routing\n\n- **Itinerary**\n"),
  );

  // Read again, nothing new is reported, and every name points where it did.
  const files = { ...V1_FILES, ...written.files };
  const after = await checked(files);
  const told = (found: Finding[]): string[] =>
    found.filter((d) => d.code !== "old-format-version").map((d) => `${d.code} ${d.term ?? ""}`);
  assert.deepEqual(told(after.diagnostics), told(before.diagnostics));
  const pointing = (m: Model): string[] =>
    m.terms.flatMap((t) =>
      [...t.relations.map((r) => r.target), ...t.mentions.map((x) => x.target)].map((id) => `${t.id} ${id}`),
    );
  assert.deepEqual(pointing(after.model), pointing(before.model));
  // Where each end needs the other, the two stay in the order they were written in.
  const related = (m: Model): string[] =>
    m.contextRelationships.map((r) =>
      r.mutual ? [r.downstream, r.upstream].toSorted().join(" <-> ") : `${r.downstream} -> ${r.upstream}`,
    );
  assert.deepEqual(related(after.model), related(before.model));
  assert.deepEqual(related(after.model), [
    "voyages -> routing",
    "billing -> routing",
    "places <-> routing",
    "places <-> voyages",
    "billing <-> places",
  ]);

  // A model already written in the newest version is left alone.
  const again = await upgrade(inMemory(files));
  assert.match(again.refused ?? "", /already written in format version 3/);
  assert.deepEqual(again.files, {});

  // A map with no front matter is given one.
  const bare = await upgrade(inMemory({ ...V1_FILES, "GLOSSARY-MAP.md": V1_MAP }));
  assert.ok(bare.files["GLOSSARY-MAP.md"].startsWith("---\nglossary-format: 3\n---\n\n# Shipping\n"));
});

test("upgrade rewrites format version 2 as well, and keeps To review, Unreviewed terms and what a group says of itself", async () => {
  const underReview = "\n## To review\n\n- [Billing](billing/GLOSSARY.md) `billing` (generic)\n";
  const v2: Record<string, string> = {
    ...V1_FILES,
    "GLOSSARY-MAP.md": V1_FILES["GLOSSARY-MAP.md"]
      .replace("glossary-format: 1", "glossary-format: 2")
      .replace("- [Billing](billing/GLOSSARY.md) `billing` (generic)\n", "")
      .replace("\n## Relationships\n", `${underReview}\n## Relationships\n`),
    "billing/GLOSSARY.md": `${V1_FILES["billing/GLOSSARY.md"]}- _Status_: unreviewed\n`,
    "places/GLOSSARY.md": V1_FILES["places/GLOSSARY.md"].replace("### Places\n", "### Places\n\nWhere ships call.\n"),
  };
  const before = await checked(v2);
  assert.deepEqual(
    before.diagnostics.filter((d) => d.severity === "error"),
    [],
  );
  assert.match(
    before.diagnostics.find((d) => d.code === "old-format-version")?.message ?? "",
    /written in format version 2/,
  );
  const written = await upgrade(inMemory(v2));
  assert.equal(written.refused, undefined);
  const map = written.files["GLOSSARY-MAP.md"];
  assert.ok(map.startsWith("---\nglossary-format: 3\n"));
  assert.ok(map.includes(underReview));
  assert.ok(map.includes("- **Voyages -> Routing**: Each Leg."));
  const after = await checked({ ...v2, ...written.files });
  assert.deepEqual(
    after.diagnostics.filter((d) => d.severity === "error" || d.code === "old-format-version"),
    [],
  );
  assert.equal(after.model.contexts.find((c) => c.id === "billing")?.underReview, true);
  assert.equal(after.model.terms.find((t) => t.id === "billing/route-fee")?.status, "unreviewed");
  assert.deepEqual(after.model.contexts.find((c) => c.id === "places")?.groupDescriptions, {
    Places: "Where ships call.",
  });
});

test("declaring Outside Terms adds those a context uses, takes out those it does not, and keeps what it says of each", async () => {
  const section = (text: string): string => text.slice(text.indexOf("## From other contexts"));
  const files = {
    ...FILES,
    "GLOSSARY-MAP.md": MAP.replace("- **Voyages -> Routing**:", "- **Voyages -> Routing, Billing**:"),
    "voyages/GLOSSARY.md": VOYAGES.replace("**Leg**s.", "**Leg**s, each for a **Charge**.").replace(
      "- **Leg**\n",
      "- **Leg**: Here, only one that is sailed.\n- **Itinerary**\n",
    ),
  };
  const before = await checked(files);
  assert.deepEqual(
    before.diagnostics.filter((d) => /outside-term/.test(d.code)).map((d) => d.code),
    ["undeclared-outside-term", "unused-outside-term"],
  );
  const written = await declareOutsideTerms(inMemory(files));
  assert.deepEqual(Object.keys(written.files), ["voyages/GLOSSARY.md"]);
  assert.equal(
    section(written.files["voyages/GLOSSARY.md"]),
    "## From other contexts\n\n### Routing\n\n- **Leg**: Here, only one that is sailed.\n\n### Billing\n\n- **Charge**\n",
  );
  assert.deepEqual(
    written.changed.map((c) => c.what),
    ["an Outside Term declared: Charge", "an Outside Term no longer declared: Itinerary"],
  );
  const after = await checked({ ...files, ...written.files });
  assert.deepEqual(
    after.diagnostics.filter((d) => /outside-term/.test(d.code)),
    [],
  );

  // Nothing to do: no file is touched, and a section between two others stays where it is.
  assert.deepEqual((await declareOutsideTerms(inMemory({ ...files, ...written.files }))).files, {});
  const between = `${VOYAGES.replace("- **Leg**\n", "")}\n## Notes\n\nKept.\n`;
  const placed = await declareOutsideTerms(inMemory({ ...FILES, "voyages/GLOSSARY.md": between }));
  assert.ok(
    placed.files["voyages/GLOSSARY.md"].endsWith(
      "## From other contexts\n\n### Routing\n\n- **Leg**\n\n## Notes\n\nKept.\n",
    ),
  );

  // A context that no longer takes anything loses the section.
  const alone = await declareOutsideTerms(
    inMemory({
      ...FILES,
      "voyages/GLOSSARY.md": VOYAGES.replace(/\*\*Leg\*\*s\./, "legs.").replace(/- _sails_.*\n/, ""),
    }),
  );
  assert.ok(!alone.files["voyages/GLOSSARY.md"].includes("From other contexts"));
  assert.ok(alone.files["voyages/GLOSSARY.md"].endsWith("of any number of legs.\n"));

  // Format version 1 declares none.
  assert.match((await declareOutsideTerms(inMemory(V1_FILES))).refused ?? "", /format version 1/);
});

const sharedMap = `---
glossary-format: 3
---
# Planning

## Contexts

- [Viewing](view/GLOSSARY.md) \`view\`
  - [Map Geography](view/GLOSSARY.md#map-geography) \`geography\`
  - [Visibility](view/GLOSSARY.md#visibility) \`visibility\`
    - [Filters](view/GLOSSARY.md#filters) \`filters\`
- [Rendering](view/render/GLOSSARY.md) \`render\`
`;
const sharedFile = "view/GLOSSARY.md";
const sharedFiles = {
  "GLOSSARY-MAP.md": sharedMap,
  "view/render/GLOSSARY.md": "# Rendering\n\n## Language\n",
  [sharedFile]: `# Viewing

## Language

### Views

**Map**: A diagram.

## Nested contexts

### Map Geography

**Item**: A location.

### Visibility

**Item**: A thing shown on a **Map**.
- _appears on_: **Map** (Viewing)

#### From other contexts

##### Viewing

- **Map**

### Filters

What to show.

#### Language

##### Choices

**Filter**: A choice.

## Notes

Keep this.
`,
};

test("shared Glossary headings give distinct languages, physical lines and just one directory scope", async () => {
  const loaded = await read(inMemory(sharedFiles));
  const { model, diagnostics } = check(loaded);
  assert.deepEqual(
    diagnostics.filter((d) => d.severity === "error"),
    [],
  );
  assert.deepEqual(loaded.files, ["GLOSSARY-MAP.md", sharedFile, "view/render/GLOSSARY.md"]);
  assert.deepEqual(loaded.scopes, [
    { context: "view", dir: "view" },
    { context: "render", dir: "view/render" },
  ]);
  assert.deepEqual(
    model.contexts.map((c) => [c.id, c.parent, c.groups]),
    [
      ["view", undefined, ["Views"]],
      ["geography", "view", []],
      ["visibility", "view", []],
      ["filters", "visibility", ["Choices"]],
      ["render", "view", []],
    ],
  );
  assert.equal(model.contexts[3].summary, "What to show.");
  assert.deepEqual(
    model.terms.map((t) => t.id),
    ["view/map", "geography/item", "visibility/item", "filters/filter"],
  );
  assert.deepEqual(model.contextRelationships, []);
  const item = model.terms[2];
  assert.deepEqual(item.source, { file: sharedFile, line: 17 });
  assert.deepEqual(item.relations[0].source, { file: sharedFile, line: 18 });
  assert.equal(item.relations[0].target, "view/map");
  assert.equal(item.mentions[0].target, "view/map");
  assert.deepEqual(model.outsideTerms[0].source, { file: sharedFile, line: 24 });
  assert.equal(model.outsideTerms[0].context, "visibility");
  assert.equal(model.terms[3].source?.line, 34);
  const changed = await renamed(sharedFiles, "visibility/item", "Element");
  assert.equal(changed.changed[0].file, sharedFile);
  assert.equal(changed.changed[0].line, 17);
  assert.match(changed.files[sharedFile], /\*\*Item\*\*: A location\./);
  assert.match(changed.files[sharedFile], /\*\*Element\*\*: A thing/);
  assert.ok(changed.files[sharedFile].endsWith("## Notes\n\nKeep this.\n"));
});

test("declare patches only the child that uses an Outside Term, without implicit inheritance", async () => {
  const files = {
    ...sharedFiles,
    [sharedFile]: sharedFiles[sharedFile].replace("#### From other contexts\n\n##### Viewing\n\n- **Map**\n\n", ""),
  };
  const { diagnostics } = await checked(files);
  assert.ok(diagnostics.some((d) => d.code === "undeclared-outside-term" && d.file === sharedFile));
  const written = await declareOutsideTerms(inMemory(files));
  assert.deepEqual(Object.keys(written.files), [sharedFile]);
  assert.match(
    written.files[sharedFile],
    /### Visibility[\s\S]*#### From other contexts\n\n##### Viewing\n\n- \*\*Map\*\*\s+### Filters/,
  );
  assert.deepEqual((await declareOutsideTerms(inMemory({ ...files, ...written.files }))).files, {});
});

test("missing, duplicate, unindented and unlisted nested headings cannot silently import the parent's Terms", async () => {
  const files = {
    ...sharedFiles,
    "GLOSSARY-MAP.md": sharedMap.replace("  - [Visibility]", "- [Visibility]").replace("#filters", "#missing"),
    [sharedFile]: sharedFiles[sharedFile].replace("## Notes", "### Map Geography\n\n## Notes"),
  };
  const { model, diagnostics } = await checked(files);
  for (const pattern of [/Indent a link/, /No heading for #missing/, /unique heading/, /#filters under/])
    assert.ok(
      diagnostics.some((d) => pattern.test(d.message)),
      pattern.source,
    );
  assert.ok(!model.terms.some((t) => t.context === "filters"));
  assert.deepEqual(
    model.terms.filter((t) => t.context === "view").map((t) => t.name),
    ["Map"],
  );
});

const questionsOfRouting = (text: string): ModelFiles => {
  const texts: Record<string, string> = {
    "GLOSSARY-MAP.md": MAP.replace("- **Voyages -> Routing**", "- **Voyages <-> Routing**").replace(
      "- [Billing](billing/GLOSSARY.md) `billing` (generic)\n",
      "",
    ),
    "routing/GLOSSARY.md": `# Routing\n\nA way.\n\n## Language\n\n**Leg**: One part of a way.\n\n## Open questions\n\n${text}`,
    "voyages/GLOSSARY.md": "# Voyages\n\nSailings.\n\n## Language\n\n**Voyage**: One sailing.\n",
  };
  return { paths: () => Object.keys(texts), read: (path) => texts[path] ?? null };
};

test("a rename reaches the Open Questions that mention the term, and nothing after them", async () => {
  const files = questionsOfRouting(
    "- **Leg**: whether two **Leg**s\n  make one **Leg**.\n\nWe asked about **Leg** twice.\n",
  );
  const { files: written, leftAlone } = await rename(files, { term: "routing/leg", to: "Passage" });
  const text = written["routing/GLOSSARY.md"];
  assert.match(text, /- \*\*Passage\*\*: whether two \*\*Passage\*\*s\n {2}make one \*\*Passage\*\*\./);
  assert.match(text, /We asked about \*\*Leg\*\* twice\./);
  assert.deepEqual(
    leftAlone.filter((l) => l.file.startsWith("routing/")).map((l) => l.what),
    ["We asked about **Leg** twice."],
  );
});

test("declare keeps an Outside Term that only an Open Question mentions", async () => {
  const files = questionsOfRouting("- **Leg**: whether a **Voyage** has one.\n");
  const { files: written } = await declareOutsideTerms(files);
  assert.match(written["routing/GLOSSARY.md"], /## From other contexts\n\n### Voyages\n\n- \*\*Voyage\*\*\n/);
  const again = await declareOutsideTerms({ ...files, read: (path) => written[path] ?? files.read(path) });
  assert.deepEqual(again.files, {});
});
