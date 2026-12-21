# Checks and releases

How every change to Clarity is checked, how a release is cut, and how another repository can check its own model on every pull request.

## The checks

[`.github/workflows/check.yml`](../.github/workflows/check.yml) runs on every pull request and on every push to `main`.
It also runs on `main` once a week, because a new Node or a new runner can break what no commit touched, and it can be started by hand on any branch.

| Job | What it does | The same thing on your machine |
| --- | --- | --- |
| Check (lowest Node), Check (current Node) | The typecheck, oxlint, the oxfmt check, the tests and the Rules on Clarity's own model, on the lowest Node that Clarity supports (22.18.0) and on the current one, which `.nvmrc` names. Then the Rules on the example model, where an Error fails the run. | `npm run check && npm run lint:example` |
| Site in a browser | Starts the Site with `clarity serve` and opens every page in a real browser. | `npm run test:site` |
| Model | Checks Clarity's own model the way [another repository would](#clarity-in-another-repositorys-ci): each Finding is shown on its line, and the run's summary says what the pull request changes in the model. | `npm run clarity -- lint --github` |
| Workflows | Checks the workflows themselves with [actionlint](https://github.com/rhysd/actionlint). | |
| Checks passed | Passes only when every job above has passed. It is the one check that `main` requires. | |

The example model in `examples/cargo-shipping` has Warnings and Notes on purpose, so only an Error there fails.

The workflows name each action by the hash of a commit. Dependabot proposes newer ones once a week ([`.github/dependabot.yml`](../.github/dependabot.yml)).

### The Site in a browser

The tests are in [`apps/site/test/browser`](../apps/site/test/browser). They run on Clarity's own model, on the example model, and on copies of the example model that they change.

- Every page is opened: the Context Map, every context, every term with its Timeline, Review, Search, Verbs and the History.
- A page fails when it logs an error to the console, when a request fails or is refused, when a view or a diagram cannot be drawn, or when the page never shows what it should.
- Each kind of page is also opened in the dark scheme and in a window 640 px wide, where it must not scroll sideways.
- The History is checked with changes not yet committed, with an Unreadable Revision, and in a directory that is not a Git repository.
- A glossary file is edited while its page is open, and the page must change without being loaded again.

They need a browser, so they are not part of `npm run check`. The first time, download one:

```sh
npx playwright install chromium
npm run test:site
```

When a test fails, a picture of the page is kept in `test-results/`. In CI the pictures are attached to the run.

### Measuring the Geographic Map View

Open **Map preferences** or **Map options** on a phone. Expand **Graphics settings** and enable **Show FPS counter** for a quick check. The counter is off by default.
The counter estimates the browser’s animation callback rate about four times a second. Compare the idle reading with the rate during movement.
Turning it off stops sampling. The browser remembers the setting when local storage is available.

The map defaults to WebGL 2 with GPU acceleration and SVG when the browser reports software rendering or a major WebGL performance caveat. Use **Map graphics** under **Graphics settings** to override the default and compare SVG and WebGL 2 at the same position and zoom. The map remembers an explicit choice.
WebGL 2 shades the terrain and draws the connections. The map keeps the interactive nodes and boundaries in the document.
During a fold, the connections temporarily use the same SVG animations as the terms. The terrain and nodes share a single camera transform.
If WebGL 2 is unavailable or loses its context, the map switches back to SVG.

Use **Fold animation** to choose **Fade in**, **Zoom in** or **Extend edges** (the default).
With **Extend edges**, the terms settle first. Each line then draws from the term that states the Term Relationship to the term it points to.
**Animate movement and folds** follows the system’s reduced motion preference until you change it.

Run `npm run perf:map` to measure wheel panning, zooming and dragging with all terms in Clarity’s own model expanded.
For a high-refresh display, run `npm run perf:map -- --headed` and keep the Chromium window in the foreground.
Add `--svg` to force SVG, for example `npm run perf:map -- --headed --svg`. Use `--webgl` to force WebGL 2 and fail if it is unavailable.
Use the same machine, display and browser for comparisons.

The idle row shows how often the browser can call `requestAnimationFrame` on that display.
At 120 Hz each frame has 8.33 ms. Check the 95th percentile and maximum intervals for stalls even when the average looks good.
The main-thread column measures work in the renderer. GPU work and actual presentation timing need a separate browser performance trace.
These measurements vary with the machine, so CI runs the interaction tests without enforcing a timing threshold.

## Cutting a release

A release is cut from `main` by [`.github/workflows/release.yml`](../.github/workflows/release.yml), and by nothing else. Nobody publishes from their own machine.

An agent working in this repository has the same steps as a skill, with how to choose the version: [`.claude/skills/release/SKILL.md`](../.claude/skills/release/SKILL.md).

1. In a pull request, set the `version` in `package.json` and head the newest entry of [`CHANGELOG.md`](../CHANGELOG.md) with it: `## 0.1.0 (2027-01-05)`. Keep the line `Glossary Format: 1` in the entry. It lists the versions of the Glossary Format the release reads.
2. Merge the pull request.
3. On GitHub, open Actions, choose Release, and run the workflow on `main`. Type the version. Leave "publish" off.
   This is a rehearsal: the checks run, the package is built and packed, and the run's summary shows the notes. Nothing is published.
4. Run it again with "publish" ticked. It stages the package on npm with provenance, creates the tag `v0.1.0`, and creates the GitHub release with the notes and the packed file.
5. Approve the staged version on npm, with 2FA: on npmjs.com, in the package's Staged Packages tab, or with `npm stage approve <id>`, where `npm stage list clarity-ddd` gives the id. Until then nobody can install it.

The workflow stops before publishing when:

- it was not started on `main`;
- `package.json` is at another version, or marks the package as private;
- `CHANGELOG.md` has no entry for the version, or the entry says nothing, or it does not state the Glossary Format that this Clarity reads;
- the tag already exists;
- any of the checks fails.

If a release stops after npm has accepted the package, the run's summary says so. Approve the staged version on npm, then run Release again with the same version: it leaves npm alone and creates the tag and the GitHub release.

The notes of a release open with whether the Glossary Format changed since the release before. A repository that keeps its model in the format needs to know that before anything else.

`node scripts/release.ts check 0.1.0` runs the same test of the version on your machine, and `node scripts/release.ts notes 0.1.0` prints the notes.

### What the owner sets up once

- **npm.** On npmjs.com, make this repository a trusted publisher of the package: repository `nick-boey/Clarity`, workflow `release.yml`, environment `release`, allowed to stage (`npm stage publish`) and not to publish directly. The workflow then proves to npm which workflow is staging, no npm token is kept as a secret, and nothing is installable until a person approves it with 2FA.
- **GitHub.** Create an environment called `release`. Requiring an approval on it means a tick in the wrong box still publishes nothing.

## Clarity in another repository's CI

A repository that keeps its model in the Glossary Format can check it on every pull request. This is a workflow to copy, not a published Action: it is a few steps, and there is nothing more to keep up to date.

It expects Clarity in the repository's `package.json`, as `npm install --save-dev clarity-ddd` leaves it.

```yaml
# .github/workflows/model.yml
name: Model

on:
  pull_request:

permissions:
  contents: read

jobs:
  model:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
        with:
          fetch-depth: 0 # the comparison needs the base branch, not only the newest commit
      - uses: actions/setup-node@v7
        with:
          node-version: 24 # 22.18 or later
      - run: npm ci

      - name: Check the model
        run: npx clarity lint --github

      - name: Say what the pull request changes in the model
        if: ${{ !cancelled() }}
        env:
          BASE: origin/${{ github.base_ref }}
        run: |
          {
            echo "### What this pull request changes in the model"
            echo
            echo '```'
            npx clarity comparison --base "$BASE"
            echo '```'
          } >> "$GITHUB_STEP_SUMMARY"
```

Where the model is not at the top of the repository, add `--model <dir>` to both commands.

- **`clarity lint --github`** prints each Finding as an annotation. GitHub shows it in the pull request against the file and line it is about: an Error as an error, a Warning as a warning, a Note as a notice. The step fails when there is an Error, and only then.
- **`clarity comparison --base`** is the Revision Comparison between the commit at which the pull request left its base branch and the pull request as it is. The reviewer reads "Quay Time was renamed from Dwell Time", not a difference between two texts.

GitHub shows no more than ten annotations of each kind from one step. The log of the step always has every Finding.
