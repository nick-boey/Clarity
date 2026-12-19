import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import type { Finding } from "@clarity/model";
import { githubAnnotations } from "../src/github.ts";

const root = fileURLToPath(new URL("../../../", import.meta.url));
const bin = join(root, "apps/cli/bin/clarity.ts");
const example = join(root, "examples/cargo-shipping");

/** Run the clarity command as a workflow on GitHub would, from `cwd`. */
function clarity(args: string[], cwd: string, workspace?: string) {
  const env: NodeJS.ProcessEnv = { ...process.env };
  delete env.GITHUB_WORKSPACE;
  if (workspace) env.GITHUB_WORKSPACE = workspace;
  const { status, stdout, stderr } = spawnSync(process.execPath, [bin, ...args], { cwd, env, encoding: "utf8" });
  return { status, stdout, stderr };
}

test("each severity is the annotation GitHub has for it, with the rule as its title", () => {
  const findings: Finding[] = [
    { severity: "error", code: "unresolved-relation", message: "No such term.", file: "a/GLOSSARY.md", line: 12 },
    { severity: "warning", code: "orphan-term", message: "Nothing mentions it.", file: "a/GLOSSARY.md", line: 3 },
    { severity: "info", code: "shared-name", message: "Defined twice.", file: "GLOSSARY-MAP.md" },
    { severity: "error", code: "syntax", message: "No map." },
  ];
  assert.deepEqual(githubAnnotations(findings, { modelDir: "/repo", workspace: "/repo" }), [
    "::error file=a/GLOSSARY.md,line=12,title=unresolved-relation::No such term.",
    "::warning file=a/GLOSSARY.md,line=3,title=orphan-term::Nothing mentions it.",
    "::notice file=GLOSSARY-MAP.md,title=shared-name::Defined twice.",
    "::error title=syntax::No map.",
  ]);
});

test("a file is named from the top of the repository, wherever in it the model is", () => {
  const [line] = githubAnnotations(
    [{ severity: "error", code: "x", message: "m", file: "billing/GLOSSARY.md", line: 1 }],
    {
      modelDir: "/repo/docs/model",
      workspace: "/repo",
    },
  );
  assert.equal(line, "::error file=docs/model/billing/GLOSSARY.md,line=1,title=x::m");
});

test("what would end a command early is written as GitHub asks", () => {
  const [line] = githubAnnotations(
    [{ severity: "warning", code: "a:b,c", message: "100% of it,\nover two lines: yes", file: "a,b/G:M.md", line: 2 }],
    { modelDir: "/repo", workspace: "/repo" },
  );
  assert.equal(line, "::warning file=a%2Cb/G%3AM.md,line=2,title=a%3Ab%2Cc::100%25 of it,%0Aover two lines: yes");
});

test("clarity lint --github annotates the example model and still exits 0 without Errors", () => {
  const { status, stdout } = clarity(["lint", "--github", "--model", "examples/cargo-shipping"], root);
  assert.equal(status, 0);
  const lines = stdout.trim().split("\n");
  assert.ok(
    lines.includes(
      '::warning file=examples/cargo-shipping/tracking/GLOSSARY.md,line=29,title=orphan-term::"Dwell Time" (Tracking) takes part in no term relationship and no definition mentions it.',
    ),
    stdout,
  );
  assert.ok(lines.some((line) => line.startsWith("::notice file=examples/cargo-shipping/billing/GLOSSARY.md,line=")));
  assert.equal(
    lines.filter((line) => line.startsWith("::error")).length,
    0,
    "the example model has Warnings and Notes and no Errors",
  );
  assert.match(lines.at(-1) ?? "", /^0 errors, \d+ warnings, \d+ notes/);
});

test("clarity lint --github exits 1 on an Error, annotated at its line from the top of the repository", () => {
  const workspace = mkdtempSync(join(tmpdir(), "clarity-github-"));
  const dir = join(workspace, "model");
  cpSync(example, dir, { recursive: true });
  const file = join(dir, "tracking/GLOSSARY.md");
  const text = readFileSync(file, "utf8");
  const at = text.split("\n").findIndex((line) => line.startsWith("**Dwell Time**")) + 1;
  assert.ok(at > 0);
  // A relation to a term that does not exist is an Error.
  writeFileSync(file, text.replace(/^(\*\*Dwell Time\*\*.*)$/m, "$1\n- _has_: one or more **No Such Term**"));

  // Run from inside the model, as a step with a working directory would.
  const { status, stdout } = clarity(["lint", "--github"], dir, workspace);
  assert.equal(status, 1, stdout);
  const errors = stdout.split("\n").filter((line) => line.startsWith("::error"));
  assert.equal(errors.length, 1, stdout);
  assert.match(errors[0], new RegExp(`^::error file=model/tracking/GLOSSARY\\.md,line=${at + 1},title=[a-z-]+::`));
  assert.match(errors[0], /No Such Term/);
  // The plain form reports the same Error.
  assert.equal(clarity(["lint"], dir).status, 1);
});
