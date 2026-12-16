// The format's own tooling: real Mermaid.
//
//   node clarity.mjs mermaid-check                  parse every ```mermaid block with Mermaid itself (Node + jsdom)
//                                                   and compare what Mermaid read with what the adapter read
//   node clarity.mjs mermaid-check --render [dir]   also render each block in headless Chromium, with Mermaid's
//                                                   default settings; with a directory, save a PNG of each
//   node clarity.mjs map-diagram [--write]          the picture of the Context Map that the lists call for
//
// The adapter never loads this file: reading the model needs no dependency. This check exists because
// the adapter reads Mermaid with a parser of its own, and a format is only "viewable on GitHub with no
// tooling" if the real thing agrees with that parser on every block.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { ARROWS, fencedBlocks, mapDiagram, mermaidBlocks, parseClassDiagram, parseMapDiagram } from "./adapter.mjs";

const require = createRequire(import.meta.url);

/** Mermaid needs a DOM even to parse (it sanitises labels with DOMPurify). jsdom is enough for that. */
async function loadMermaid() {
  const { JSDOM } = await import("jsdom");
  const dom = new JSDOM("<!doctype html><html><body></body></html>");
  globalThis.window = dom.window;
  globalThis.document = dom.window.document;
  for (const name of ["Element", "HTMLElement", "Node", "DocumentFragment", "NodeFilter", "NamedNodeMap", "HTMLTemplateElement", "DOMParser"]) {
    globalThis[name] = dom.window[name];
  }
  const mermaid = (await import("mermaid")).default;
  mermaid.initialize({ startOnLoad: false });
  const { version } = JSON.parse(readFileSync(join(fileURLToPath(new URL("./node_modules/mermaid/", import.meta.url)), "package.json"), "utf8"));
  return { mermaid, version };
}

