// Builds the scratch Repositories that the Skills are tried in. See README.md beside this file.
//
//   node packages/stewardship/evals/setup.ts <directory>
//
//   <directory>/library           a Legacy Glossary of 118 entries and no model, for Migrate and Set up
//   <directory>/shipping          the example model with code beside it, for Maintain and Review
//   <directory>/shipping-behind   the same, on a branch where the model has changed and the code
//                                 has not followed, for Synchronise
//   <directory>/plain             code, the Skills and nothing else, for Set up
//
// Each is a Git repository with the Skills installed and one commit on `main`. The two with a
// model have the standing instructions in AGENTS.md as well.

import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { install, standingInstructionsBlock } from "../src/skills.ts";

const fixtures = fileURLToPath(new URL("./fixtures/", import.meta.url));
const example = fileURLToPath(new URL("../../../examples/cargo-shipping/", import.meta.url));

export const REPOSITORIES = ["library", "shipping", "shipping-behind", "plain"] as const;
export type RepositoryName = (typeof REPOSITORIES)[number];

function git(dir: string, ...args: string[]): void {
  execFileSync("git", ["-c", "user.name=Trial", "-c", "user.email=trial@example.invalid", ...args], {
    cwd: dir,
    stdio: ["ignore", "ignore", "inherit"],
  });
}

function commit(dir: string, message: string): void {
  git(dir, "add", "--all");
  git(dir, "commit", "--quiet", "--message", message);
}

/** Change one file by replacing text in it. Every piece of plain text must be found. */
function edit(file: string, changes: [from: string | RegExp, to: string][]): void {
  let text = readFileSync(file, "utf8");
  for (const [from, to] of changes) {
    const next = typeof from === "string" ? text.replaceAll(from, to) : text.replace(from, to);
    if (next === text && typeof from === "string") throw new Error(`${file}: nothing to change for ${from}`);
    text = next;
  }
  writeFileSync(file, text);
}

function fillShipping(dir: string): void {
  cpSync(example, dir, { recursive: true });
  rmSync(join(dir, "README.md"));
  cpSync(join(fixtures, "shipping"), dir, { recursive: true });
}

/**
 * The change of language that the Maintain eval asks for, made here by hand so that the
 * Synchronise eval does not depend on it: Leg is renamed Stretch, Route Candidate is deprecated
 * in favour of Itinerary, and Direct Itinerary is proposed. The branch is left checked out.
 */
function changeLanguage(dir: string): void {
  git(dir, "checkout", "--quiet", "-b", "language-change");
  const stretch: [RegExp, string][] = [
    [/\*\*Leg\*\*s/g, "**Stretch**es"],
    [/\bLegs\b/g, "Stretches"],
    [/\bLeg\b/g, "Stretch"],
  ];
  edit(join(dir, "routing/GLOSSARY.md"), [
    ...stretch,
    ["- _Avoid_: Segment, Hop, Stage\n", "- _Avoid_: Segment, Hop, Stage\n- _Renamed from_: Leg\n"],
    [
      "- _Kind_: value\n- _Is a_: **Itinerary**\n",
      "- _Status_: deprecated\n- _Replaced by_: **Itinerary**\n- _Kind_: value\n- _Is a_: **Itinerary**\n\n" +
        "**Direct Itinerary**: An **Itinerary** with a single **Stretch**, and so with no **Transshipment**.\n" +
        "- _Status_: proposed\n- _Is a_: **Itinerary**\n",
    ],
    ["a **Route Candidate** with a tighter gap", "an **Itinerary** with a tighter gap"],
    ["To choose one **Route Candidate** and assign it", "To choose one **Itinerary** from those offered and assign it"],
    ["- _refers to_: exactly one **Route Candidate**", "- _refers to_: exactly one **Itinerary**"],
  ]);
  edit(join(dir, "tracking/GLOSSARY.md"), stretch);
  edit(join(dir, "GLOSSARY-MAP.md"), stretch);
  commit(dir, "Rename Leg to Stretch, deprecate Route Candidate and propose Direct Itinerary");
}

/** Build one scratch Repository afresh below a directory. It gives the Repository's path. */
export function build(root: string, name: RepositoryName): string {
  const dir = join(resolve(root), name);
  if (existsSync(dir)) rmSync(dir, { recursive: true });
  mkdirSync(dir, { recursive: true });

  if (name === "library" || name === "plain") cpSync(join(fixtures, "library"), dir, { recursive: true });
  else fillShipping(dir);
  install({ repository: dir });

  if (name === "plain") {
    // The Skills are installed and Clarity is not yet set up: no glossary of any kind.
    rmSync(join(dir, "docs"), { recursive: true });
    edit(join(dir, "README.md"), [["\nThe words we use are in [`docs/glossary.md`](docs/glossary.md).\n", ""]]);
  }
  // Where Clarity has been set up, the standing instructions are in.
  if (name === "shipping" || name === "shipping-behind")
    writeFileSync(join(dir, "AGENTS.md"), `${standingInstructionsBlock()}\n`);

  git(dir, "init", "--quiet", "--initial-branch", "main");
  commit(dir, "Start");
  if (name === "shipping-behind") changeLanguage(dir);
  return dir;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const target = process.argv[2];
  if (!target) {
    process.stderr.write("Where? node packages/stewardship/evals/setup.ts <directory>\n");
    process.exit(2);
  }
  for (const name of REPOSITORIES) build(target, name);
  process.stdout.write(`The scratch repositories are in ${resolve(target)}\n`);
}
