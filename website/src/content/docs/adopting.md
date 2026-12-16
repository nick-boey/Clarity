---
title: Adopting Clarity
description: Move an existing glossary into the repository one context at a time.
---

Start with a copy or a branch. [Install the CLI](/Clarity/getting-started/#install-from-source), open a terminal at the root of your repository and keep the original glossary available for comparison.

## Take an inventory

```sh
clarity lint
clarity stats
clarity lint --json > /tmp/clarity-before.json
```

Without a map, Clarity reports `map-missing` and tries each `GLOSSARY.md` as a separate context. If the glossary lives in a wiki or another file, copy a small section into the [glossary format](/Clarity/format/) first. Check the term count. A long list under the wrong heading can give you zero terms.

If a context has no relations yet, Clarity groups its [orphan terms](/Clarity/findings/#orphan-term) into one warning. Once you add a relation, it reports each remaining orphan separately. Fix errors that prevent reading a file first. To see just those errors with `jq`, run `clarity lint --json | jq '.[] | select(.severity == "error")'`. This filters the display. Keep the unfiltered check in CI.

## Decide where words change meaning

Ask two people who use the same word to give an example. A Customer in Booking requests a shipment. A Customer in Billing pays an invoice. If the payer can be someone else, keep both definitions.

List the contexts in `GLOSSARY-MAP.md` and describe what crosses each boundary. Keep fixtures and archived copies under [Left out](/Clarity/spec/glossary-format/#the-map). Use a separate branch for each group of definitions if different owners review them.

## Migrate one context

Follow [Migrate](/Clarity/skills/#migrate). Start with proposed terms, add links where you can explain them, and read `clarity sentences` with the owner. Run `clarity review` before committing. Leave an unresolved decision proposed.

For example, the [archived shipping glossary](https://github.com/nick-boey/Clarity/tree/main/archive/prototypes/02-glossary-md/model) puts the verb inside the value of some relations.

```diff
-- _Refers to_: is sailed on exactly one **Voyage** (Voyage Scheduling)
+- _is sailed on_: exactly one **Voyage** (Voyage Scheduling)
```

Moving those verbs into the keys, making each `_Avoid_` line a list item and declaring format version 1 took a test copy from 42 errors to zero. The count stayed at 86 terms. The number of readable relations rose from 67 to 109. Five warnings remained for review, including whether Billing should refer to a handling event.

## Give agents standing instructions

Put the following instructions in the file your coding agent reads at startup.

> Read the map and the glossary for the context you’re changing. Look up unfamiliar terms with `clarity term`. Mark new definitions proposed. Ask the domain owner before changing accepted language. Run `clarity lint` and report any new findings with your change.

Use **Maintain** when a definition changes, **Synchronise** to bring the code into line and **Review** to resolve proposals. [Skills and ownership](/Clarity/skills/) explains who can make each decision. Git records the author of a commit. It cannot tell you who gave approval in a meeting.

## Check pull requests

Copy the [model workflow](https://github.com/nick-boey/Clarity/blob/main/docs/ci.md#clarity-in-another-repositorys-ci) into `.github/workflows/model.yml`. It checks out Clarity separately, installs its dependencies and runs `lint --github` to put findings beside changed lines. Errors fail the job, warnings and notes leave it green.

Use a full Git checkout for `clarity comparison --base origin/main`. If the model lives below the root, pass `--model path/to/model` to both commands.
