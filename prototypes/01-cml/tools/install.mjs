#!/usr/bin/env node
// Fetches the Context Mapper CLI (the official parser, validators and generators) into .tools/,
// which is git-ignored. Only `cml-validate` and `cml-generate` need it; loading the model does not.
// Needs Java 17 or later and curl. The download is 22 MB from Maven Central, checked against its
// published SHA-256.

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { LIB, TOOLS, VERSION, compileHarness } from "../official.mjs";

const base = `https://repo1.maven.org/maven2/org/contextmapper/context-mapper-cli/${VERSION}/context-mapper-cli-${VERSION}.tar`;
const tar = join(TOOLS, "dl", `context-mapper-cli-${VERSION}.tar`);

if (existsSync(LIB)) console.log(`Context Mapper CLI ${VERSION} is already in ${TOOLS}`);
else {
  mkdirSync(join(TOOLS, "dl"), { recursive: true });
  console.log(`Downloading ${base}`);
  execFileSync("curl", ["-fsSL", "-o", tar, base], { stdio: "inherit" });
  const expected = execFileSync("curl", ["-fsSL", `${base}.sha256`], { encoding: "utf8" }).trim();
  const actual = createHash("sha256").update(readFileSync(tar)).digest("hex");
  if (expected !== actual) throw new Error(`Checksum mismatch for ${tar}: expected ${expected}, got ${actual}`);
  execFileSync("tar", ["xf", tar, "-C", TOOLS], { stdio: "inherit" });
  console.log(`Unpacked into ${TOOLS}`);
}
compileHarness();
console.log("Compiled tools/CmlCheck.java and tools/CmlGenerate.java. Try: node clarity.mjs cml-validate");
