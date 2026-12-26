// Publish the same browser app that 'clarity serve' runs, with one set of files per model.
import { copyFile, mkdir, readFile, realpath, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join, resolve, sep } from "node:path";
import { build } from "esbuild";
import { translator } from "@clarity/authoring";
import { check } from "@clarity/checking";
import { historyPayload } from "../../apps/cli/src/history.ts";

const web = resolve(import.meta.dirname, "../../apps/site/web");
const elk = createRequire(join(web, "app.ts")).resolve("elkjs/lib/elk.bundled.js");

export async function exportSite(directory, destination, start = "") {
  const modelDir = await realpath(directory);
  const read = await translator.load(modelDir);
  const { model, diagnostics } = check(read);
  if (diagnostics.some((finding) => finding.severity === "error")) throw new Error(JSON.stringify(diagnostics));
  const history = await historyPayload({ translator, modelDir });
  if (!history.history) throw new Error(history.error);

  // Only include files the Translator read, never the rest of the repository.
  const sources = new Map();
  for (const file of read.files) {
    const path = await realpath(resolve(modelDir, file));
    if (!path.startsWith(modelDir + sep)) throw new Error(`Source outside the model: ${file}`);
    sources.set(file, (await readFile(path, "utf8")).replace(/\r?\n$/, "").split(/\r?\n/));
  }
  const write = (name, value) => writeFile(join(destination, name), JSON.stringify(value));
  await mkdir(destination, { recursive: true });
  await write("model.json", {
    format: translator.format,
    modelDir: ".",
    version: 1,
    loadedAt: null,
    loadMs: null,
    model,
    diagnostics,
    error: null,
  });
  await write("history.json", history);
  await write("sources.json", Object.fromEntries(sources));
  for (const css of ["app.css", "explore.css"]) await copyFile(join(web, css), join(destination, css));
  await copyFile(elk, join(destination, "elk.js"));
  await build({
    entryPoints: [
      join(web, "app.ts"),
      resolve(import.meta.dirname, "../src/example.ts"),
      resolve(import.meta.dirname, "../src/styles/example.css"),
    ],
    outdir: destination,
    entryNames: "[name]",
    bundle: true,
    // An exported Site has no Documents, so it never fetches what draws the Mermaid in them.
    external: ["pele"],
    format: "esm",
    target: "es2022",
    minify: true,
  });
  const html = (await readFile(join(web, "index.html"), "utf8"))
    .replace("<html ", "<html data-static ")
    .replace("<head>", () =>
      start
        ? `<head><script>if (!location.hash) location.replace(${JSON.stringify(start).replaceAll("<", "\\u003c")})</script>`
        : "<head>",
    )
    .replace(/<script type="importmap">[\s\S]*?<\/script>/, "")
    // Apply the docs preference before the first paint, even if the example bundle is slow.
    .replace(
      "<title>",
      `<script>
      try {
        const theme = localStorage.getItem("starlight-theme");
        if (theme === "dark" || theme === "light") document.documentElement.dataset.theme = theme;
      } catch {}
    </script><title>`,
    )
    .replace(
      '"/app.css" />',
      '"./app.css" /><link rel="stylesheet" href="./example.css" /><script type="module" src="./example.js"></script>',
    )
    .replace('"/explore.css"', '"./explore.css"')
    .replace('"/vendor/elk.js"', '"./elk.js"')
    .replace('"/app.ts"', '"./app.js"')
    .replace(
      '<span class="reload" id="reload" aria-live="polite"></span>',
      `<div class="example-controls"><select id="example-theme" aria-label="Colour scheme" autocomplete="off">
        <option value="dark">Dark</option>
        <option value="light">Light</option>
        <option value="" selected>Auto</option>
      </select>
      <a id="reload" href="../../">Docs</a></div>`,
    );
  await writeFile(join(destination, "index.html"), html);
}

if (import.meta.main) {
  const [, , model, out] = process.argv;
  if (!model || !out) throw new Error("Usage: node website/scripts/export.mjs MODEL OUTPUT");
  await exportSite(model, out);
}
