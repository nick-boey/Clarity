// The commands for the Skills: list them, print one, install them into a Repository, and print
// the standing instructions for an Agent to put in.

import { resolve } from "node:path";
import { SKILL_DIRECTORIES, install, skills, standingInstructionsBlock } from "@clarity/stewardship";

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

  if (action === "instructions") {
    print(standingInstructionsBlock());
    return 0;
  }

  if (action === "install") {
    const repository = resolve(values(argv, "repository")[0] ?? ".");
    const written = install({ repository, directories: values(argv, "dir") });
    for (const { file, outcome } of written) print(`${outcome.padEnd(9)} ${file}`);
    print(`\n${all.length} Skills are in ${repository}`);
    print(`Next, ask your agent to set Clarity up. It follows the clarity-setup Skill.`);
    return 0;
  }

  process.stderr.write(
    `Unknown: clarity skills ${action}. Try: clarity skills, clarity skills show <name>, clarity skills install, clarity skills instructions\n` +
      `  install puts the Skills in ${SKILL_DIRECTORIES.join(" and ")}.\n`,
  );
  return 2;
}
