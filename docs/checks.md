# Checks

A Rule tests a model against itself.
A Check tests something outside the model, at first a codebase, against the model.
The two are kept apart: `clarity lint` applies the Rules and reads no code, and `clarity check` runs the Checks.
The words used here are defined in [`packages/checking/GLOSSARY.md`](../packages/checking/GLOSSARY.md), and the code is in [`packages/checking`](../packages/checking/src/checks.ts).

## Turning a Check on

No Check runs unless the model asks for it.
In the Glossary Format a model asks in the front matter of its map, by name:

```markdown
---
glossary-format: 3
checks: avoided-words
---
```

Several names are separated by commas.
A line whose key is the name of a Check, a hyphen and a word is an option of that Check, and the Check gives it its meaning: `avoided-words-skip: Path, Index`.
A name that is no Check is an Error, `unknown-check`.

```sh
clarity check          # run the Checks the model asks for; exits 1 when there are errors
clarity check --json   # the Findings as JSON, in the same shape as `clarity lint --json`
```

## Context Scopes

A Check holds code to the words of one context.
The Context Scope of a context is the directory its glossary sits in, and everything below it.
Where one scope lies inside another, the innermost holds.
In a shared Glossary, only the context linked without a fragment supplies a directory scope. A child linked by its heading gets its own scope when it moves to a separate Glossary.
Code that lies in no scope is not checked.

A Check does not read `node_modules`, a directory whose name begins with a dot, or a path the map leaves out.

## The first Check: `avoided-words`

Code uses no Avoided Word and no Deprecated term in its names.

| Code | Severity | Reported when |
| --- | --- | --- |
| `avoided-word-in-code` | warning | A name uses a word that a term of the file's context says to avoid. |
| `deprecated-term-in-code` | warning | A name uses the name of a Deprecated term of the file's context. The message names its replacement. |

Each Finding has the file and the line where the name first appears, and says how many times the file uses it.
A name is reported once for a file.

- **Names.** A name is split into its words, so `routePlan`, `RoutePlan`, `route_plan` and `ROUTE_PLAN` all use "Route plan". A plural counts: `routePlans`. A file's own name is a name too: `route-plan.ts`.
- **Not prose.** Comments and strings are not read. A word a language keeps for itself, such as `type` or `import`, is not a name.
- **One context's words.** A word is held only against the code in the Context Scope of the context that avoids it. "Path" avoided in Routing is not reported in the code of Booking.
- **Inside a term.** A name that uses a term of the context is not blamed for a shorter word inside that term. If "Plan" is avoided and "Leg Plan" is a term, `legPlan` is not reported.
- **Ordinary words.** Some Avoided Words are also ordinary English, or part of names that a library chose, such as `findIndex`. That is why a Finding is a Warning and not an Error. A word that gets in the way is passed over with `avoided-words-skip`.

| Option | Value | Meaning |
| --- | --- | --- |
| `avoided-words-skip` | Words, separated by commas | Words never reported, whichever term avoids them. |
| `avoided-words-extensions` | File extensions, separated by commas | The files to read. Without it: `ts`, `tsx`, `js`, `jsx`, `mjs`, `cjs`, `py`, `rb`, `go`, `rs`, `java`, `kt`, `cs`, `swift`, `php`. |

### What it cannot tell

The built-in Check knows no programming language, so it reads less exactly than a compiler would.

- It cannot tell a name a file declares from a name it only uses. A name taken from a library is reported like any other.
- Everything inside a string in backticks is set aside, code in `${…}` included.
- A regular expression written as a literal is read as code. A quote inside one hides the rest of that line.
- A file of more than a megabyte, or one that is not text, is not read.

## The Port

A `CheckAdapter` carries out one Check. It is given the model and the Context Scopes and gives back Findings.

```ts
import type { CheckAdapter } from "@clarity/checking";

export const noAbbreviations: CheckAdapter = {
  /** The name the model's files ask for it by. Several adapters may carry out one Check. */
  check: "no-abbreviations",
  summary: "Code spells every term out in full.",
  run: ({ model, dir, scopes, leftOut, options }) => [
    // Findings: { severity, code, message, file, line, term }
  ],
};
```

`codeFiles(input, extensions)` gives an adapter the files of code with the context each is held to, and `scopeOf(scopes, path)` the context of one path.
`runChecks` runs whatever the model asks for from a list of adapters.
The command line takes further adapters beside the built-in ones: `main({ translator, modelDir, checks: [noAbbreviations] })`.

A Translator says what the model's files ask for in three optional parts of what it hands over ([model.md](model.md)): `scopes`, `checks` and `leftOut`.
