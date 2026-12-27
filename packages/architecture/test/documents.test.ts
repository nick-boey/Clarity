import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import type { TestContext } from "node:test";
import { load } from "@clarity/authoring";
import { normalise } from "@clarity/model";
import type { DocumentSurvey } from "../src/document.ts";
import { readDocument, surveyDocuments } from "../src/documents.ts";
import { pick } from "../src/files.ts";
import { frontMatter, parseMarkdown } from "../src/markdown.ts";
import { DEFAULTS, parseSettings } from "../src/settings.ts";

function files(t: TestContext, contents: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), "clarity-documents-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const [path, text] of Object.entries(contents)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
  return dir;
}

/** A small model: Routing, with Legs nested in it, and Booking. */
const MODEL = {
  "GLOSSARY-MAP.md": [
    "---\nglossary-format: 3\n---\n# Shipping\n\nMoving cargo.\n\n## Contexts\n",
    "- [Routing](src/routing/GLOSSARY.md) `routing`",
    "  - [Legs](src/routing/legs/GLOSSARY.md) `legs`",
    "- [Booking](src/booking/GLOSSARY.md) `booking`\n",
  ].join("\n"),
  "src/routing/GLOSSARY.md": "# Routing\n\nFinding a way.\n\n## Language\n\n**Route**: A way.\n",
  "src/routing/legs/GLOSSARY.md": "# Legs\n\nParts of a way.\n\n## Language\n\n**Leg**: A part.\n",
  "src/booking/GLOSSARY.md": "# Booking\n\nTaking orders.\n\n## Language\n\n**Order**: A wish.\n",
};
async function survey(dir: string): Promise<DocumentSurvey> {
  const { model: raw, scopes = [], leftOut = [] } = await load(dir);
  const { model } = normalise(raw);
  return surveyDocuments({ model, dir, scopes, leftOut });
}

test("patterns pick files as they are documented to", (t) => {
  const dir = files(
    t,
    Object.fromEntries(
      [
        "a.md",
        "a.ts",
        "in/b.md",
        "in/c.md",
        "in/deep/er/d.md",
        "in/.hidden/x.md",
        "in/node_modules/x.md",
        "in/out/x.md",
        "top/e.md",
      ].map((path) => [path, ""]),
    ),
  );
  const picked = (include: string[], exclude: string[] = [], from = "in"): string[] =>
    pick(dir, from, { include, exclude }, ["in/out/"]);
  assert.deepEqual(picked(["*.md"]), ["in/b.md", "in/c.md"]);
  assert.deepEqual(picked(["**/*.md"]), ["in/b.md", "in/c.md", "in/deep/er/d.md"]);
  assert.deepEqual(picked(["deep/**/*.md"]), ["in/deep/er/d.md"]);
  assert.deepEqual(picked(["{b,x}.md", "?.ts"]), ["in/b.md"]);
  assert.deepEqual(picked(["../*.md"]), ["a.md"]);
  assert.deepEqual(picked(["/top/*.md"]), ["top/e.md"]);
  assert.deepEqual(picked(["../../*.md"]), [], "nothing is picked from outside the repository");
  assert.deepEqual(picked(["**/*.md"], ["d.md", "/in/c.md"]), ["in/b.md"]);
  assert.deepEqual(picked(["**/*.md"], ["deep/**"]), ["in/b.md", "in/c.md"]);
  assert.deepEqual(picked(["*.{md,ts}"], [], ""), ["a.md", "a.ts"]);
});

test("clarity.toml changes what it says and nothing else, and what is wrong in it is reported", () => {
  const { settings, findings } = parseSettings(
    [
      "[documents]",
      'include = ["*.md", "docs/**/*.md"]',
      "[documents.contexts.routing]",
      'exclude = ["DRAFT.md"]',
      "[decisions]",
      'link-by = ["location", "guess"]',
      'mentions = ["Decision {number}", "Decision"]',
      "status = 3",
      "folder = 1",
      "[other]",
    ].join("\n"),
  );
  assert.deepEqual(settings.documents, { ...DEFAULTS.documents, include: ["*.md", "docs/**/*.md"] });
  assert.deepEqual(settings.contexts, { routing: { exclude: ["DRAFT.md"] } });
  assert.deepEqual(settings.decisions, {
    ...DEFAULTS.decisions,
    linkBy: ["location"],
    mentions: ["Decision {number}"],
  });
  assert.deepEqual(
    findings.map((f) => `${f.severity} ${f.code} ${/"([^"]+)"/.exec(f.message)?.[1]}`),
    [
      "error unknown-setting other",
      "error unknown-setting decisions.folder",
      "error unknown-setting decisions.link-by",
      "error unknown-setting decisions.mentions",
      "error unknown-setting decisions.status",
    ],
  );

  const broken = parseSettings("[documents]\ninclude = [");
  assert.deepEqual(broken.settings, DEFAULTS);
  assert.deepEqual(
    broken.findings.map((f) => [f.code, f.line]),
    [["settings-unreadable", 2]],
  );
});

