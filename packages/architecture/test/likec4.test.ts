import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import type { TestContext } from "node:test";
import { LIKEC4_FILE, readLikeC4, translateLikeC4 } from "../src/likec4.ts";
import type { LikeC4Export } from "../src/likec4.ts";

/** What LikeC4 1.56 exports for a small shipping company, cut down to what is read. */
const EXPORT: LikeC4Export = {
  projectId: "shipping",
  elements: {
    clerk: { id: "clerk", title: "Clerk", kind: "actor", style: { shape: "person" } },
    shop: { id: "shop", title: "Shop", kind: "system", tags: ["system"] },
    "shop.api": {
      id: "shop.api",
      title: "API",
      kind: "webServer",
      tags: ["container"],
      technology: "Node",
      description: { txt: "Answers clerks." },
    },
    "shop.api.routing": {
      id: "shop.api.routing",
      title: "Routing",
      kind: "library",
      tags: ["component"],
      metadata: { module: "./src/routing/" },
    },
    "shop.api.both": {
      id: "shop.api.both",
      title: "",
      kind: "library",
      metadata: { module: ["src/one", "src/two"] },
    },
  },
  relations: {
    r1: { title: "Books with", source: { model: "clerk" }, target: { model: "shop.api" } },
    r2: { title: "Asks", source: { model: "clerk" }, target: { model: "shop.api" } },
  },
  deployments: { relations: { d1: { title: "Copies to" } } },
  views: {
    index: {
      id: "index",
      _type: "element",
      title: "Everything",
      nodes: [
        { id: "clerk", modelRef: "clerk", title: "Clerk", parent: null },
        { id: "shop.api", modelRef: "shop.api", title: "API", parent: "shop", technology: "Node" },
      ],
      edges: [{ id: "e1", source: "clerk", target: "shop.api", label: "[...]", relations: ["r1", "r2"] }],
    },
    booking: {
      id: "booking",
      _type: "dynamic",
      title: null,
      nodes: [
        { id: "clerk", modelRef: "clerk", title: "Clerk" },
        { id: "shop.api", modelRef: "shop.api", title: "API" },
      ],
      edges: [
        { id: "step-10", source: "clerk", target: "shop.api", label: "Tenth" },
        { id: "step-02.2", source: "shop.api", target: "clerk", label: "Second again", dir: "back" },
        { id: "step-02.1", source: "clerk", target: "shop.api", label: "Second" },
        { id: "step-01", source: "clerk", target: "shop.api", label: "First" },
      ],
    },
    live: {
      id: "live",
      _type: "deployment",
      title: "Live",
      nodes: [
        { id: "prod", kind: "region", title: "Production", parent: null },
        { id: "prod.api", kind: "instance", modelRef: "shop.api", title: "API", parent: "prod" },
        { id: "prod.copy", kind: "vm", title: "Copy", parent: "prod" },
      ],
      edges: [{ id: "e1", source: "prod.api", target: "prod.copy", label: null, relations: ["d1"] }],
    },
  },
};

test("LikeC4 elements become Elements with a Level, a holder and Modules", () => {
  const { elements, connections } = translateLikeC4(EXPORT);
  const told = Object.fromEntries(elements.map((e) => [e.id, [e.name, e.level, e.parent, e.modules]]));
  assert.deepEqual(told, {
    clerk: ["Clerk", "person", null, []],
    shop: ["Shop", "system", null, []],
    "shop.api": ["API", "container", "shop", []],
    "shop.api.routing": ["Routing", "component", "shop.api", ["src/routing"]],
    "shop.api.both": ["shop.api.both", null, "shop.api", ["src/one", "src/two"]],
  });
  assert.equal(elements.find((e) => e.id === "shop.api")!.description, "Answers clerks.");
  assert.deepEqual(connections[0], { from: "clerk", to: "shop.api", label: "Books with" });
});

test("a Step that runs leftwards is a reply only to a Step that has had none", () => {
  const view = EXPORT.views!.booking;
  const [a, b, c] = ["a", "b", "c"];
  const steps: [string, string, boolean][] = [
    [a, b, false],
    [b, c, false],
    [c, b, true], // the answer
    [c, a, true], // asks the first one, which lies to its left
    [b, a, true], // the answer to the first Step
    [b, a, true], // says something nobody asked for
  ];
  const edges = steps.map(([source, target, back], i) => ({
    id: `step-${i + 1}`,
    source,
    target,
    ...(back && { dir: "back" }),
  }));
  const [diagram] = translateLikeC4({ views: { booking: { ...view, edges } } }).diagrams;
  assert.deepEqual(
    diagram.lines.map((l) => l.reply ?? false),
    [false, false, true, false, true, false],
  );
});

test("Diagrams come from the outside in", () => {
  const view = { ...EXPORT.views!.booking, _type: "element" as const, edges: [] };
  const views = {
    parts: { ...view, id: "parts", viewOf: "shop.api" },
    containers: { ...view, id: "containers", viewOf: "shop" },
    all: { ...view, id: "all" },
    index: { ...view, id: "index" },
  };
  const order = translateLikeC4({ views }).diagrams.map((d) => d.id);
  assert.deepEqual(order, ["index", "all", "containers", "parts"]);
});

