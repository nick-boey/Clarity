// Turn an exported example into a file a reader can open offline. Keep glossary data out of executable code.
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

const [, , directory, output, context] = process.argv;
if (!directory || !output) throw new Error("Usage: node website/scripts/standalone.mjs EXPORT OUTPUT.html [CONTEXT]");
const read = (name) => readFile(join(directory, name), "utf8");
let html = (await read("index.html")).replace('href="../../"', 'href="https://nick-boey.github.io/Clarity/"');
const data = [];
for (const name of ["model", "history", "sources", "modules", "architecture", "documents", "contents"]) {
  const json = await read(name + ".json");
  if (name === "model" && context && !JSON.parse(json).model.contexts.some((c) => c.id === context))
    throw new Error("Unknown context " + context);
  data.push(`<script type="application/json" id="snapshot-${name}">${json.replaceAll("<", "\\u003c")}</script>`);
}
if (context)
  data.push(
    `<script>if (!location.hash) location.replace("#/explore?context=${encodeURIComponent(context)}")</script>`,
  );
html = html.replace("</head>", () => data.join("\n") + "</head>");
for (const name of ["app", "example", "explore"]) {
  const css = await read(name + ".css");
  const link = `<link rel="stylesheet" href="./${name}.css" />`;
  if (!html.includes(link)) throw new Error("Missing stylesheet " + name);
  html = html.replace(link, () => `<style>${css}</style>`);
}
for (const name of ["elk", "example", "app"]) {
  const code = (await read(name + ".js")).replace(/<\/script/gi, "<\\/script");
  const tag = new RegExp(`<script [^>]*src="\\./${name}\\.js"[^>]*></script>`);
  if (!tag.test(html)) throw new Error("Missing script " + name);
  html = html.replace(tag, () => `<script${name === "elk" ? "" : ' type="module"'}>${code}</script>`);
}
await writeFile(output, html);
