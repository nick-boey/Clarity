// Clarity as someone else gets it: packed, installed into a directory that has never seen it, and
// run from node_modules. Node will not run TypeScript there, so this is what proves the build.

import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const NPM = process.platform === "win32" ? "npm.cmd" : "npm";
const work = mkdtempSync(join(tmpdir(), "clarity-install-"));
const repository = join(work, "corner-shop");
const bin = join(repository, "node_modules", ".bin", process.platform === "win32" ? "clarity.cmd" : "clarity");

const run = (command: string, args: string[], cwd: string): string =>
  execFileSync(command, args, { cwd, encoding: "utf8", shell: process.platform === "win32" });
const clarity = (...args: string[]): string => run(bin, args, repository);
const git = (...args: string[]): string =>
  run(
    "git",
    ["-c", "user.name=Ada", "-c", "user.email=ada@example.com", "-c", "commit.gpgsign=false", ...args],
    repository,
  );

before(() => {
  // `npm pack` builds first (the prepack script), so the tarball is what would be published.
  run(NPM, ["pack", "--silent", "--pack-destination", work], ROOT);
  const tarball = readdirSync(work).find((name) => name.endsWith(".tgz"));
  assert.ok(tarball, "npm pack made no tarball");
  mkdirSync(repository);
  writeFileSync(join(repository, "package.json"), '{ "private": true }\n');
  run(NPM, ["install", "--save-dev", "--prefer-offline", "--no-audit", "--no-fund", join(work, tarball)], repository);
});

after(() => rmSync(work, { recursive: true, force: true }));

test("the installed command starts a model and lints it", () => {
  assert.match(clarity("--version"), /^clarity \d+\.\d+\.\d+\S*\nGlossary Format 3, 2, 1\n$/);
  assert.match(clarity("init"), /^Wrote GLOSSARY-MAP\.md\nWrote GLOSSARY\.md\n/);
  assert.match(clarity("lint"), /^0 errors, 0 warnings, /m);
});

test("the installed command installs the Skills, and prints what an agent reads", () => {
  assert.match(clarity("skills", "install"), /^added {5}\.agents\/skills\/clarity-maintain\/SKILL\.md$/m);
  assert.ok(readdirSync(join(repository, ".claude", "skills")).includes("clarity-setup"));
  assert.match(clarity("skills", "instructions"), /^<!-- clarity:begin -->\n## The domain model/);
  assert.match(clarity("format"), /^# The Glossary Format/);
  // Left in place, they would be part of what the next test commits. They are not the model.
  rmSync(join(repository, ".agents"), { recursive: true });
  rmSync(join(repository, ".claude"), { recursive: true });
});

test("the installed command reads the History", () => {
  writeFileSync(join(repository, ".gitignore"), "node_modules\n");
  git("init", "--quiet", "--initial-branch=main");
  git("add", ".");
  git("commit", "--quiet", "-m", "Start the model");
  const history = clarity("history", "--changes");
  assert.match(history, /Ada {2}Start the model/);
  assert.match(history, /Example Term/);
  assert.match(history, /^1 revision on main/m);
});

test("the installed command serves the Site, with the browser's code built ahead of time", async () => {
  const server = spawn(bin, ["serve", "--port", "0"], { cwd: repository, shell: process.platform === "win32" });
  try {
    const url = await new Promise<string>((found, failed) => {
      let printed = "";
      server.stdout.on("data", (chunk: Buffer) => {
        printed += chunk.toString();
        const address = /http:\/\/\S+/.exec(printed);
        if (address) found(address[0]);
      });
      server.stderr.on("data", (chunk: Buffer) => (printed += chunk.toString()));
      server.on("exit", () => failed(new Error(`clarity serve stopped before it was listening:\n${printed}`)));
    });
    const get = async (path: string): Promise<{ type: string | null; text: string }> => {
      const response = await fetch(new URL(path, url));
      assert.equal(response.status, 200, path);
      return { type: response.headers.get("content-type"), text: await response.text() };
    };

    const page = await get("/");
    assert.match(page.text, /<script type="module" src="\/app\.js">/);
    assert.doesNotMatch(page.text, /importmap|\.ts"/);

    // One file, with the packages it uses inside it: nothing left for the browser to import.
    const script = await get("/app.js");
    assert.match(script.type ?? "", /javascript/);
    assert.doesNotMatch(script.text, /^\s*import\s/m);
    assert.doesNotMatch(script.text, /from\s+["']@clarity\//);

    assert.match((await get("/app.css")).type ?? "", /css/);
    assert.match((await get("/explore.css")).type ?? "", /css/);
    assert.match((await get("/vendor/elk.js")).text, /ELK/);
    assert.match((await get("/vendor/pele.js")).text, /export\s*\{[^}]*\bmount\b/);
    assert.match((await get("/app.js")).text, /import\(["`]\/vendor\/pele\.js["`]\)/);

    const model: unknown = JSON.parse((await get("/api/model")).text);
    assert.ok(typeof model === "object" && model !== null && "model" in model && "error" in model);
    assert.equal(model.error, null);
    assert.match(JSON.stringify(model.model), /Example Term/);

    const history: unknown = JSON.parse((await get("/api/history")).text);
    assert.ok(typeof history === "object" && history !== null && "history" in history);
    assert.match(JSON.stringify(history.history), /Start the model/);
  } finally {
    server.kill();
  }
});
