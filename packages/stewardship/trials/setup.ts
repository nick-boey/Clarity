// Builds the scratch Repositories that the Skills are tried in. See README.md beside this file.
//
//   node packages/stewardship/trials/setup.ts <directory>
//
//   <directory>/library           a Legacy Glossary of 118 entries and no model, for Migrate
//   <directory>/shipping          the example model with code beside it, for Maintain and Review
//   <directory>/shipping-behind   the same, on a branch where the model has changed and the code
//                                 has not followed, for Synchronise
//
// Each is a Git repository with the Skills installed and one commit on `main`.

import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { install } from "../src/skills.ts";

const here = fileURLToPath(new URL("./", import.meta.url));
const example = fileURLToPath(new URL("../../../examples/cargo-shipping/", import.meta.url));

const target = process.argv[2];
if (!target) {
  process.stderr.write("Where? node packages/stewardship/trials/setup.ts <directory>\n");
  process.exit(2);
}
const root = resolve(target);

function repository(name: string, fill: (dir: string) => void): string {
  const dir = join(root, name);
  if (existsSync(dir)) rmSync(dir, { recursive: true });
  mkdirSync(dir, { recursive: true });
  fill(dir);
  install({ repository: dir });
  git(dir, "init", "--quiet", "--initial-branch", "main");
  commit(dir, "Start");
  return dir;
}

function git(dir: string, ...args: string[]): void {
  execFileSync("git", ["-c", "user.name=Trial", "-c", "user.email=trial@example.invalid", ...args], {
    cwd: dir,
    stdio: "inherit",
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

repository("library", (dir) => cpSync(join(here, "library"), dir, { recursive: true }));

function fillShipping(dir: string): void {
  cpSync(example, dir, { recursive: true });
  rmSync(join(dir, "README.md"));
  cpSync(join(here, "shipping"), dir, { recursive: true });
}

repository("shipping", fillShipping);
const shipping = repository("shipping-behind", fillShipping);

// The change of language that the Maintain trial asks for, made here by hand so that the
// Synchronise trial does not depend on it: Leg is renamed Stretch, Route Candidate is
// deprecated in favour of Itinerary, and Direct Itinerary is proposed. The branch is left
// checked out.
git(shipping, "checkout", "--quiet", "-b", "language-change");
const stretch: [RegExp, string][] = [
  [/\*\*Leg\*\*s/g, "**Stretch**es"],
  [/\bLegs\b/g, "Stretches"],
  [/\bLeg\b/g, "Stretch"],
];
edit(join(shipping, "routing/GLOSSARY.md"), [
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
edit(join(shipping, "tracking/GLOSSARY.md"), stretch);
edit(join(shipping, "GLOSSARY-MAP.md"), stretch);
commit(shipping, "Rename Leg to Stretch, deprecate Route Candidate and propose Direct Itinerary");

process.stdout.write(`The trial repositories are in ${root}\n`);
