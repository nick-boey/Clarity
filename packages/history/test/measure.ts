// Measures a Rebuild: generates a repository with a long history of a model of some size, then
// reads all of it several times and prints the median.
//
//   node packages/history/test/measure.ts [commits] [runs]
//
// The repository is made by `git fast-import`, in a temporary directory that is removed afterwards.

import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { translator } from "@clarity/authoring";
import { memoryStore, openHistory } from "../src/history.ts";

const CONTEXTS = 8;
const TERMS = 40;

/** A stream for `git fast-import`: one commit to start a model, then one for each change to a glossary or two. */
export function generated(commits: number): string {
  const ids = Array.from({ length: CONTEXTS }, (_, i) => `context-${i + 1}`);
  const terms = ids.map((_id, c) =>
    Array.from({ length: TERMS }, (_, t) => ({ name: `Term ${c + 1} ${t + 1}`, definition: "A thing.", extra: "" })),
  );
  const glossary = (c: number): string =>
    `# Context ${c + 1}\n\nWhat context ${c + 1} holds.\n\n## Language\n\n### Things\n\n` +
    terms[c]
      .map(
        (t, i) =>
          `**${t.name}**: ${t.definition}\n- _Avoid_: Word ${i}\n` +
          (i ? `- _has_: any number of **${terms[c][i - 1].name}**\n` : "") +
          t.extra,
      )
      .join("\n");
  const map =
    `---\nglossary-format: 1\n---\n\n# Generated\n\nA model made to be measured.\n\n## Contexts\n\n` +
    ids.map((id, c) => `- [Context ${c + 1}](${id}/GLOSSARY.md) \`${id}\`\n`).join("") +
    `\n## Relationships\n\n` +
    ids
      .slice(1)
      .map((_, c) => `- **Context ${c + 1} → Context ${c + 2}** (customer-supplier): Things.\n`)
      .join("");

  let stream = "";
  const commit = (n: number, files: Record<string, string>): void => {
    const message = `Change ${n}`;
    stream += `commit refs/heads/main\ncommitter Ada <ada@example.com> ${1700000000 + n * 3600} +0000\n`;
    stream += `data ${Buffer.byteLength(message)}\n${message}\n`;
    for (const [path, text] of Object.entries(files))
      stream += `M 100644 inline ${path}\ndata ${Buffer.byteLength(text)}\n${text}\n`;
  };
  commit(0, {
    "GLOSSARY-MAP.md": map,
    "README.md": "# Generated\n",
    ...Object.fromEntries(ids.map((id, c) => [`${id}/GLOSSARY.md`, glossary(c)])),
  });
  for (let n = 1; n < commits; n++) {
    const files: Record<string, string> = {};
    // Every tenth commit changes two glossaries; every seventh adds a term; the rest redefine one.
    for (const c of n % 10 === 0 ? [n % CONTEXTS, (n + 3) % CONTEXTS] : [n % CONTEXTS]) {
      if (n % 7 === 0)
        terms[c].push({ name: `Term ${c + 1} ${terms[c].length + 1}`, definition: "A thing.", extra: "" });
      else {
        const term = terms[c][n % terms[c].length];
        term.definition = `A thing, as it was understood at change ${n}.`;
        if (n % 5 === 0) term.extra = "- _Kind_: entity\n";
      }
      files[`${ids[c]}/GLOSSARY.md`] = glossary(c);
    }
    commit(n, files);
  }
  return stream;
}

/** A repository in a new directory holding the generated history. */
export function generatedRepository(commits: number): string {
  const root = mkdtempSync(join(tmpdir(), "clarity-measure-"));
  const git = (args: string[], input?: string): void => {
    execFileSync("git", args, { cwd: root, input, stdio: ["pipe", "ignore", "ignore"] });
  };
  git(["init", "--quiet", "-b", "main"]);
  git(["fast-import", "--quiet"], generated(commits));
  git(["reset", "--quiet", "--hard", "main"]);
  return root;
}

if (import.meta.main) {
  const commits = Number(process.argv[2] ?? 400);
  const runs = Number(process.argv[3] ?? 7);
  const root = generatedRepository(commits);
  try {
    const times: number[] = [];
    let revisions = 0;
    for (let run = 0; run < runs; run++) {
      const started = performance.now();
      const history = await openHistory({ dir: root, translator, store: memoryStore(), rebuild: true });
      times.push(performance.now() - started);
      revisions = history.revisions.length;
    }
    const median = times.toSorted((a, b) => a - b)[Math.floor(times.length / 2)];
    process.stdout.write(
      `${revisions} revisions of ${CONTEXTS} glossaries, ${runs} runs: median ${median.toFixed(0)} ms, ` +
        `${(median / revisions).toFixed(1)} ms a commit (first run ${times[0].toFixed(0)} ms)\n`,
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}
