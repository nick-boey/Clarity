import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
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
  standingInstructionsBlock,
} from "../src/skills.ts";

const scratch = (): string => mkdtempSync(join(tmpdir(), "clarity-skills-"));
const read = (...path: string[]): string => readFileSync(join(...path), "utf8");

test("Clarity comes with a Skill for each job on the model and the architecture beside it, and one that sets it up", () => {
  assert.deepEqual(
    skills().map((s) => s.name),
    [
      "clarity-draw",
      "clarity-maintain",
      "clarity-migrate",
      "clarity-modularise",
      "clarity-review",
      "clarity-setup",
      "clarity-synchronise",
    ],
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

test("Clarity's own repository has the Skills installed as they are now written", () => {
  // Clarity's agents follow the same Skills as anyone else's, so its own copies are kept current.
  const root = new URL("../../../", import.meta.url);
  for (const directory of [".agents/skills", ".claude/skills"])
    for (const skill of skills())
      assert.equal(
        readFileSync(new URL(`${directory}/${skill.name}/SKILL.md`, root), "utf8"),
        skill.text,
        `${directory}/${skill.name} is out of date. Run: npm run clarity -- skills install`,
      );
});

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

test("installing puts each Skill where agents look, and writes nothing else", () => {
  const repository = scratch();
  const written = install({ repository });
  assert.ok(written.every((w) => w.outcome === "added"));
  assert.equal(written.length, skills().length * 2);
  for (const directory of [".agents/skills", ".claude/skills"])
    for (const skill of skills()) assert.equal(read(repository, directory, skill.name, "SKILL.md"), skill.text);
  // The standing instructions are an agent's to put in, when the person asks for them.
  assert.deepEqual(readdirSync(repository).toSorted(), [".agents", ".claude"]);
});

test("the standing instructions come between their two marks", () => {
  assert.equal(standingInstructionsBlock(), `${BLOCK_BEGIN}\n${standingInstructions()}\n${BLOCK_END}`);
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

test("installing can be pointed at other directories", () => {
  const repository = scratch();
  const written = install({ repository, directories: [".github/skills"] });
  assert.equal(written.length, skills().length);
  assert.ok(read(repository, ".github/skills/clarity-migrate/SKILL.md").includes("# Migrate"));
  assert.throws(() => read(repository, ".agents/skills/clarity-migrate/SKILL.md"));
});
