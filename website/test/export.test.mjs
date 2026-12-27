// An exported copy of the Site holds what lies beside the model, and nothing else of the repository.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { exportSite } from "../scripts/export.mjs";

const root = resolve(import.meta.dirname, "../..");

/** The cargo shipping example as a repository of its own, with `files` beside it. */
function repository(t, files = {}) {
  const dir = mkdtempSync(join(tmpdir(), "clarity-export-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  cpSync(join(root, "examples/cargo-shipping"), join(dir, "model"), { recursive: true });
  for (const [path, text] of Object.entries(files)) {
    const file = join(dir, "model", path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, text);
  }
  const git = (...args) =>
    execFileSync("git", ["-c", "user.name=Test", "-c", "user.email=test@example.invalid", ...args], {
      cwd: join(dir, "model"),
      stdio: "pipe",
    });
  git("init", "--quiet", "--initial-branch", "main");
  git("add", "--all");
  git("commit", "--quiet", "--message", "Model");
  return { model: join(dir, "model"), out: join(dir, "out"), file: join(dir, "one.html") };
}

const json = (path) => JSON.parse(readFileSync(path, "utf8"));

test("an exported copy holds the Modules and the Documents, and no code", async (t) => {
  const { model, out, file } = repository(t, {
    "MODULE-MAP.md": "- [Routing](src/routing) for **Routing**: Finds a way.\n",
    "src/routing/secret.ts": "export class Itinerary { hidden = 'NEVER-EXPORTED'; }\n",
    "routing/ARCHITECTURE.md":
      "# Why\n\n![A route](route.svg) and [more](../NOTES.md)\n\n```mermaid\nflowchart LR\n  a --> b\n```\n",
    "routing/route.svg": '<svg xmlns="http://www.w3.org/2000/svg"/>',
    "NOTES.md": "# Notes\n\nNEVER-EXPORTED\n",
  });
  await exportSite(model, out);
  const { documents, pictures } = json(join(out, "contents.json"));
  assert.ok(documents["routing/ARCHITECTURE.md"]);
  assert.match(pictures["routing/route.svg"], /^data:image\/svg\+xml;base64,/);
  assert.equal(json(join(out, "modules.json")).modules[0].terms[0].types[0].name, "Itinerary");
  assert.ok(json(join(out, "sources.json"))["MODULE-MAP.md"]);
  const html = readFileSync(join(out, "index.html"), "utf8");
  assert.match(html, /<html data-static="architecture documents" /);
  // Pele comes along, since a Document has Mermaid.
  assert.doesNotMatch(readFileSync(join(out, "app.js"), "utf8"), /import\("pele"\)/);

  execFileSync(process.execPath, [join(root, "website/scripts/standalone.mjs"), out, file]);
  const one = readFileSync(file, "utf8");
  for (const name of ["model", "modules", "architecture", "documents", "contents"])
    assert.ok(one.includes(`id="snapshot-${name}"`), name);
  assert.ok(!one.includes("NEVER-EXPORTED"));
});

test("a copy of a model with nothing beside it does not say that there is", async (t) => {
  const { model, out } = repository(t);
  rmSync(join(model, "README.md"));
  await exportSite(model, out);
  const html = readFileSync(join(out, "index.html"), "utf8");
  assert.match(html, /<html data-static="" /);
  assert.match(readFileSync(join(out, "app.js"), "utf8"), /import\("pele"\)/);
});

test("an export stops at a Module Map that cannot be read", async (t) => {
  const { model, out } = repository(t, { "MODULE-MAP.md": "- [Routing](nowhere) for **Nothing**\n" });
  await assert.rejects(exportSite(model, out), /MODULE-MAP\.md/);
});