// How Mermaid's class diagram database encodes an arrow: [type at the left end, type at the right end, line].
// Ends: 0 aggregation, 1 extension, 2 composition, 3 dependency, 4 lollipop. Line: 0 solid, 1 dotted.
const DB_ARROWS = { "none|1|0": "--|>", "2|none|0": "*--", "none|3|0": "-->", "none|1|1": "..|>", "none|3|1": "..>" };
const none = (value) => (value === "none" || value == null || value === "" ? null : String(value));
// Mermaid keeps a little HTML in labels; compare the text.
const plain = (value) => String(value ?? "").replace(/<[^>]*>/g, "").replace(/^["`]|["`]$/g, "").trim();

/** What real Mermaid read from a class diagram, in the adapter's terms. */
function readClassDb(db) {
  return {
    classes: [...db.getClasses().keys()].sort(),
    relations: db.getRelations().map((r) => ({
      source: r.id1,
      arrow: DB_ARROWS[`${r.relation.type1}|${r.relation.type2}|${r.relation.lineType}`] ?? `(${r.relation.type1}, ${r.relation.type2}, ${r.relation.lineType})`,
      target: r.id2,
      sourceCardinality: none(r.relationTitle1),
      cardinality: none(r.relationTitle2),
      label: none(r.title),
    })),
  };
}

/** Differences between Mermaid's reading and the adapter's, as sentences. */
function compareClassDiagram(block, db) {
  const mine = parseClassDiagram(block.lines);
  const theirs = readClassDb(db);
  const out = [];
  if (mine.problems.length) return out; // the adapter already rejects this block; lint says why
  const myClasses = [...new Set([...mine.classes.map((c) => c.name), ...mine.relations.flatMap((r) => [r.source, r.target])])].sort();
  if (myClasses.join("|") !== theirs.classes.join("|")) {
    out.push(`classes differ: adapter read [${myClasses.join(", ")}], Mermaid read [${theirs.classes.join(", ")}]`);
  }
  if (mine.relations.length !== theirs.relations.length) {
    out.push(`adapter read ${mine.relations.length} relations, Mermaid read ${theirs.relations.length}`);
    return out;
  }
  mine.relations.forEach((m, i) => {
    const t = theirs.relations[i];
    const a = [m.source, m.arrow, m.cardinality ?? null, m.target, m.label ?? null];
    const b = [t.source, t.arrow, t.cardinality, t.target, t.label];
    if (t.sourceCardinality || JSON.stringify(a) !== JSON.stringify(b)) {
      out.push(`line ${m.line}: adapter read ${JSON.stringify(a)}, Mermaid read ${JSON.stringify(t.sourceCardinality ? [t.sourceCardinality, ...b] : b)}`);
    }
  });
  return out;
}

function compareMapDiagram(block, db) {
  const mine = parseMapDiagram(block.lines);
  const out = [];
  if (mine.problems.length) return out;
  const vertices = db.getVertices();
  const theirNodes = [...vertices.values()].map((v) => `${v.id}=${plain(v.text ?? v.id)}`).sort();
  const declared = new Map(mine.nodes.map((n) => [n.id, n.label || n.id]));
  for (const e of mine.edges) for (const id of [e.from, e.to]) if (!declared.has(id)) declared.set(id, id);
  const myNodes = [...declared].map(([id, label]) => `${id}=${label}`).sort();
  if (myNodes.join("|") !== theirNodes.join("|")) out.push(`nodes differ: adapter read [${myNodes.join(", ")}], Mermaid read [${theirNodes.join(", ")}]`);
  const theirEdges = db.getEdges().map((e) => `${e.start} ${e.type === "double_arrow_point" ? "<-->" : "-->"} ${e.end} (${plain(e.text)})`);
  const myEdges = mine.edges.map((e) => `${e.from} ${e.symmetric ? "<-->" : "-->"} ${e.to} (${e.pattern})`);
  if (myEdges.join("|") !== theirEdges.join("|")) {
    out.push(`edges differ: adapter read ${myEdges.length}, Mermaid read ${theirEdges.length}; first difference: ${myEdges.find((e, i) => e !== theirEdges[i]) ?? "(none)"} / ${theirEdges.find((e, i) => e !== myEdges[i]) ?? "(none)"}`);
  }
  return out;
}

/** Mermaid counts lines after it has removed `%%` comment lines; map its number back to the file. */
function errorLine(block, error) {
  const n = Number(/line (\d+)/.exec(String(error.message))?.[1]);
  const kept = block.lines.filter((l) => !l.text.trim().startsWith("%%"));
  return kept[n - 1]?.line ?? block.start;
}

const median = (values) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
const ms = (value) => `${value.toFixed(value < 10 ? 1 : 0)} ms`;

/** `mermaid-check`: every block through real Mermaid. Exit 1 if any block fails or is read differently. */
export async function mermaidCheck({ modelDir, flags, args, print }) {
  const blocks = mermaidBlocks(modelDir);
  const where = (b) => `${b.file}:${b.start}`;
  let failures = 0;

  const started = performance.now();
  let loaded;
  try {
    loaded = await loadMermaid();
  } catch (error) {
    print(`Cannot load Mermaid: ${error.message}\nRun \`npm install\` in this prototype's directory.`);
    return 2;
  }
  const { mermaid, version } = loaded;
  const loadTime = performance.now() - started;

  const times = [];
  for (const block of blocks) {
    const t0 = performance.now();
    let differences = [];
    try {
      const diagram = await mermaid.mermaidAPI.getDiagramFromText(block.text);
      if (block.role === "relations") differences = compareClassDiagram(block, diagram.db);
      if (block.role === "map") differences = compareMapDiagram(block, diagram.db);
    } catch (error) {
      failures += 1;
      print(`FAIL  ${block.file}:${errorLine(block, error)}  Mermaid cannot parse this ${block.role} block: ${String(error.message).split("\n").slice(0, 4).join(" / ")}`);
      continue;
    } finally {
      times.push(performance.now() - t0);
    }
    if (differences.length) {
      failures += 1;
      for (const d of differences) print(`DIFF  ${where(block)}  ${d}`);
    }
  }
  const count = (role) => blocks.filter((b) => b.role === role).length;
  print(`Mermaid ${version} parsed ${blocks.length} blocks (${count("relations")} relation diagrams, ${count("map")} map, ${count("illustration")} illustrations): ${failures} failed or read differently.`);
  print(`  load Mermaid + jsdom ${ms(loadTime)}, parse all blocks ${ms(times.reduce((a, b) => a + b, 0))} (median ${ms(median(times))} a block)`);

  // Arrows the format never uses are still valid Mermaid; say how many relations each arrow carries.
  const used = {};
  for (const b of blocks.filter((x) => x.role === "relations")) for (const r of parseClassDiagram(b.lines).relations) used[r.arrow] = (used[r.arrow] ?? 0) + 1;
  print(`  arrows: ${Object.keys(ARROWS).map((a) => `${a} ${ARROWS[a]} ×${used[a] ?? 0}`).join(", ")}`);

  if (flags.has("--render")) failures += await render(blocks, args[0], print);
  return failures ? 1 : 0;
}

