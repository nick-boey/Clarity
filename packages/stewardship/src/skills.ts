// The Skills that come with Clarity, and how they are put into a Repository.
//
//   skills/<name>/SKILL.md                         one Skill, whole, as an Agent reads it
//   packages/stewardship/ground-rules.md           what every Skill shares, written once
//   packages/stewardship/standing-instructions.md  the short block an Agent puts in a Repository's
//                                                  own file of instructions when it sets Clarity up
//
// Each Skill holds the ground rules between two marks, so that it is one file with everything
// in it wherever it is copied to. `syncGroundRules` writes them there; a test fails when a
// Skill no longer has them as they are written.

import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// In the repository these files lie where they are written. In the built package the build puts
// them beside dist/clarity.js, which is where this code then runs (scripts/build.ts).
const here = (path: string): string => fileURLToPath(new URL(path, import.meta.url));
const BUILT = existsSync(here("./skills/"));
const HOME = here(BUILT ? "./skills/" : "../../../skills/");
const SHARED = here(BUILT ? "./" : "../");

/** The lines in a Skill that the ground rules are kept between. */
export const GROUND_RULES_BEGIN = "<!-- clarity:ground-rules:begin -->";
export const GROUND_RULES_END = "<!-- clarity:ground-rules:end -->";

/** The lines that the standing instructions are kept between in a Repository's own file. */
export const BLOCK_BEGIN = "<!-- clarity:begin -->";
export const BLOCK_END = "<!-- clarity:end -->";

/** Where Skills are installed when no directory is named: the shared place, and Claude Code's. */
export const SKILL_DIRECTORIES = [".agents/skills", ".claude/skills"];

export interface Skill {
  /** The name an Agent finds it by, which is also the name of its directory. */
  name: string;
  /** What the Skill does and when to reach for it. An Agent chooses a Skill by this alone. */
  description: string;
  /** The whole Skill: front matter, then the procedure with the ground rules in it. */
  text: string;
}

const read = (path: string): string => readFileSync(path, "utf8");

/** What every Skill shares. */
export function groundRules(): string {
  return read(join(SHARED, "ground-rules.md")).trim();
}

/** The standing instructions, without the lines that mark where they begin and end. */
export function standingInstructions(): string {
  return read(join(SHARED, "standing-instructions.md")).trim();
}

/** The `key: value` lines between the two `---` lines at the top of a file. */
function frontMatter(text: string, file: string): Record<string, string> {
  const match = /^---\n([\s\S]*?)\n---\n/.exec(text);
  if (!match) throw new Error(`${file} has no front matter.`);
  const values: Record<string, string> = {};
  for (const line of match[1].split("\n")) {
    const at = line.indexOf(":");
    if (at > 0) values[line.slice(0, at).trim()] = line.slice(at + 1).trim();
  }
  return values;
}

/** A Skill's text with the ground rules, as they are now written, between its two marks. */
function withGroundRules(text: string, file: string): string {
  const begin = text.indexOf(GROUND_RULES_BEGIN);
  const end = text.indexOf(GROUND_RULES_END);
  if (begin < 0 || end < begin) throw new Error(`${file} must have ${GROUND_RULES_BEGIN} and ${GROUND_RULES_END}.`);
  return `${text.slice(0, begin)}${GROUND_RULES_BEGIN}\n${groundRules()}\n${text.slice(end)}`;
}

const skillFiles = (): string[] =>
  readdirSync(HOME, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => join(HOME, entry.name, "SKILL.md"))
    .toSorted();

/** Every Skill that comes with Clarity, in the order of their names. */
export function skills(): Skill[] {
  return skillFiles().map((file) => {
    const text = read(file);
    const { name, description } = frontMatter(text, file);
    if (name !== dirname(file).split(/[\\/]/).at(-1))
      throw new Error(`${file} is named "${name}", and must be named after its directory.`);
    if (!description) throw new Error(`${file} has no description.`);
    return { name, description, text };
  });
}

/** The Skills whose ground rules are not as they are now written. */
export function staleSkills(): string[] {
  return skillFiles().filter((file) => read(file) !== withGroundRules(read(file), file));
}

/** Write the ground rules into every Skill. It gives the files it changed. */
export function syncGroundRules(): string[] {
  const stale = staleSkills();
  for (const file of stale) writeFileSync(file, withGroundRules(read(file), file));
  return stale;
}

/** The standing instructions between their two marks, as they are put into a file. */
export function standingInstructionsBlock(): string {
  return `${BLOCK_BEGIN}\n${standingInstructions()}\n${BLOCK_END}`;
}

/** One file that an installation wrote, or found already as it should be. */
export interface Installed {
  /** The file, relative to the Repository. */
  file: string;
  outcome: "added" | "updated" | "unchanged";
}

export interface InstallOptions {
  /** The Repository to install into. */
  repository: string;
  /** The directories to put the Skills in, relative to the Repository. */
  directories?: string[];
}

/**
 * Put the Skills into a Repository. Running it again brings them up to date: a Skill's file is
 * replaced whole. The standing instructions are not written here. An Agent puts them in when it
 * sets Clarity up, if the person asks for them.
 */
export function install({ repository, directories }: InstallOptions): Installed[] {
  const written: Installed[] = [];
  for (const directory of directories?.length ? directories : SKILL_DIRECTORIES) {
    for (const skill of skills()) {
      const file = join(directory, skill.name, "SKILL.md");
      const path = join(repository, file);
      const before = existsSync(path) ? read(path) : null;
      if (before !== skill.text) {
        mkdirSync(dirname(path), { recursive: true });
        writeFileSync(path, skill.text);
      }
      written.push({ file, outcome: before === null ? "added" : before === skill.text ? "unchanged" : "updated" });
    }
  }
  return written;
}
