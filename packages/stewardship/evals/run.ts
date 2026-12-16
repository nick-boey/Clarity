// Runs the evals of one Skill with Claude Code, each in a scratch Repository, and prints what
// came back beside what to look for. Reading the one against the other is left to a person.
//
//   node packages/stewardship/evals/run.ts <skill> --model <model> [--dir <directory>] [--only <id>]
//
// The model is always named by whoever runs the evals, so that a result says what it was run on.

import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "./setup.ts";
import type { RepositoryName } from "./setup.ts";

interface Eval {
  id: number;
  name: string;
  /** The scratch Repository the request is made in. */
  repository: RepositoryName;
  /** False to carry on in the Repository as the eval before left it. */
  fresh?: boolean;
  /** True to take the Skills out, so that the agent has the standing instructions alone. */
  without_skills?: boolean;
  /** Files to put in the Repository before the request, by path. */
  before?: Record<string, string>;
  /** The request, in a person's words. It does not name the Skill. */
  prompt: string;
  /** What the person says next, one turn at a time, in the same conversation. */
  replies?: string[];
  /** What to look for in the result. */
  expectations: string[];
}

const argv = process.argv.slice(2);
const option = (name: string): string | undefined => {
  const at = argv.indexOf(`--${name}`);
  return at >= 0 ? argv[at + 1] : undefined;
};
const [skill] = argv;
const model = option("model");
if (!skill || skill.startsWith("--") || !model) {
  process.stderr.write(
    "node packages/stewardship/evals/run.ts <skill> --model <model> [--dir <directory>] [--only <id>]\n",
  );
  process.exit(2);
}
const modelName: string = model;
const root = resolve(option("dir") ?? join(tmpdir(), "clarity-evals"));
const only = option("only");

const file = fileURLToPath(new URL(`./${skill}/evals.json`, import.meta.url));
const { evals }: { evals: Eval[] } = JSON.parse(readFileSync(file, "utf8"));

// The Skills call `clarity`. Until it can be installed, this checkout stands in for it.
const bin = join(root, "bin");
mkdirSync(bin, { recursive: true });
const cli = fileURLToPath(new URL("../../../apps/cli/bin/clarity.ts", import.meta.url));
writeFileSync(join(bin, "clarity"), `#!/bin/sh\nexec node "${cli}" "$@"\n`);
chmodSync(join(bin, "clarity"), 0o755);
const env = { ...process.env, PATH: `${bin}${delimiter}${process.env.PATH ?? ""}` };

interface Turn {
  session_id?: string;
  result?: string;
  modelUsage?: Record<string, unknown>;
}

/** One turn of a conversation with a fresh agent, or with the one a session id names. */
function say(dir: string, words: string, session?: string): Turn {
  const instructions = join(dir, "AGENTS.md");
  const run = spawnSync(
    "claude",
    [
      "-p",
      words,
      "--model",
      modelName,
      ...(session ? ["--resume", session] : []),
      // Claude Code does not read AGENTS.md by itself, so the standing instructions are handed over.
      ...(existsSync(instructions) ? ["--append-system-prompt", readFileSync(instructions, "utf8")] : []),
      "--permission-mode",
      "acceptEdits",
      "--allowedTools",
      "Bash",
      "Read",
      "Edit",
      "Write",
      "Grep",
      "Glob",
      "Skill",
      "--output-format",
      "json",
    ],
    { cwd: dir, env, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
  );
  if (run.status !== 0) throw new Error(`claude ended with ${run.status}: ${run.stderr}`);
  const turn: Turn = JSON.parse(run.stdout);
  return turn;
}

for (const e of evals) {
  if (only && String(e.id) !== only) continue;
  const dir = e.fresh === false ? join(root, e.repository) : build(root, e.repository);
  if (e.without_skills) for (const skills of [".agents", ".claude"]) rmSync(join(dir, skills), { recursive: true });

  for (const [path, text] of Object.entries(e.before ?? {})) writeFileSync(join(dir, path), text);

  const out: string[] = [`# ${skill} ${e.id}: ${e.name}`, "", `In ${dir}`, ""];
  let turn = say(dir, e.prompt);
  const ranOn = new Set(Object.keys(turn.modelUsage ?? {}));
  out.push(`> ${e.prompt}`, "", turn.result ?? "", "");
  for (const reply of e.replies ?? []) {
    turn = say(dir, reply, turn.session_id);
    for (const used of Object.keys(turn.modelUsage ?? {})) ranOn.add(used);
    out.push(`> ${reply}`, "", turn.result ?? "", "");
  }
  out.push(`Ran on: ${[...ranOn].join(", ")}`, "", "## Look for", "", ...e.expectations.map((x) => `- [ ] ${x}`), "");

  const report = join(root, `${skill}-${e.id}.md`);
  writeFileSync(report, out.join("\n"));
  process.stdout.write(`${out.join("\n")}\nWritten to ${report}\n\n`);
}
