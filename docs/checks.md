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

## The second Check: `module-map`

The code is split into the Modules a team means it to have, along the lines of the domain.

The Module Map is a file named `MODULE-MAP.md` beside `GLOSSARY-MAP.md`.
It is not part of the Glossary Format: it names contexts and their Groups, and no glossary names a Module.
So the domain is settled first, then the Module Map, then the code.

```markdown
# Modules

## Booking application

- [Routing](src/routing) `domain` for **Routing**: Finds a way for the cargo.
- [Prices](src/prices) `domain` for **Booking** (Prices), **Billing**: What a voyage costs.
- [Routing storage](src/storage/routing) `adapter` for **Routing**: Keeps Itineraries.
- [Host](src/host) `host`: Puts the others together.
```

A `##` heading sorts the Modules, for example by the application they belong to.
Each Module is a list item: a link to where its code lies, its Module Role, `for` and the contexts it is built for, and a note after a colon.
Groups in brackets say it is built for only that part of the context.
A Module with no `for` is built for no context.
Where one Module lies inside another, the innermost holds the code.

| Module Role | What it does |
| --- | --- |
| `domain` | Decides what is true. This is the role when none is written. |
| `contract` | Says what is passed between Modules or applications. |
| `adapter` | Connects a domain to storage, a service or a device. |
| `client` | Shows a domain to people, or calls it. |
| `host` | Puts the others together and runs them. |

Only Modules in the domain role are held to one context, since the others repeat a domain's words legitimately.

| Code | Severity | Reported when |
| --- | --- | --- |
| `mixed-module` | warning | A domain Module is built for more than one context. |
| `unmapped-context` | warning | A domain Module's types are named for several terms of a context it is not built for. |
| `split-context` | warning | Several domain Modules are built for one context, and not each for Groups of its own. |
| `term-in-several-modules` | warning | Several domain Modules declare a type named exactly for one term. |
| `undeclared-dependency` | warning | A Module refers to another, and the Context Map does not relate their contexts that way round. A host is not held to this. |
| `shared-group` | note | Several domain Modules are built for one Group. |
| `code-outside-modules` | note | Projects lie in no Module. |
| `context-without-module` | note | No Module is built for a context. |

A Module Map that cannot be read as written, or that names something that is not there, gives an Error.

| Option | Value | Meaning |
| --- | --- | --- |
| `module-map-least` | A number | How many terms of a context a Module's types must be named for before `unmapped-context` is reported. Without it, 3. |

The Site draws the same comparison as the Module Matrix, under **Modules**.

### What it takes from the code

- **Declared types.** `class`, `record`, `struct`, `interface`, `enum`, `type`, `trait` and `protocol`, in TypeScript, JavaScript, C#, F#, Java, Kotlin, Swift, Go, Rust, Python and PHP. A term of several words counts anywhere in the name, as in `VoyageScheduleStore`. A term of one word counts only when it is the whole name.
- **References.** `ProjectReference` in .NET projects, and the dependencies of a `package.json` on another package of the repository. An import from one directory to another is not read.
- Tests, fixtures and generated files are left out.

### What it cannot tell

- A name is evidence and not proof. Two unrelated ideas can share a name, and code can hold a domain without naming a type for it.
- A term name that several contexts define is not counted for any of them.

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
