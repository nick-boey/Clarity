# What every prototype provides

Each directory under `prototypes/` stores the same example domain (cargo shipping, see [`example/README.md`](../example/README.md)) in a different on-disk format.
The canonical copy is `prototypes/00-yaml/model/`.
A prototype is judged on what its files are like to write, read, diff and lint, because everything downstream of the files is shared (see [`docs/model.md`](../docs/model.md)).

## Layout of a prototype

```
prototypes/NN-name/
  model/          the example domain in this format, and nothing else
  adapter.mjs     export async function load(dir) -> { model, diagnostics }
  clarity.mjs     the CLI: a few lines that hand `load` to core/src/cli.mjs
  generate.mjs    writes model/ from the canonical model (the migration path into this format)
  test.mjs        node --test: fidelity and lint against the canonical example
  README.md       the format, how to use it, and the findings (template below)
  package.json    only if the prototype needs its own dependencies
```

`clarity.mjs` is the same in every prototype apart from the format name:

```js
#!/usr/bin/env node
import { fileURLToPath } from "node:url";
import { main } from "../../core/src/cli.mjs";
import { load } from "./adapter.mjs";

main({ format: "…", load, modelDir: fileURLToPath(new URL("./model/", import.meta.url)) });
```

`main` also takes `commands: { name: async ({ model, diagnostics, args, flags, modelDir, print }) => exitCode }` for commands only this format has (running the format's own validator, say).

## What the core gives you

Import these by relative path. Do not edit `core/`; if something there is wrong or missing, work round it in the adapter and say so in the README.

| Module | What it has |
| --- | --- |
| `core/src/cli.mjs` | `main`, `runCli`: the commands `lint`, `contexts`, `map`, `terms`, `term`, `sentences`, `review`, `mermaid`, `stats`, `export`, `fidelity`, `serve`. |
| `core/src/model.mjs` | `check({model, diagnostics})` (normalise and lint), `slug`, `index`, and the allowed values `KINDS`, `STATUSES`, `RELATION_TYPES`, `CARDINALITIES`, `ROLES`, `PATTERNS`. |
| `core/src/glossary-md.mjs` | `parseGlossary(text, file)` and `parseGlossaryMap(text, file)`: the standard `GLOSSARY.md` and `GLOSSARY-MAP.md`, with every `_Key_: value` line under a term kept as an annotation. |
| `core/src/yaml.mjs` | The `yaml` package. |
| `core/src/fidelity.mjs` | `loadCanonical()`, `compare(canonical, actual)`. |
| `prototypes/00-yaml/adapter.mjs` | The simplest adapter, as a model to follow. |

The adapter reports only what the core cannot know: syntax errors, and disagreement between two files that should agree.
Give every term a `source: { file, line }` (file relative to `model/`), and every relation one where the format allows, so that a finding points at the line to fix.

## What "done" means

1. `node clarity.mjs fidelity` reports 100%, or every remaining mismatch is something the format cannot express and is listed in the README. Do not bend the canonical model to fit the format; record the gap.
2. `node clarity.mjs lint` reports the same findings as `node ../00-yaml/clarity.mjs lint` (the planted flaws in `example/README.md`), each pointing at the right file and line.
3. The format's own lint rules exist and are demonstrated: break the model in the ways the format invites (in a scratch copy) and show the adapter reports each with a file and line.
4. Where the format has tooling of its own (a validator, a renderer, a dev server), it has been run against `model/` and the README says what happened.
5. `node --test` passes.
6. The three edits below have been tried and measured.

## The three edits

Make each on a scratch copy of `model/` (never commit the result), then record files touched, lines changed (`diff -ru | grep -c '^[+-][^+-]'`), and what the tooling did or did not catch when the edit was left half done.

1. **Rename.** Rename the term `Leg` (Routing) to `Passage` everywhere it is defined, related to and mentioned.
2. **Add.** Add a proposed term `Hazardous Cargo` to Booking's first group: kind `concept`, definition "A **Cargo** whose contents need special handling under dangerous-goods rules.", `is-a` Cargo, and `references` Handling's `Handling Activity` with the label "restricts".
3. **Move.** Move the term `Tracking ID` from Booking to Tracking, keeping its relations and every relation that targets it.

## README template

```markdown
# NN — Name of the format

One paragraph: what is stored where.

## The format
The rules of the format, precisely enough that an agent could write a valid file from this section alone. A short excerpt of `model/`.

## Using it
The commands, including any format-specific ones and the format's own tooling.

## Findings
### Fidelity
The fidelity result. What the format cannot express, and what had to be bolted on to express it.
### Reading it without tooling
What a person sees in a plain editor, in a pull-request diff and on GitHub.
### Writing and changing it
The three edits, as a table: files touched, lines changed, what was caught. Then what was awkward.
### Linting
The format-specific rules, what the format's own tooling validates, and what cannot be checked.
### For an agent
Size (`node clarity.mjs stats`), how much must be read to answer "what is X and what is it related to?", how easy it is to write validly without running anything.
### Tooling and dependencies
What the format needs installed, how heavy it is, how fast `load` is (median of 5 runs).
### Verdict
Three to six sentences. The strongest reason to choose it and the strongest reason not to.
```

## Ground rules

- Work only inside your own prototype directory. Do not run git commands.
- This repository is public and MIT-licensed. Everything written must be original. Never read or copy from `/home/user/orca`, `/home/user/orca-rewrite` or `/home/user/northrop`.
- No build step: plain ESM JavaScript (`.mjs`) with JSDoc where types help. Node 22.
- Prefer no dependencies. Where the format's own tooling is a dependency, give the prototype its own `package.json` and install there.
- Scratch work goes under the scratch directory you are given, not in the repository.
- Write prose plainly: short sentences, no marketing, British spelling.