/** Render every block in headless Chromium at the width of a GitHub page, with Mermaid's defaults. */
async function render(blocks, outDir, print) {
  let chromium;
  try {
    ({ chromium } = require("playwright"));
  } catch {
    print("  --render needs Playwright with Chromium (`require('playwright')` failed); skipped.");
    return 0;
  }
  if (outDir) mkdirSync(outDir, { recursive: true });
  const t0 = performance.now();
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 960, height: 800 }, deviceScaleFactor: 2 });
  await page.setContent('<!doctype html><meta charset="utf-8"><body style="margin:24px 40px;width:880px;font-family:sans-serif"><div id="out"></div></body>');
  await page.addScriptTag({ path: fileURLToPath(new URL("./node_modules/mermaid/dist/mermaid.min.js", import.meta.url)) });
  await page.evaluate(() => window.mermaid.initialize({ startOnLoad: false }));
  const launch = performance.now() - t0;

  let failures = 0;
  const times = [];
  const rows = [];
  for (const [i, block] of blocks.entries()) {
    const t1 = performance.now();
    const result = await page.evaluate(
      async ({ text, id }) => {
        try {
          const { svg } = await window.mermaid.render(id, text);
          const out = document.getElementById("out");
          out.innerHTML = svg;
          const el = out.querySelector("svg");
          const natural = Number((el.getAttribute("viewBox") ?? "0 0 0 0").split(" ")[2]);
          const box = el.getBoundingClientRect();
          return { ok: true, natural, width: box.width, height: box.height };
        } catch (error) {
          return { ok: false, message: String(error.message) };
        }
      },
      { text: block.text, id: `diagram${i}` },
    );
    times.push(performance.now() - t1);
    if (!result.ok) {
      failures += 1;
      print(`FAIL  ${block.file}:${block.start}  Mermaid cannot render this block: ${result.message.split("\n")[0]}`);
      continue;
    }
    const scale = result.natural ? result.width / result.natural : 1;
    rows.push({ block, ...result, scale });
    if (outDir) {
      const name = `${block.file.replace(/\.md$/, "").replace(/[^A-Za-z0-9]+/g, "-")}-L${block.start}.png`;
      await (await page.$("#out svg")).screenshot({ path: join(outDir, name) });
    }
  }
  await browser.close();
  print(`  rendered ${rows.length} of ${blocks.length} blocks in Chromium at a page width of 880px: launch ${ms(launch)}, render all ${ms(times.reduce((a, b) => a + b, 0))} (median ${ms(median(times))} a block)`);
  for (const r of rows) {
    const shrunk = r.scale < 0.999 ? `, shrunk to ${Math.round(r.scale * 100)}% to fit` : "";
    print(`    ${`${r.block.file}:${r.block.start}`.padEnd(28)} ${r.block.role.padEnd(12)} ${Math.round(r.width)}×${Math.round(r.height)}px${shrunk}`);
  }
  if (outDir) print(`  PNGs written to ${outDir}`);
  return failures;
}

/** `map-diagram`: print the flowchart the lists call for; `--write` puts it into GLOSSARY-MAP.md. */
export async function mapDiagramCommand({ model, modelDir, flags, print }) {
  const diagram = mapDiagram(model);
  if (!flags.has("--write")) {
    print(diagram);
    return 0;
  }
  const path = join(modelDir, "GLOSSARY-MAP.md");
  const text = readFileSync(path, "utf8");
  const lines = text.split("\n");
  const block = mermaidBlocks(modelDir).find((b) => b.role === "map");
  if (block) {
    lines.splice(block.start, block.end - block.start - 1, ...diagram.split("\n"));
  } else {
    const { blanked } = fencedBlocks(text);
    const at = blanked.split("\n").findIndex((l) => /^##\s+Relationships\s*$/.test(l));
    const section = ["## Map", "", "```mermaid", ...diagram.split("\n"), "```", ""];
    lines.splice(at >= 0 ? at : lines.length, 0, ...section);
  }
  writeFileSync(path, lines.join("\n"));
  print(`Wrote the map diagram to ${path}`);
  return 0;
}