test("each kind of view becomes a Diagram, and Steps stay in order", () => {
  const { diagrams } = translateLikeC4(EXPORT);
  const [structure, sequence, deployment] = diagrams;
  assert.deepEqual(
    diagrams.map((d) => [d.title, d.kind]),
    [
      ["Everything", "structure"],
      ["booking", "sequence"],
      ["Live", "deployment"],
    ],
  );
  assert.deepEqual(structure.lines[0].labels, ["Books with", "Asks"]);
  assert.equal(structure.items[1].parent, null, "a holder that is not drawn holds nothing");
  assert.deepEqual(
    sequence.lines.map((l) => [l.labels[0], l.reply ?? false]),
    [
      ["First", false],
      ["Second", false],
      ["Second again", true],
      ["Tenth", false],
    ],
  );
  assert.deepEqual(
    deployment.items.map((i) => [i.name, i.kind, i.parent, i.element]),
    [
      ["Production", "region", null, null],
      ["API", "container", "prod", "shop.api"],
      ["Copy", "vm", "prod", null],
    ],
  );
  assert.deepEqual(deployment.lines[0].labels, ["Copies to"]);
});

test("the files an Architecture Model is written in are known by name", () => {
  for (const name of ["model/a.c4", "a.likec4", "likec4.config.json", "docs/likec4.config.ts", ".likec4rc"])
    assert.ok(LIKEC4_FILE.test(name), name);
  for (const name of ["a.c4.md", "config.json", "likec4.ts"]) assert.ok(!LIKEC4_FILE.test(name), name);
});

/** A repository whose LikeC4 is a script that does what `behave` says for each command. */
function repository(t: TestContext, behave: string | null, below = ""): string {
  const dir = mkdtempSync(join(tmpdir(), "clarity-architecture-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const files: Record<string, string> = { "likec4.config.json": "{}" };
  if (behave !== null) {
    files[`${below}node_modules/likec4/package.json`] = JSON.stringify({ bin: { likec4: "bin/likec4.mjs" } });
    files[`${below}node_modules/likec4/bin/likec4.mjs`] = `
      import { writeFileSync } from "node:fs";
      const [command, ...args] = process.argv.slice(2);
      const write = (what) => writeFileSync(args[args.indexOf("-o") + 1], JSON.stringify(what));
      const say = (what) => console.log(JSON.stringify(what));
      const model = ${JSON.stringify(EXPORT)};
      if (!process.env.CI) throw new Error("It would ask the registry for news.");
      ${behave}
    `;
  }
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
  return dir;
}
const codes = (findings: { code: string }[]): string[] => findings.map((f) => f.code);

test("the LikeC4 of the repository is asked, also when it is installed one directory down", async (t) => {
  // LikeC4 gives its only named project a second time, as its default.
  const behave = `if (command === "export") write([model, model]); else say({ valid: true, errors: [] });`;
  for (const below of ["", "site/"]) {
    const { architecture, findings } = await readLikeC4(repository(t, behave, below));
    assert.equal(architecture?.elements.length, 5);
    assert.deepEqual(findings, []);
  }
});

test("a file that LikeC4 leaves out is reported at its line", async (t) => {
  const dir = repository(
    t,
    `if (command === "export") write(model);
     else { say({ valid: false, errors: [{ message: "Expecting '}'\\nbut found x", file: args.at(-1) + "/a.c4", line: 6 }] }); process.exit(1); }`,
  );
  const { architecture, findings } = await readLikeC4(dir);
  assert.ok(architecture);
  assert.equal(findings.length, 1);
  assert.equal(findings[0].severity, "error");
  assert.deepEqual([findings[0].file, findings[0].line], ["a.c4", 7]);
  assert.match(findings[0].message, /Expecting '}'$/);
});

test("what stands in the way of reading an Architecture Model is said", async (t) => {
  const none = mkdtempSync(join(tmpdir(), "clarity-architecture-"));
  t.after(() => rmSync(none, { recursive: true, force: true }));
  const [missing, uninstalled, broken, silent, several] = await Promise.all([
    readLikeC4(none),
    readLikeC4(repository(t, null)),
    readLikeC4(repository(t, `console.error("It fell over"); process.exit(1);`)),
    readLikeC4(repository(t, `if (command === "export") write(model); else process.exit(1);`)),
    readLikeC4(
      repository(
        t,
        `if (command === "export") write([{ ...model, projectId: "other", elements: { shop: model.elements.shop } }, model]);
         else say({ valid: true, errors: [] });`,
      ),
    ),
  ]);
  assert.deepEqual(codes(missing.findings), ["architecture-missing"]);
  assert.deepEqual(codes(uninstalled.findings), ["architecture-unreadable"]);
  assert.match(uninstalled.findings[0].message, /not installed/);
  assert.match(broken.findings[0].message, /It fell over/);
  assert.equal(broken.architecture, null);
  assert.deepEqual(codes(silent.findings), ["architecture-unchecked"]);
  assert.ok(silent.architecture);
  assert.deepEqual(codes(several.findings), ["several-architectures"]);
  assert.equal(several.architecture?.elements.length, 5);
});
