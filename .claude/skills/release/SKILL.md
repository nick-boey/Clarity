---
name: release
description: Release a new version of Clarity to npm. Use it when the owner asks to cut, prepare, rehearse or publish a release of the clarity-ddd package, or asks what the next version should be. It chooses the version, prepares the release in a pull request, rehearses it with the Release workflow, and publishes only when the owner says so.
---

# Release Clarity

This is a procedure for whoever maintains this repository. It is not one of Clarity's own Skills in `skills/`, which are for repositories that keep a model with Clarity, and it is not published with the package.

A release is cut from `main` by `.github/workflows/release.yml` and by nothing else. [`docs/ci.md`](../../../docs/ci.md#cutting-a-release) is the reference; this file is the order to do things in.

## Rules

- Never run `npm publish` or `npm stage publish` yourself, and never create the tag or the GitHub release by hand. The workflow does all three. Approving the staged version on npm is the owner's, with 2FA.
- Publishing cannot be undone. Run the workflow with `publish` ticked only when the owner has said, in this conversation, to publish this version. Preparing and rehearsing need no such word.
- Do not merge the release's pull request unless the owner asks you to.
- Change nothing but the release in the release's pull request: the version, the changelog, and the sentences that say Clarity is not yet released.

## 1. Choose the version

Read what has changed since the last release:

```sh
git fetch origin main --tags
git describe --tags --abbrev=0 origin/main      # the last release; fails when there has been none
git log --oneline <last tag>..origin/main
sed -n '/^## Unreleased/,/^## [0-9]/p' CHANGELOG.md
npm run --silent clarity -- --version           # the format versions this Clarity reads
```

The package follows semantic versioning. The Glossary Format has a version of its own, and it decides the least the package may move by:

| What changed | Release |
| --- | --- |
| Clarity stops reading a format version it used to read | major |
| A command or option is removed or renamed, or reads its arguments differently | major |
| Clarity reads a new format version and still reads the old ones | minor |
| A new command, option, Rule, Check or Skill | minor |
| Fixes only | patch |

A Rule that newly reports an Error on models that used to pass is a breaking change for a repository that runs `clarity lint` in its checks. Say so in the changelog entry, and treat it as a major release once Clarity is at 1.0.0. Below 1.0.0, a change that would be major is a minor release.

If no tag exists, this is the first release: the version is the one already in `package.json`.

Tell the owner the version you chose and why, in a sentence, and carry on unless they choose another.

## 2. Prepare the release in a pull request

On a branch from `main`:

1. Set the version, in `package.json` and the lockfile together:

   ```sh
   npm version <version> --no-git-tag-version
   ```

2. In `CHANGELOG.md`, head the `## Unreleased` entry with the version and today's date: `## 0.2.0 (2027-01-05)`. No `v`.
   - Keep its `Glossary Format:` line, and make it list exactly what `clarity --version` prints. The release is refused when the two differ.
   - Read the entry against `git log`. Add what is missing. Write each line for someone who uses Clarity, in plain short sentences: what they can now do, or what they must now do differently.
   - Above it, start a new entry with nothing but its heading and the format line:

     ```markdown
     ## Unreleased

     Glossary Format: 1
     ```

3. For the first release only, take out what says Clarity is not released yet: the line "Nothing has been released yet" in the changelog entry, the sentence "Until the first release is published" in `README.md`, and "Clarity is not on npm yet" with the steps around it in `docs/ci.md` and on the documentation site. Search for others: `grep -rn "not on npm\|first release\|from source" README.md docs website/src`.

4. Check it:

   ```sh
   node scripts/release.ts check <version>    # the same test the workflow runs
   node scripts/release.ts notes <version>    # the notes the GitHub release will carry: read them
   npm run check
   npm publish --dry-run                      # what would be published; it publishes nothing
   ```

   The dry run should list `dist/`, `README.md`, `LICENSE` and `package.json`, and nothing else.

5. Commit as "Release <version>", push, and open the pull request. Put the notes in its description. Wait for its checks, and for the owner to merge it.

## 3. Rehearse

Once the pull request is merged, run the workflow on `main` with `publish` off:

```sh
gh workflow run release.yml --ref main -f version=<version> -f publish=false
gh run watch "$(gh run list --workflow release.yml --limit 1 --json databaseId --jq '.[0].databaseId')"
```

Where `gh workflow` is not available, ask the owner to start it: Actions, Release, Run workflow, on `main`, with the version typed and "publish" left off.

The rehearsal runs every check, builds and packs the package, and writes the notes to the run's summary. Nothing leaves the repository. If it fails, fix the cause in a new pull request and rehearse again. Do not go on to publish from a failed rehearsal.

## 4. Publish

Only on the owner's word. Tell them the rehearsal passed, show them the notes, and ask. Then:

```sh
gh workflow run release.yml --ref main -f version=<version> -f publish=true
```

The `release` environment may ask the owner to approve the run on GitHub. That approval is theirs to give.

The workflow stages the package on npm with provenance, creates the tag `v<version>`, and creates the GitHub release with the notes and the packed file. The staged version is installable only once the owner approves it on npm: in the package's Staged Packages tab on npmjs.com, or with `npm stage approve`. Ask them to, and wait for their word before the checks in step 5.

If the run stops after npm has accepted the package, its summary says so. Once the owner has approved the staged version, run it again with the same version: it leaves npm alone and creates the tag and the GitHub release. Never bump the version to get round a half-finished release.

## 5. Check what was released

```sh
npm view clarity-ddd@<version> version dist.tarball
git ls-remote --tags origin "v<version>"
```

Then use it as someone else would, in a new empty directory outside this repository:

```sh
npx --yes clarity-ddd@<version> --version      # the version, and the format versions it reads
npx --yes clarity-ddd@<version> init
npx --yes clarity-ddd@<version> lint           # 0 errors, 0 warnings
```

Tell the owner what was released, with the links to the package on npm and to the GitHub release, and anything that did not go as written here.

## What the owner sets up once

The first release needs two things only the owner can do, both in [`docs/ci.md`](../../../docs/ci.md#what-the-owner-sets-up-once): make this repository a trusted publisher of `clarity-ddd` on npmjs.com, and create the `release` environment on GitHub. If the publish job fails because npm refuses the workflow, this is why. Say so and stop.
