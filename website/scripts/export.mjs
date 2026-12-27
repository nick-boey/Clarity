// Publish the same browser app that 'clarity serve' runs, with one set of files per model.
import { copyFile, mkdir, readFile, realpath, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { extname, join, resolve, sep } from "node:path";
import { build } from "esbuild";
import { translator } from "@clarity/authoring";
import { MODULE_MAP_FILE } from "@clarity/architecture/module-map";
import { readDocument, surveyDocuments } from "@clarity/architecture/documents";
import { check, MODULE_MAP, surveyArchitecture, surveyModules } from "@clarity/checking";
import { historyPayload } from "../../apps/cli/src/history.ts";

const web = resolve(import.meta.dirname, "../../apps/site/web");
const elk = createRequire(join(web, "app.ts")).resolve("elkjs/lib/elk.bundled.js");

const PICTURES = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
};

/** Every file that a Document shows as a picture. */
function picturesIn(part, found = new Set()) {
  if (part?.type === "image" && part.from.file) found.add(part.from.file);
  if (part && typeof part === "object") for (const inner of Object.values(part)) picturesIn(inner, found);
  return found;
}

/** The Modules, the Architecture Model and the Documents, and which of them there are any of. */
async function besideTheModel(model, read, dir) {
  const leftOut = read.leftOut ?? [];
  const input = {
    model,
    dir,
    scopes: read.scopes ?? [],
    leftOut,
    options: read.checks?.find((c) => c.check === MODULE_MAP)?.options ?? {},
  };
  const modules = surveyModules(input);
  const architecture = await surveyArchitecture(input);
  const survey = surveyDocuments(input);
  // A repository need have neither a Module Map nor an Architecture Model. One that cannot be read is another matter.
  const wrong = [...modules.findings, ...architecture.findings, ...survey.findings].filter(
    (f) => f.severity === "error" && !["architecture-missing", "module-map-missing"].includes(f.code),
  );
  if (wrong.length) throw new Error(JSON.stringify(wrong));

  const documents = {};
  for (const { path } of [...survey.documents, ...survey.decisions]) {
    const content = readDocument(dir, path, leftOut);
    if (content) documents[path] = content;
  }
  const pictures = {};
  for (const file of picturesIn(documents)) {
    const type = PICTURES[extname(file).toLowerCase()];
    const path = type && (await realpath(resolve(dir, file)).catch(() => null));
    if (path?.startsWith(dir + sep))
      pictures[file] = `data:${type};base64,${(await readFile(path)).toString("base64")}`;
  }
  return {
    payloads: { modules, architecture, documents: survey, contents: { documents, pictures } },
    holds: [
      modules.modules?.length || architecture.architecture ? "architecture" : null,
      Object.keys(documents).length ? "documents" : null,
    ].filter(Boolean),
  };
}

export async function exportSite(directory, destination, start = "") {
  const modelDir = await realpath(directory);
  const read = await translator.load(modelDir);
  const { model, diagnostics } = check(read);
  if (diagnostics.some((finding) => finding.severity === "error")) throw new Error(JSON.stringify(diagnostics));
  const history = await historyPayload({ translator, modelDir });
  if (!history.history) throw new Error(history.error);

  const { payloads, holds } = await besideTheModel(model, read, modelDir);

  // Only the files the Translator read, the Module Map and the Documents, never the rest of the repository.
  const sources = new Map();
  const beside = [...Object.keys(payloads.contents.documents), ...(payloads.modules.modules ? [MODULE_MAP_FILE] : [])];
  for (const file of new Set([...read.files, ...beside])) {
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
  for (const [name, payload] of Object.entries(payloads)) await write(`${name}.json`, payload);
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
    // What draws Mermaid is large, so it comes along only where a Document has some.
    external: /"language":"mermaid"/i.test(JSON.stringify(payloads.contents)) ? [] : ["pele"],
    format: "esm",
    target: "es2022",
    minify: true,
  });
  const html = (await readFile(join(web, "index.html"), "utf8"))
    .replace("<html ", `<html data-static="${holds.join(" ")}" `)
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
