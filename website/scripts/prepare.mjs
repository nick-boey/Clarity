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
  "architecture-format": "Architecture format",
};
const target = resolve(root, "website/src/content/docs/spec");
await mkdir(target, { recursive: true });
for (const [spec, title] of Object.entries(specs)) {
  const original = await readFile(resolve(root, `docs/${spec}.md`), "utf8");
  const body = original
    .replace(/^# .+\n/, "")
    .replaceAll("](../", `](${repo}/`)
    .replace(
      /\]\((history|model|glossary-format|architecture-format|checks)\.md(#[\w-]+)?\)/g,
      (_, name, at = "") => `](/Clarity/spec/${name}/${at})`,
    )
    .replaceAll("](screenshots/", "](../../../../../docs/screenshots/");
  await writeFile(resolve(target, spec + ".md"), `---\ntitle: ${title}\n---\n${body}`);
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
