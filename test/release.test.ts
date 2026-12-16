import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { FORMAT_VERSIONS } from "@clarity/authoring";
import { problems, readChangelog, releaseNotes } from "../scripts/release.ts";

const root = fileURLToPath(new URL("../", import.meta.url));

const CHANGELOG = `# Changelog

Some words first.

## Unreleased

Glossary Format: 1, 2

- Something not yet released.

## 0.2.0 (2027-02-01)

Glossary Format: 1, 2

- Reads version 2 of the format.

## 0.1.1 (2027-01-10)

Glossary Format: 1

- A fix.

## 0.1.0 (2027-01-05)

Glossary Format: 1

- The first release.
`;

test("a changelog is read as its entries, each with the Glossary Format it states", () => {
  assert.deepEqual(readChangelog(CHANGELOG), [
    { version: "Unreleased", formatVersions: ["1", "2"], body: "- Something not yet released." },
    { version: "0.2.0", formatVersions: ["1", "2"], body: "- Reads version 2 of the format." },
    { version: "0.1.1", formatVersions: ["1"], body: "- A fix." },
    { version: "0.1.0", formatVersions: ["1"], body: "- The first release." },
  ]);
});

test("a version that is ready has no problems", () => {
  assert.deepEqual(problems("0.1.1", { name: "x", version: "0.1.1" }, CHANGELOG, ["1"]), []);
  assert.deepEqual(problems("0.2.0", { name: "x", version: "0.2.0" }, CHANGELOG, ["2", "1"]), []);
});

test("a private package, another version, a missing entry and a wrong format each stop a release", () => {
  const stopped = (version: string, pkg: object, formats = ["1"]): string =>
    problems(version, pkg, CHANGELOG, formats).join("\n");
  assert.match(stopped("0.1.1", { name: "x", version: "0.1.1", private: true }), /marks x as private/);
  assert.match(stopped("0.1.1", { name: "x", version: "0.1.0" }), /is at version 0\.1\.0/);
  assert.match(stopped("0.3.0", { name: "x", version: "0.3.0" }), /no entry headed "## 0\.3\.0"/);
  assert.match(stopped("v0.1.1", { name: "x", version: "v0.1.1" }), /is not a version/);
  assert.match(
    stopped("0.1.1", { name: "x", version: "0.1.1" }, ["1", "2"]),
    /states Glossary Format 1, and this Clarity reads 1, 2/,
  );
  const silent = CHANGELOG.replace("Glossary Format: 1\n\n- A fix.", "- A fix.");
  assert.match(problems("0.1.1", { version: "0.1.1" }, silent, ["1"]).join(), /does not state the Glossary Format/);
  const empty = CHANGELOG.replace("- A fix.\n", "");
  assert.match(problems("0.1.1", { version: "0.1.1" }, empty, ["1"]).join(), /says nothing of what changed/);
});

test("the notes of a release say whether the Glossary Format changed", () => {
  assert.equal(
    releaseNotes("0.1.0", CHANGELOG),
    "This release reads version 1 of the Glossary Format.\n\n- The first release.\n",
  );
  assert.equal(
    releaseNotes("0.1.1", CHANGELOG),
    "The Glossary Format is unchanged: this release reads version 1.\n\n- A fix.\n",
  );
  assert.equal(
    releaseNotes("0.2.0", CHANGELOG),
    "**The Glossary Format has changed.** This release reads versions 1, 2; the release before it read version 1.\n\n- Reads version 2 of the format.\n",
  );
  assert.throws(() => releaseNotes("9.9.9", CHANGELOG), /no entry/);
});

test("the repository's own changelog states the Glossary Format this Clarity reads", () => {
  const [newest] = readChangelog(readFileSync(new URL("../CHANGELOG.md", import.meta.url), "utf8"));
  assert.ok(newest, "CHANGELOG.md has no entry");
  assert.deepEqual(newest.formatVersions?.toSorted(), FORMAT_VERSIONS.toSorted());
});

test("the release check refuses a version that package.json is not at", () => {
  const { status, stderr } = spawnSync(process.execPath, ["scripts/release.ts", "check", "999.0.0"], {
    cwd: root,
    encoding: "utf8",
  });
  assert.equal(status, 1);
  assert.match(stderr, /the release asked for is 999\.0\.0/);
});
