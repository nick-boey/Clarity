import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";
import { HELP } from "../apps/cli/src/cli.ts";

const read = (path: string) => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("the finding reference covers every code in the Rules, normalisation and the Translator", () => {
  const codes = new Set<string>();
  for (const area of ["architecture", "authoring", "checking", "model"]) {
    const path = "packages/" + area + "/src/";
    for (const name of readdirSync(new URL("../" + path, import.meta.url))) {
      if (!name.endsWith(".ts")) continue;
      const findings = /(?:report\(\s*"(?:error|warning|info)",\s*|\bcode:\s*|\b(?:error|warn)\(\s*)"([\w-]+)"/g;
      for (const [, code] of read(path + name).matchAll(findings)) codes.add(code);
    }
  }
  const entries = read("website/src/content/docs/findings.md").matchAll(/^### ([\w-]+)$/gm);
  assert.deepEqual(new Set(Array.from(entries, (match) => match[1])), codes);
});

test("the command reference covers every command and option in help", () => {
  const reference = read("website/src/content/docs/commands.md");
  const headings = reference.split("\n");
  for (const [, command] of HELP.matchAll(/^  ([a-z][a-z-]*)\b/gm)) {
    assert.ok(headings.includes("## " + command), "Missing command: " + command);
  }
  for (const [option] of HELP.matchAll(/--[a-z-]+/g)) {
    assert.ok(reference.includes(option), "Missing option: " + option);
  }
});
