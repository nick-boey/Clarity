import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { exportSite } from "./export.mjs";

const root = resolve(import.meta.dirname, "../..");
const repo = "https://github.com/nick-boey/Clarity/blob/main";
const specs = {
  "glossary-format": "Glossary specification",
  model: "Domain model",
  history: "History internals",
  checks: "Checks",
};
const target = resolve(root, "website/src/content/docs/spec");
await mkdir(target, { recursive: true });
for (const [name, title] of Object.entries(specs)) {
  const original = await readFile(resolve(root, `docs/${name}.md`), "utf8");
  const body = original
    .replace(/^# .+\n/, "")
    .replaceAll("](../", `](${repo}/`)
    .replace(/\]\((history|model|glossary-format|checks)\.md\)/g, "](/Clarity/spec/$1/)")
    .replaceAll("](screenshots/", "](../../../../../docs/screenshots/");
  await writeFile(resolve(target, name + ".md"), `---\ntitle: ${title}\n---\n${body}`);
}
for (const [name, dir, start] of [
  ["clarity", "."],
  [
    "cargo",
    "examples/cargo-shipping",
    "#/explore?term=tracking/misdirection-alert&nav=terms&why=Distinguish+the+customer+notification+from+the+state+that+triggers+it.",
  ],
]) {
  await exportSite(resolve(root, dir), resolve(root, "website/public/examples", name), start);
}
