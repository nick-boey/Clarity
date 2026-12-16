// The commands for the Skills: list them, print one, and install them into a Repository.

import { resolve } from "node:path";
import { INSTRUCTION_FILES, SKILL_DIRECTORIES, install, skills } from "@clarity/stewardship";

/** Every value given to an option that may be written more than once. */
function values(argv: string[], name: string): string[] {
  return argv.flatMap((word, i) => (word === `--${name}` && argv[i + 1] ? [argv[i + 1]] : []));
}

/** Run `clarity skills`. `argv` is everything after the command. It gives the exit code. */
export function skillsCommand(argv: string[], print: (text?: string) => void): number {
  const [action, name] = argv.filter((word, i) => !word.startsWith("--") && !argv[i - 1]?.startsWith("--"));
  const all = skills();

  if (!action) {
    for (const skill of all) print(`${skill.name}\n  ${skill.description}\n`);
    print(`Install them with: clarity skills install`);
    return 0;
  }

  if (action === "show") {
    const skill = all.find((s) => s.name === name || s.name === `clarity-${name}`);
    if (!skill) {
      process.stderr.write(`No Skill "${name ?? ""}". Try: ${all.map((s) => s.name).join(", ")}\n`);
      return 2;
    }
    print(skill.text);
    return 0;
  }

  if (action === "install") {
    const repository = resolve(values(argv, "repository")[0] ?? ".");
    const written = install({
      repository,
      directories: values(argv, "dir"),
      instructions: values(argv, "instructions"),
      instructionsOnly: argv.includes("--instructions-only"),
      claudeMd: argv.includes("--claude-md"),
    });
    for (const { file, outcome } of written) print(`${outcome.padEnd(9)} ${file}`);
    const what = argv.includes("--instructions-only")
      ? "The standing instructions are"
      : `${all.length} Skills and the standing instructions are`;
    print(`\n${what} in ${repository}`);
    if (!written.some((w) => w.file === INSTRUCTION_FILES[1]) && !values(argv, "instructions").length)
      print(`${INSTRUCTION_FILES[1]} was left alone. Add --claude-md to put the standing instructions in it as well.`);
    return 0;
  }

  process.stderr.write(
    `Unknown: clarity skills ${action}. Try: clarity skills, clarity skills show <name>, clarity skills install\n` +
      `  install puts the Skills in ${SKILL_DIRECTORIES.join(" and ")}, and the standing instructions in ${INSTRUCTION_FILES[0]}.\n`,
  );
  return 2;
}
