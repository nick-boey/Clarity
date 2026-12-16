// The Skills that come with Clarity, and how they are put into a Repository.
//
//   skills/<name>/SKILL.md                         one Skill, whole, as an Agent reads it
//   packages/stewardship/ground-rules.md           what every Skill shares, written once
//   packages/stewardship/standing-instructions.md  the short block for a Repository's AGENTS.md
//
// Each Skill holds the ground rules between two marks, so that it is one file with everything
// in it wherever it is copied to. `syncGroundRules` writes them there; a test fails when a
// Skill no longer has them as they are written.

import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HOME = fileURLToPath(new URL("../../../skills/", import.meta.url));
const SHARED = fileURLToPath(new URL("../", import.meta.url));

/** The lines in a Skill that the ground rules are kept between. */
export const GROUND_RULES_BEGIN = "<!-- clarity:ground-rules:begin -->";
export const GROUND_RULES_END = "<!-- clarity:ground-rules:end -->";

/** The lines that the standing instructions are kept between in a Repository's own file. */
export const BLOCK_BEGIN = "<!-- clarity:begin -->";
export const BLOCK_END = "<!-- clarity:end -->";

/** Where Skills are installed when no directory is named: the shared place, and Claude Code's. */
export const SKILL_DIRECTORIES = [".agents/skills", ".claude/skills"];

/** The files an Agent reads at the start of every session: the shared one first, then Claude Code's. */
export const INSTRUCTION_FILES = ["AGENTS.md", "CLAUDE.md"];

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

/** The standing instructions put into a file's text, with everything else in it left as it was. */
export function withStandingInstructions(text: string): string {
  const block = `${BLOCK_BEGIN}\n${standingInstructions()}\n${BLOCK_END}`;
  const begin = text.indexOf(BLOCK_BEGIN);
  const end = text.indexOf(BLOCK_END);
  if (begin >= 0 && end > begin) return text.slice(0, begin) + block + text.slice(end + BLOCK_END.length);
  if (!text.trim()) return `${block}\n`;
  return `${text.replace(/\n*$/, "\n\n")}${block}\n`;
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
  /** The files to put the standing instructions in, relative to the Repository. */
  instructions?: string[];
  /** Leave the Skills alone and write only the standing instructions. */
  instructionsOnly?: boolean;
  /** Put the standing instructions in CLAUDE.md as well, making it if it is not there. */
  claudeMd?: boolean;
}

/**
 * Put the Skills and the standing instructions into a Repository. Running it again brings them
 * up to date. A Skill's file is replaced whole; in a file of standing instructions only the
 * lines between the two marks are.
 */
export function install({
  repository,
  directories,
  instructions,
  instructionsOnly,
  claudeMd,
}: InstallOptions): Installed[] {
  const written: Installed[] = [];
  const write = (file: string, text: (before: string) => string): void => {
    const path = join(repository, file);
    const before = existsSync(path) ? read(path) : null;
    const after = text(before ?? "");
    if (before !== after) {
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, after);
    }
    written.push({ file, outcome: before === null ? "added" : before === after ? "unchanged" : "updated" });
  };

  for (const directory of instructionsOnly ? [] : directories?.length ? directories : SKILL_DIRECTORIES) {
    for (const skill of skills()) write(join(directory, skill.name, "SKILL.md"), () => skill.text);
  }

  // AGENTS.md always. CLAUDE.md only when asked for, and not when it reads AGENTS.md in and so
  // has the block already.
  const [shared, claude] = INSTRUCTION_FILES;
  const readsShared = (file: string): boolean =>
    existsSync(join(repository, file)) && new RegExp(`^@${shared}\\s*$`, "m").test(read(join(repository, file)));
  const usual = claudeMd && !readsShared(claude) ? [shared, claude] : [shared];
  for (const file of instructions?.length ? instructions : usual) write(file, withStandingInstructions);

  return written;
}
