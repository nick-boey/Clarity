import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { translator } from "@clarity/authoring";
import { historyPayload } from "../src/history.ts";

const MAP = `---
glossary-format: 1
---

# Shipping

Moving cargo.

## Contexts

- [Routing](routing/GLOSSARY.md) \`routing\` (core)
`;
const glossary = (...terms: string[]): string =>
  `# Routing\n\nA context.\n\n## Language\n\n### Things\n\n${terms.join("\n\n")}\n`;
const LEG = "**Leg**: One part of a journey.";
const PORT = "**Port**: A harbour.";
const SHIP = "**Ship**: A vessel.";

/** A repository in a new directory, with what a test needs to write files and make commits in it. */
function repository() {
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
    }).trim();
  const write = (files: Record<string, string>): void => {
    for (const [path, text] of Object.entries(files)) {
      mkdirSync(dirname(join(dir, path)), { recursive: true });
      writeFileSync(join(dir, path), text);
    }
  };
  const commit = (subject: string, files: Record<string, string>): void => {
    write(files);
    git("add", "-A");
    git("commit", "--quiet", "-m", subject);
  };
  git("init", "--quiet", "-b", "main");
  return { dir, git, write, commit };
}

test("what is not yet committed is told against the commit checked out, and left out for another branch", async () => {
  const repo = repository();
  repo.commit("Start the model", { "GLOSSARY-MAP.md": MAP, "routing/GLOSSARY.md": glossary(LEG) });
  repo.git("branch", "same");
  repo.git("checkout", "--quiet", "-b", "ports");
  repo.commit("Add a port", { "routing/GLOSSARY.md": glossary(LEG, PORT) });
  repo.git("checkout", "--quiet", "main");
  repo.write({ "routing/GLOSSARY.md": glossary(LEG, SHIP) });
  const of = (branch?: string) => historyPayload({ translator, modelDir: repo.dir, branch });
  const added = (payload: Awaited<ReturnType<typeof of>>): string[] =>
    (payload.uncommitted ?? []).map((c) => (c.kind === "term-added" ? c.name : c.kind));

  // The branch checked out, named or not, and another branch that ends at the same commit.
  for (const branch of [undefined, "main", "same"]) {
    const payload = await of(branch);
    assert.deepEqual(added(payload), ["Ship"], `on ${branch}`);
    assert.equal(payload.uncommittedError, undefined);
  }

  // A branch that ends elsewhere: its History is shown, and the Working Copy is not compared with it.
  const other = await of("ports");
  assert.equal(other.history?.branch, "ports");
  assert.equal(other.history?.revisions.length, 2);
  assert.equal(other.uncommitted, null);
  assert.match(other.uncommittedError ?? "", /not shown: .* commit checked out, [0-9a-f]{7}, .* follows ports/);
});
