import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import {
  BLOCK_BEGIN,
  BLOCK_END,
  GROUND_RULES_BEGIN,
  GROUND_RULES_END,
  groundRules,
  install,
  skills,
  staleSkills,
  standingInstructions,
  withStandingInstructions,
} from "../src/skills.ts";

const scratch = (): string => mkdtempSync(join(tmpdir(), "clarity-skills-"));
const read = (...path: string[]): string => readFileSync(join(...path), "utf8");

test("Clarity comes with the four Skills, and one that sets it up", () => {
  assert.deepEqual(
    skills().map((s) => s.name),
    ["clarity-maintain", "clarity-migrate", "clarity-review", "clarity-setup", "clarity-synchronise"],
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

test("every Skill carries the ground rules as they are written", () => {
  const rules = groundRules();
  for (const heading of [
    "Read the model through the command line",
    "Take a baseline first",
    "The Confirmation Rule",
    "The Admission Rule",
    "Use the model's words",
  ])
    assert.ok(rules.includes(`### ${heading}`), heading);
  // A Skill is a whole file wherever it is copied to, so the rules are in it and not beside it.
  assert.deepEqual(staleSkills(), [], "run: npm run skills:sync");
  for (const skill of skills())
    assert.ok(skill.text.includes(`${GROUND_RULES_BEGIN}\n${rules}\n${GROUND_RULES_END}`), skill.name);
});

interface Evals {
  skill_name: string;
  evals: { id: number; repository: string; prompt: string; expectations: string[] }[];
}

test("every Skill has evals of its own", () => {
  for (const skill of skills()) {
    const file = new URL(`../evals/${skill.name}/evals.json`, import.meta.url);
    const { skill_name: name, evals }: Evals = JSON.parse(readFileSync(file, "utf8"));
    assert.equal(name, skill.name);
    assert.ok(evals.length > 0, skill.name);
    assert.deepEqual(
      evals.map((e) => e.id),
      evals.map((_, i) => i + 1),
    );
    for (const e of evals) {
      assert.ok(
        e.prompt.length > 20 && !e.prompt.includes(skill.name),
        `${skill.name} ${e.id}: the request must not name the Skill`,
      );
      assert.ok(["library", "shipping", "shipping-behind", "plain"].includes(e.repository), e.repository);
      assert.ok(e.expectations.length >= 3, `${skill.name} ${e.id}`);
    }
  }
});

test("the standing instructions are short, and name every Skill an agent may reach for", () => {
  const text = standingInstructions();
  assert.ok(text.split("\n").length < 30, `${text.split("\n").length} lines`);
  // All but the one that sets Clarity up: once the instructions are there, that is done.
  for (const skill of skills())
    if (skill.name !== "clarity-setup") assert.ok(text.includes(`\`${skill.name}\``), skill.name);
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
  writeFileSync(join(repository, "AGENTS.md"), before);
  install({ repository });
  const after = read(repository, "AGENTS.md");
  assert.ok(after.startsWith(`${before}\n${BLOCK_BEGIN}\n`));

  // What a person writes around the block afterwards is kept when the block is brought up to date.
  const edited = `${after.replace("Use tabs.", "Use spaces.").replace("## The domain model", "## An older heading")}\n## After\n`;
  writeFileSync(join(repository, "AGENTS.md"), edited);
  const again = install({ repository });
  assert.equal(again.find((w) => w.file === "AGENTS.md")?.outcome, "updated");
  assert.equal(read(repository, "AGENTS.md"), `${after.replace("Use tabs.", "Use spaces.")}\n## After\n`);
});

test("CLAUDE.md is written to only when asked for", () => {
  const repository = scratch();
  writeFileSync(join(repository, "CLAUDE.md"), "# Rules\n");
  assert.ok(!install({ repository }).some((w) => w.file === "CLAUDE.md"));
  assert.equal(read(repository, "CLAUDE.md"), "# Rules\n");

  assert.equal(install({ repository, claudeMd: true }).find((w) => w.file === "CLAUDE.md")?.outcome, "updated");
  assert.ok(read(repository, "CLAUDE.md").startsWith(`# Rules\n\n${BLOCK_BEGIN}\n`));

  // Asked for where there is none, it is made.
  const empty = scratch();
  assert.equal(install({ repository: empty, claudeMd: true }).find((w) => w.file === "CLAUDE.md")?.outcome, "added");
});

test("a CLAUDE.md that reads AGENTS.md in is left alone", () => {
  const repository = scratch();
  writeFileSync(join(repository, "CLAUDE.md"), "@AGENTS.md\n");
  const written = install({ repository, claudeMd: true });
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
  assert.deepEqual(
    install({ repository: scratch(), instructionsOnly: true }).map((w) => w.file),
    ["AGENTS.md"],
  );
  assert.ok(read(repository, ".github/skills/clarity-migrate/SKILL.md").includes("# Migrate"));
  assert.ok(read(repository, "docs/AGENTS.md").includes(BLOCK_BEGIN));
  assert.throws(() => read(repository, ".agents/skills/clarity-migrate/SKILL.md"));
});

test("an empty file of instructions gets the block and nothing else", () => {
  assert.equal(withStandingInstructions(""), `${BLOCK_BEGIN}\n${standingInstructions()}\n${BLOCK_END}\n`);
});
