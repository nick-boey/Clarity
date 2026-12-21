---
title: Adopting Clarity
description: Move an existing glossary into the repository one context at a time.
---

Start with a copy or a branch. [Install Clarity](/Clarity/install/), open a terminal at the root of your repository and keep the original glossary available for comparison.

## The short way

If you use a coding agent, let it do the moving. Install the Skills, then ask.

```sh
clarity skills install
```

Say “Set Clarity up in this repository.” Your agent finds the glossary and takes the first step: a map, and a split into contexts for you to correct. Each time you ask it to carry on, it migrates one more context and stops. Every term comes in `proposed`, for an owner to confirm.

The rest of this page explains what happens at each step, whether you or your agent does the work.

## Take an inventory

```sh
clarity lint
clarity stats
clarity lint --json > /tmp/clarity-before.json
```

Without a map, Clarity reports `map-missing` and tries each `GLOSSARY.md` as a separate context. If the glossary lives in a wiki or another file, copy a small section into the [glossary format](/Clarity/format/) first. Check the term count. A long list under the wrong heading can give you zero terms.

If a context has no relationships between its terms yet, Clarity groups its [orphan terms](/Clarity/findings/#orphan-term) into one warning. Once you add one, it reports each remaining orphan separately. Fix errors that prevent reading a file first. To see just those errors with `jq`, run `clarity lint --json | jq '.[] | select(.severity == "error")'`. This filters the display. Keep the unfiltered check in CI.

## Decide where words change meaning

Ask two people who use the same word to give an example. A Customer in Booking requests a shipment. A Customer in Billing pays an invoice. If the payer can be someone else, keep both definitions.

List the contexts in `GLOSSARY-MAP.md`. For each pair that share words, say which context needs which and [what crosses the boundary](/Clarity/boundaries/). Keep fixtures and archived copies under [Left out](/Clarity/spec/glossary-format/#the-map). Use a separate branch for each group of definitions if different owners review them.

## Migrate, then review one context at a time

Follow [Migrate](/Clarity/skills/#migrate) to bring every glossary in at once, each term `unreviewed` and each context under `## To review`. Then follow [Review](/Clarity/skills/#review) with the owner of one context: `clarity review <context>` lists its unreviewed terms and the warnings held back for it. Add relationships between terms where the owner can explain them, and read `clarity sentences` with them. When `clarity lint` says the context's review is finished, move its line to `## Contexts`, and go on to the next.

For example, the [archived shipping glossary](https://github.com/nick-boey/Clarity/tree/main/archive/prototypes/02-glossary-md/model) puts the verb inside the value of some relationships.

```diff
-- _Refers to_: is sailed on exactly one **Voyage** (Voyage Scheduling)
+- _is sailed on_: exactly one **Voyage** (Voyage Scheduling)
```

Moving those verbs into the keys, making each `_Avoid_` line a list item and declaring the format version took a test copy from 42 errors to zero. The count stayed at 86 terms. The number of readable relationships rose from 67 to 109. Five warnings remained for review, including whether Billing should refer to a handling event.

## Give agents standing instructions

Standing instructions tell an agent at the start of every session that the model is there. Your agent offers to write them when it [sets Clarity up](/Clarity/install/#set-up-your-agent). To add them yourself, print them and paste them into `AGENTS.md`, `CLAUDE.md` or whichever file your agent reads at startup.

```sh
clarity skills instructions
```

Use **Maintain** when a definition changes, **Synchronise** to bring the code into line and **Review** to resolve proposals. [Working with an agent](/Clarity/skills/) explains who can make each decision. Git records the author of a commit. It cannot tell you who gave approval in a meeting.

## Check pull requests

With Clarity in your `package.json`, save this workflow to check the model on every pull request.

```yaml title=".github/workflows/model.yml"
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
          fetch-depth: 0 # the comparison needs the base branch
      - uses: actions/setup-node@v7
        with:
          node-version: 24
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

`lint --github` puts findings beside the changed lines. Errors fail the job, warnings and notes leave it green. The second step writes a summary of what the pull request changes in the model.

The comparison needs a full Git checkout, which `fetch-depth: 0` gives it. If the model lives below the root, pass `--model path/to/model` to both commands.
