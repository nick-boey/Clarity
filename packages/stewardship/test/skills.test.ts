import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import {
  BLOCK_BEGIN,
  BLOCK_END,
  GROUND_RULES_MARK,
  groundRules,
  install,
  skills,
  standingInstructions,
  withStandingInstructions,
} from "../src/skills.ts";

const scratch = (): string => mkdtempSync(join(tmpdir(), "clarity-skills-"));
const read = (...path: string[]): string => readFileSync(join(...path), "utf8");

test("Clarity comes with the four Skills", () => {
  assert.deepEqual(
    skills().map((s) => s.name),
    ["clarity-maintain", "clarity-migrate", "clarity-review", "clarity-synchronise"],
  );
});

test("every Skill is in the form an agent finds it by", () => {
  for (const skill of skills()) {
    // The front matter is read as YAML by agents, so its two values stay plain one-line text.
    const [, front] = /^---\n([\s\S]*?)\n---\n/.exec(skill.text) ?? [];
    assert.deepEqual(
      front.split("\n").map((line) => line.split(":")[0]),
      ["name", "description"],
      skill.name,
    );
    assert.match(skill.name, /^[a-z0-9]+(-[a-z0-9]+)*$/);
    assert.ok(skill.name.length <= 64);
    assert.ok(skill.description.length <= 1024, `${skill.name}: the description is too long`);
    assert.ok(!/[:#]/.test(skill.description), `${skill.name}: a colon or a hash in the description breaks YAML`);
    assert.ok(skill.text.split("\n").length < 500, `${skill.name}: too long to be read in one go`);
  }
});

test("every Skill carries the ground rules, written once", () => {
  const rules = groundRules();
  for (const heading of [
    "Read the model through the command line",
    "Take a baseline first",
    "Only a Domain Owner confirms",
    "The Admission Rule",
    "Use the model's words",
  ])
    assert.ok(rules.includes(`### ${heading}`), heading);
  for (const skill of skills()) {
    assert.equal(skill.text.split(rules).length, 2, `${skill.name} has the ground rules once`);
    assert.ok(!skill.text.includes(GROUND_RULES_MARK));
  }
});

test("the standing instructions are short, and name every Skill", () => {
  const text = standingInstructions();
  assert.ok(text.split("\n").length < 30, `${text.split("\n").length} lines`);
  for (const skill of skills()) assert.ok(text.includes(`\`${skill.name}\``), skill.name);
});

test("installing puts each Skill where agents look, and adds AGENTS.md", () => {
  const repository = scratch();
  const written = install({ repository });
  assert.ok(written.every((w) => w.outcome === "added"));
  for (const directory of [".agents/skills", ".claude/skills"])
    for (const skill of skills()) assert.equal(read(repository, directory, skill.name, "SKILL.md"), skill.text);
  assert.equal(read(repository, "AGENTS.md"), `${BLOCK_BEGIN}\n${standingInstructions()}\n${BLOCK_END}\n`);
});

test("installing leaves what a file of instructions already says as it was", () => {
  const repository = scratch();
  const before = "# Our rules\n\nUse tabs.\n";
  writeFileSync(join(repository, "CLAUDE.md"), before);
  install({ repository });
  const after = read(repository, "CLAUDE.md");
  assert.ok(after.startsWith(`${before}\n${BLOCK_BEGIN}\n`));
  assert.ok(read(repository, "AGENTS.md").startsWith(BLOCK_BEGIN));

  // What a person writes around the block afterwards is kept when the block is brought up to date.
  const edited = `${after.replace("Use tabs.", "Use spaces.").replace("## The domain model", "## An older heading")}\n## After\n`;
  writeFileSync(join(repository, "CLAUDE.md"), edited);
  const again = install({ repository });
  assert.equal(again.find((w) => w.file === "CLAUDE.md")?.outcome, "updated");
  assert.equal(read(repository, "CLAUDE.md"), `${after.replace("Use tabs.", "Use spaces.")}\n## After\n`);
});

test("a CLAUDE.md that reads AGENTS.md in is left alone", () => {
  const repository = scratch();
  writeFileSync(join(repository, "CLAUDE.md"), "@AGENTS.md\n");
  const written = install({ repository });
  assert.ok(!written.some((w) => w.file === "CLAUDE.md"));
  assert.equal(read(repository, "CLAUDE.md"), "@AGENTS.md\n");
  assert.ok(read(repository, "AGENTS.md").includes(BLOCK_BEGIN));
});

test("installing twice changes nothing, and installing after an edit puts the Skill back", () => {
  const repository = scratch();
  install({ repository });
  assert.ok(install({ repository }).every((w) => w.outcome === "unchanged"));

  const file = join(repository, ".agents/skills/clarity-review/SKILL.md");
  writeFileSync(file, "changed by hand");
  const again = install({ repository });
  assert.deepEqual(
    again.filter((w) => w.outcome !== "unchanged").map((w) => w.file),
    [join(".agents/skills", "clarity-review", "SKILL.md")],
  );
  assert.equal(read(file), skills().find((s) => s.name === "clarity-review")?.text);
});

test("installing can be pointed at other directories and another file", () => {
  const repository = scratch();
  mkdirSync(join(repository, "docs"));
  const written = install({ repository, directories: [".github/skills"], instructions: ["docs/AGENTS.md"] });
  assert.equal(written.length, skills().length + 1);
  assert.ok(read(repository, ".github/skills/clarity-migrate/SKILL.md").includes("# Migrate"));
  assert.ok(read(repository, "docs/AGENTS.md").includes(BLOCK_BEGIN));
  assert.throws(() => read(repository, ".agents/skills/clarity-migrate/SKILL.md"));
});

test("an empty file of instructions gets the block and nothing else", () => {
  assert.equal(withStandingInstructions(""), `${BLOCK_BEGIN}\n${standingInstructions()}\n${BLOCK_END}\n`);
});
