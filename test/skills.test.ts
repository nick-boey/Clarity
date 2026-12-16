import assert from "node:assert/strict";
import { test } from "node:test";
import { HELP } from "@clarity/cli";
import { skills, standingInstructions } from "@clarity/stewardship";

// A Skill reads the model through the command line, so it breaks when a command it names is
// renamed or removed. This is what says so.
const commands = new Set(["help", ...[...HELP.matchAll(/^ {2}([a-z]+)/gm)].map((m) => m[1])]);
const options = new Set([...HELP.matchAll(/--[a-z-]+/g)].map((m) => m[0]));

const texts = [
  ...skills().map((s) => [s.name, s.text] as const),
  ["standing instructions", standingInstructions()] as const,
];

test("every command a Skill names is one the command line has", () => {
  assert.ok(commands.has("lint") && commands.has("comparison"));
  let named = 0;
  for (const [name, text] of texts) {
    for (const [, code] of text.matchAll(/`(clarity [^`]+)`/g)) {
      const [, command, ...rest] = code.split(" ");
      assert.ok(commands.has(command), `${name} names \`${code}\`, and there is no "clarity ${command}"`);
      for (const word of rest)
        if (word.startsWith("--")) assert.ok(options.has(word), `${name} names \`${code}\`, and there is no ${word}`);
      named++;
    }
  }
  assert.ok(named > 40);
});

test("every Skill a Skill points to is one that comes with Clarity", () => {
  const names = new Set(skills().map((s) => s.name));
  for (const [name, text] of texts)
    for (const [, other] of text.matchAll(/`(clarity-[a-z]+)`/g))
      assert.ok(names.has(other), `${name} points to ${other}, which is not a Skill`);
});
