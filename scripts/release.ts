// What a release is checked against before anything is published, and the notes it is published
// with. The release workflow runs this; it publishes nothing itself.
//
//   node scripts/release.ts check <version>   Fail unless that version is ready to be released.
//   node scripts/release.ts notes <version>   Print the notes of that version, for the GitHub release.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { FORMAT_VERSIONS } from "@clarity/authoring";

/** One release as the changelog tells it. */
export interface ChangelogEntry {
  /** "0.1.0", or "Unreleased". */
  version: string;
  /** The versions of the Glossary Format that release reads, as its entry states them. Null when it does not say. */
  formatVersions: string[] | null;
  /** Everything under the heading except the line that states the Glossary Format. */
  body: string;
}

const HEADING = /^## +\[?([^\]\s]+)\]?.*$/;
const FORMAT_LINE = /^Glossary Format: *(.+?)\.?$/;
const VERSION = /^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/;

const same = (a: readonly string[], b: readonly string[]): boolean =>
  a.length === b.length && a.toSorted().join() === b.toSorted().join();

/** The entries of a changelog, newest first, as they are written. */
export function readChangelog(text: string): ChangelogEntry[] {
  const entries: ChangelogEntry[] = [];
  let lines: string[] | null = null;
  const close = (): void => {
    const entry = entries.at(-1);
    if (entry && lines) entry.body = lines.join("\n").trim();
  };
  for (const line of text.split(/\r?\n/)) {
    const heading = HEADING.exec(line);
    if (heading) {
      close();
      entries.push({ version: heading[1], formatVersions: null, body: "" });
      lines = [];
      continue;
    }
    const entry = entries.at(-1);
    if (!entry || !lines) continue;
    const format = FORMAT_LINE.exec(line.trim());
    if (format && !entry.formatVersions) entry.formatVersions = format[1].split(/[, ]+/).filter(Boolean);
    else lines.push(line);
  }
  close();
  return entries;
}

/** What package.json says of the package to be published. */
export interface PackageFacts {
  name?: string;
  version?: string;
  private?: boolean;
}

/** Everything that stops a version from being released. Nothing, when it is ready. */
export function problems(
  version: string,
  pkg: PackageFacts,
  changelog: string,
  formatVersions: readonly string[] = FORMAT_VERSIONS,
): string[] {
  const out: string[] = [];
  if (!VERSION.test(version)) out.push(`"${version}" is not a version. Write it as 0.1.0, with no "v".`);
  if (pkg.private) out.push(`package.json marks ${pkg.name ?? "the package"} as private, so it cannot be published.`);
  if (pkg.version !== version)
    out.push(`package.json is at version ${pkg.version ?? "(none)"}, and the release asked for is ${version}.`);
  const entry = readChangelog(changelog).find((e) => e.version === version);
  if (!entry) {
    out.push(`CHANGELOG.md has no entry headed "## ${version}".`);
    return out;
  }
  if (!entry.body) out.push(`The entry for ${version} in CHANGELOG.md says nothing of what changed.`);
  const reads = formatVersions.join(", ");
  if (!entry.formatVersions)
    out.push(
      `The entry for ${version} in CHANGELOG.md does not state the Glossary Format. Add the line "Glossary Format: ${reads}".`,
    );
  else if (!same(entry.formatVersions, formatVersions))
    out.push(
      `The entry for ${version} in CHANGELOG.md states Glossary Format ${entry.formatVersions.join(", ")}, and this Clarity reads ${reads}.`,
    );
  return out;
}

/** The notes of one release: whether the Glossary Format changed since the release before, then what the changelog says. */
export function releaseNotes(version: string, changelog: string): string {
  const entries = readChangelog(changelog);
  const at = entries.findIndex((e) => e.version === version);
  if (at < 0) throw new Error(`CHANGELOG.md has no entry headed "## ${version}".`);
  const entry = entries[at];
  const now = entry.formatVersions ?? [];
  const before = entries.slice(at + 1).find((e) => e.formatVersions)?.formatVersions;
  const versions = (list: string[]): string => `version${list.length === 1 ? "" : "s"} ${list.join(", ")}`;
  let format: string;
  if (!before) format = `This release reads ${versions(now)} of the Glossary Format.`;
  else if (same(before, now)) format = `The Glossary Format is unchanged: this release reads ${versions(now)}.`;
  else
    format = `**The Glossary Format has changed.** This release reads ${versions(now)}; the release before it read ${versions(before)}.`;
  return `${format}\n\n${entry.body}\n`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [command, version] = process.argv.slice(2);
  const root = process.cwd();
  const changelog = readFileSync(join(root, "CHANGELOG.md"), "utf8");
  if (command === "check" && version) {
    const pkg: PackageFacts = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
    const found = problems(version, pkg, changelog);
    for (const problem of found) process.stderr.write(`${problem}\n`);
    if (found.length) process.exitCode = 1;
    else process.stdout.write(`${pkg.name} ${version} is ready to be released.\n`);
  } else if (command === "notes" && version) {
    process.stdout.write(releaseNotes(version, changelog));
  } else {
    process.stderr.write("Usage: node scripts/release.ts check <version> | notes <version>\n");
    process.exitCode = 2;
  }
}
