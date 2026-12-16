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

export async function exportSite(directory, destination) {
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
  await copyFile(join(web, "app.css"), join(destination, "app.css"));
  await copyFile(elk, join(destination, "elk.js"));
  await build({
    entryPoints: [join(web, "app.ts")],
    outfile: join(destination, "app.js"),
    bundle: true,
    format: "esm",
    target: "es2022",
    minify: true,
  });
  const html = (await readFile(join(web, "index.html"), "utf8"))
    .replace("<html ", "<html data-static ")
    .replace(/<script type="importmap">[\s\S]*?<\/script>/, "")
    .replace('"/app.css"', '"./app.css"')
    .replace('"/vendor/elk.js"', '"./elk.js"')
    .replace('"/app.ts"', '"./app.js"')
    .replace(
      '<span class="reload" id="reload" aria-live="polite"></span>',
      '<a id="reload" href="../../">Clarity docs</a>',
    );
  await writeFile(join(destination, "index.html"), html);
}

if (import.meta.main) {
  const [, , model, out] = process.argv;
  if (!model || !out) throw new Error("Usage: node website/scripts/export.mjs MODEL OUTPUT");
  await exportSite(model, out);
}
