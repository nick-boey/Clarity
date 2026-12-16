import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { mock, test } from "node:test";
import { translator } from "@clarity/authoring";
import { runCli } from "../src/cli.ts";

const MAP = `---
glossary-format: 1
---

# Shipping

Moving cargo.

## Contexts

- [Routing](routing/GLOSSARY.md) \`routing\` (core)
`;
const glossary = (terms: string[]): string =>
  `# Routing\n\nA context.\n\n## Language\n\n### Things\n\n${terms.join("\n\n")}\n`;
const ITINERARY = "**Itinerary**: A way from one place to another.\n- _has_: one or more **Leg**";
const LEG = "**Leg**: One part of a journey.";
const VOYAGE = "**Voyage**: One sailing of a ship, on which a **Leg** is travelled.";

/** A repository with one commit, and a term added to the Working Copy since. */
function repository(): string {
  const dir = mkdtempSync(join(tmpdir(), "clarity-cli-"));
  const git = (...args: string[]): string =>
    execFileSync("git", args, {
      cwd: dir,
      encoding: "utf8",
      env: {
        ...process.env,
        GIT_CONFIG_GLOBAL: "/dev/null",
        GIT_CONFIG_NOSYSTEM: "1",
        GIT_AUTHOR_NAME: "Ada",
        GIT_AUTHOR_EMAIL: "ada@example.com",
        GIT_COMMITTER_NAME: "Ada",
        GIT_COMMITTER_EMAIL: "ada@example.com",
      },
    });
  mkdirSync(join(dir, "routing"));
  writeFileSync(join(dir, "GLOSSARY-MAP.md"), MAP);
  writeFileSync(join(dir, "routing/GLOSSARY.md"), glossary([ITINERARY, LEG]));
  git("init", "--quiet", "-b", "main");
  git("add", "-A");
  git("commit", "--quiet", "-m", "Start the model");
  writeFileSync(join(dir, "routing/GLOSSARY.md"), glossary([ITINERARY, LEG, VOYAGE]));
  return dir;
}

/** Run one command, and give its exit code with what it wrote. */
async function run(
  modelDir: string,
  ...argv: string[]
): Promise<{ code: number | undefined; out: string; err: string }> {
  const written = { out: "", err: "" };
  // The test runner reports through stdout too, in bytes. Only the text a command prints is kept.
  const report = process.stdout.write.bind(process.stdout);
  const out = mock.method(process.stdout, "write", (chunk: string | Uint8Array): boolean => {
    if (typeof chunk !== "string") return report(chunk);
    written.out += chunk;
    return true;
  });
  const err = mock.method(process.stderr, "write", (chunk: string | Uint8Array): boolean => {
    written.err += String(chunk);
    return true;
  });
  try {
    return { code: await runCli({ translator, modelDir, argv }), ...written };
  } finally {
    out.mock.restore();
    err.mock.restore();
  }
}

test("the command for a Revision Comparison is called comparison", async () => {
  const dir = repository();
  const { code, out } = await run(dir, "comparison");
  assert.equal(code, 0);
  assert.match(out, /^From [0-9a-f]{7} \(.*Start the model\)\nto {3}the working copy\n/);
  assert.match(out, /Voyage/);

  const asJson = await run(dir, "comparison", "HEAD", "--json");
  assert.equal(asJson.code, 0);
  const comparison: { to: { commit: unknown }; changes: { kind: string }[] } = JSON.parse(asJson.out);
  assert.equal(comparison.to.commit, null);
  assert.ok(comparison.changes.some((c) => c.kind === "term-added"));
});

test("compare is an Avoided Word, and is not a command", async () => {
  const { code, out, err } = await run(repository(), "compare");
  assert.equal(code, 2);
  assert.equal(out, "");
  assert.match(err, /^Unknown command "compare"\./);
  assert.match(err, /\n {2}comparison \[from\] \[to\]/);
  assert.doesNotMatch(err, /\n {2}compare /);
});