test("the defaults in the description of the format are the defaults", () => {
  const page = readFileSync(new URL("../../../docs/architecture-format.md", import.meta.url), "utf8");
  const written = /These are the defaults:\n\n```toml\n([\s\S]*?)```/.exec(page)![1];
  assert.deepEqual(parseSettings(written), { settings: DEFAULTS, findings: [] });
});

test("Markdown becomes plain values, without any HTML that is in it", () => {
  const blocks = parseMarkdown(
    [
      "## One & `two`!",
      "",
      'A <b onclick="x()">bold</b> word<br>and [a link](x.md). &lt;b&gt;',
      "",
      '<script src="x"></script>',
      "",
      "<div>Kept <img src=x onerror=y></div>",
      "",
      "- [x] done",
      "- [ ] not",
      "",
      "| a | b |",
      "| :-- | --: |",
      "| 1 | 2 |",
      "",
      "## One & `two`!",
    ].join("\n"),
    { target: (href) => ({ file: href }) },
  );
  assert.deepEqual(blocks, [
    { type: "heading", depth: 2, id: "one--two", content: ["One & ", { type: "code", text: "two" }, "!"] },
    {
      type: "paragraph",
      content: [
        "A ",
        "bold",
        " word",
        { type: "break" },
        "and ",
        { type: "link", to: { file: "x.md" }, content: ["a link"] },
        ". <b>",
      ],
    },
    { type: "paragraph", content: ["Kept"] },
    {
      type: "list",
      start: null,
      items: [
        { done: true, content: [{ type: "paragraph", content: ["done"] }] },
        { done: false, content: [{ type: "paragraph", content: ["not"] }] },
      ],
    },
    { type: "table", align: ["left", "right"], head: [["a"], ["b"]], rows: [[["1"], ["2"]]] },
    { type: "heading", depth: 2, id: "one--two-1", content: ["One & ", { type: "code", text: "two" }, "!"] },
  ]);
  assert.deepEqual(frontMatter("---\nstatus: \"accepted\"\ncontexts: [a, 'b']\nmodules:\n  - c\n---\nRest").values, {
    status: ["accepted"],
    contexts: ["a", "b"],
    modules: ["c"],
  });
});

test("a Document is about the context it lies beside, and a Decision Record about those it is tied to", async (t) => {
  const dir = files(t, {
    ...MODEL,
    "src/routing/ARCHITECTURE.md": "# Routing architecture\n\nSee [why](../../docs/adr/0002-second.md) and ADR 0001.\n",
    "src/routing/AGENTS.md": "# For agents\n",
    "src/routing/legs/README.md": "No heading.\n",
    "src/routing/docs/more.md": "# More\n",
    "docs/adr/README.md": "# About these\n",
    "docs/adr/0001-first.md":
      "---\nstatus: superseded\ncontexts: [Booking, nowhere]\nmodules: [src/a]\n---\n# 1. First\n",
    "docs/adr/0002-second.md": "# Second\n",
    "docs/adr/0003-third.md": "# Third\n",
  });
  const found = await survey(dir);
  assert.deepEqual(found.documents, [
    { path: "src/routing/ARCHITECTURE.md", title: "Routing architecture", contexts: ["routing"] },
    { path: "src/routing/legs/README.md", title: "README.md", contexts: ["legs"] },
  ]);
  assert.equal(found.glossaries["src/routing/legs/GLOSSARY.md"], "legs");
  assert.deepEqual(found.decisions, [
    {
      path: "docs/adr/0001-first.md",
      title: "1. First",
      contexts: ["routing", "booking"],
      status: "superseded",
      modules: ["src/a"],
    },
    { path: "docs/adr/0002-second.md", title: "Second", contexts: ["routing"], status: "", modules: [] },
    { path: "docs/adr/0003-third.md", title: "Third", contexts: [], status: "", modules: [] },
  ]);
  assert.deepEqual(
    found.findings.map((f) => `${f.severity} ${f.code} ${f.file ?? ""}`),
    ["warning unknown-decision-context docs/adr/0001-first.md", "info decision-without-context "],
  );
});

test("clarity.toml reaches further, for all contexts or for one, and can tie by location", async (t) => {
  const dir = files(t, {
    ...MODEL,
    "src/routing/README.md": "# Routing\n",
    "src/routing/docs/more.md": "# More\n",
    "src/routing/legs/docs/inner.md": "# Inner\n",
    "src/booking/docs/more.md": "# Not asked for\n",
    "src/booking/decisions/1-one.md": "---\nabout: legs\n---\n# One\n",
    "clarity.toml": [
      "[documents.contexts.routing]",
      'include = ["**/*.md"]',
      "[documents.contexts.gone]",
      "[decisions]",
      'include = ["src/**/decisions/*.md"]',
      'link-by = ["location", "front-matter"]',
      'contexts = "about"',
    ].join("\n"),
  });
  const { documents, decisions, findings } = await survey(dir);
  assert.deepEqual(
    documents.map((d) => [d.path, d.contexts]),
    [
      ["src/routing/docs/more.md", ["routing"]],
      ["src/routing/README.md", ["routing"]],
    ],
  );
  assert.deepEqual(
    decisions.map((d) => [d.path, d.contexts]),
    [["src/booking/decisions/1-one.md", ["legs", "booking"]]],
  );
  assert.deepEqual(
    findings.map((f) => f.code),
    ["unknown-setting"],
  );
});

test("a Document's links lead to files of the repository, and nothing outside it is opened", (t) => {
  const dir = files(t, {
    ...MODEL,
    "docs/adr/0001-first.md": "# First\n",
    "docs/adr/0002-second.md": "# Second\n",
    "docs/adr/0002-other.md": "# Other\n",
    "src/routing/README.md":
      "# Routing\n\n[a](legs/README.md#two%20words) [b](#here) [c](a.c4) [d](https://example.com) [e](/docs/x.md) ADR 0001, ADR 0002, ADR-0001x",
    ".secret/x.md": "# Hidden\n",
    "notes.txt": "Not Markdown",
  });
  const link = (to: object, word: string) => ({ type: "link", to, content: [word] });
  assert.deepEqual(readDocument(dir, "src/routing/README.md"), {
    path: "src/routing/README.md",
    title: "Routing",
    blocks: [
      {
        type: "paragraph",
        content: [
          link({ document: "src/routing/legs/README.md", at: "two words" }, "a"),
          " ",
          link({ at: "here" }, "b"),
          " ",
          link({ file: "src/routing/a.c4" }, "c"),
          " ",
          link({ url: "https://example.com" }, "d"),
          " ",
          link({ document: "docs/x.md" }, "e"),
          " ",
          link({ document: "docs/adr/0001-first.md" }, "ADR 0001"),
          ", ADR 0002, ADR-0001x",
        ],
      },
    ],
  });
  const outside = files(t, { "x.md": "# Outside\n" });
  symlinkSync(join(outside, "x.md"), join(dir, "linked.md"));
  for (const path of ["linked.md", `../${outside.split("/").at(-1)}/x.md`, ".secret/x.md", "notes.txt", "none.md"])
    assert.equal(readDocument(dir, path), null, path);
});

test("a Document about the whole repository is about no context", async (t) => {
  const more = {
    "ARCHITECTURE.md": "# The whole\n",
    "README.md": "# Read me\n",
    "docs/guide.md": "# Guide\n",
    "docs/adr/1-x.md": "# X\n",
  };
  const listed = (found: DocumentSurvey): [string, string[]][] => found.documents.map((d) => [d.path, d.contexts]);
  assert.deepEqual(listed(await survey(files(t, { ...MODEL, ...more }))), [["ARCHITECTURE.md", []]]);
  const chosen = files(t, {
    ...MODEL,
    ...more,
    "src/booking/WHY.md": "# Why\n",
    "clarity.toml": '[documents]\nwhole = ["docs/**/*.md", "src/booking/WHY.md", "GLOSSARY-MAP.md"]\n',
  });
  assert.deepEqual(listed(await survey(chosen)), [
    ["src/booking/WHY.md", ["booking"]],
    ["docs/guide.md", []],
  ]);
});
