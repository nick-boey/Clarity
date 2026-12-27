# Clarity

[Documentation](https://nick-boey.github.io/Clarity/) · [Quick start](https://nick-boey.github.io/Clarity/quick-start/) · [Clarity Domain Map](https://nick-boey.github.io/Clarity/examples/clarity/) · [Cargo shipping](https://nick-boey.github.io/Clarity/examples/cargo/)

Tooling for Domain-Driven Design when much of the code is written by agents.

A domain model that lives in a repository is only useful if the people who own the domain can read it, question it and correct it.
Glossaries written by agents grow quickly, and without a consistent way to look at them they fill with terms nobody remembers agreeing to.
Clarity's aim is a standard, simple way to store a domain model beside the code, with tooling that checks it and shows it the same way every time: to an agent through a command line, and to a person through a local site that reloads as the model changes.

**Status: early.**
The way a model is written is chosen and specified: [the Glossary Format](docs/glossary-format.md).
Reading it, checking it and showing it work.
A first [Check](docs/checks.md) of code against the model works, and the [Skills](docs/skills.md) that tell an agent how to work with a model are written.

The [Geographic Map View](website/src/content/docs/geographic-map-view.md) draws a landscape with fixed boundaries for contexts and groups. `clarity serve` and the published examples use the same map. An agent can link directly to a proposed term so the reader can check its meaning against its neighbours.

![Clarity’s domain model in the Geographic Map View](docs/screenshots/geographic-map-view.png)

## Using it in a repository

Node 22.18 or later. Try it at the root of a repository, with nothing to install:

```sh
npx clarity-ddd init        # start a model: GLOSSARY-MAP.md and a first GLOSSARY.md
npx clarity-ddd lint        # check it
npx clarity-ddd serve       # the local site, at http://localhost:4600
npx clarity-ddd history     # every commit that changed the model, and what it changed
npx clarity-ddd --help      # every command
```

To keep it, for a team, its CI and its agents, add it to the repository. Everyone then runs the same version, as `npx clarity`:

```sh
npm install --save-dev clarity-ddd
npx clarity skills install  # the Skills an agent follows; then ask your agent to set Clarity up
```

The package is `clarity-ddd` and the command is `clarity`.
Where Clarity is not installed in the repository, write `npx clarity-ddd`: `npx clarity` alone fetches an unrelated package called `clarity`.

`clarity init` writes a `GLOSSARY-MAP.md` and a first `GLOSSARY.md` with two example terms, both `proposed`.
Give it a directory to put the glossary beside the code of a context: `npx clarity-ddd init src/booking`.
In a repository that already has glossaries and no map, it writes a map that lists them and leaves them as they are.
It never overwrites a file; `--dry-run` shows what it would write.

Options go before or after the command: `clarity --model docs lint` and `clarity lint --model docs` are the same.

### Nested Bounded Contexts

Use a Group to organise terms that share a language. Give a specialised area its own Bounded Context when it needs its own definitions.
In the [Glossary Map](docs/glossary-format.md#nested-bounded-contexts), indent a child under its parent, even when the folders are peers.

```markdown
## Contexts

- [Viewing](viewing/GLOSSARY.md) `viewing`
  - [Visibility](visibility/GLOSSARY.md) `visibility`
```

Planning the model before the folders exist? [Share a Glossary](docs/glossary-format.md#plan-several-contexts-in-one-file). Put `### Visibility` under `## Nested contexts` in the Viewing file and change the indented link to `[Visibility](viewing/GLOSSARY.md#visibility)`. Visibility gets its own language and the same raised area on the map.

For flat entries Clarity infers the parent from the nearest enclosing context directory. If the folders suggest a different parent, the map wins and `clarity lint` reports a Design Warning.
Each context declares the terms it uses from outside, including those from its parent.

In [Clarity’s map](https://nick-boey.github.io/Clarity/examples/clarity/#/explore?context=viewing), **Viewing** contains **Map Geography** and **Visibility**.
Select the dot on Visibility’s upper boundary to see what crosses between it and Viewing. Fold Viewing with **−** and reopen it with **+**.
From this checkout, run `npm run clarity -- contexts` to see the hierarchy and `npm run clarity -- crossing viewing visibility` to inspect both directions.

### Editing the model locally

Open `clarity serve` on localhost with a version 3 Glossary Map. **E** switches between View Mode and Edit Mode. **P** moves between Page and Map. Published examples stay read-only.

- Select a Term name, Definition or Verb to type in place. On the Map, use Details. Press **Escape** or leave the field to save to the Working Copy. Git commits remain up to you.
- Expand **Source** to read or edit the displayed Markdown. The file icon opens the full Glossary or Glossary Map at the selected line. Use **Save** (**Ctrl/⌘ S**) or **Cancel** there. Markdown edits apply literally. Use the Term name field to rename a Term and update its references together.
- Edit a Bounded Context or Group by selecting its name or description. A Bounded Context keeps its folder and identifier when renamed.
- Choose **Promote…** beside a Group to make it a Nested Bounded Context in the same Glossary. Its Terms move together and references are updated. Add Context Relationships separately. Later, choose **Extract to Glossary…** on the child to move it into an existing folder while keeping its ids and parent.
- Choose **Move…** beside a Term to select another Group, no Group, or another Bounded Context. The Site checks that the move preserves existing Mentions and Term Relationships. If you own the domain, choose **Accept** to change a Proposed Term to Accepted.
- In a Definition, type **@**, filter by name, then choose with the arrow keys and Enter. Escape closes the suggestions first. Bold text names a Term. Italic and inline code also work.
- Choose **+** or press **C**, then **C** for a Bounded Context, **G** for a Group, **T** for a Term or **R** for a Relationship. New Terms are Proposed. Select two Terms on the Map or choose them from the list. Select either end of an existing Sentence to change its Terms or Quantity.
- For a Context Relationship choose **Between Bounded Contexts** in the list and say what crosses the boundary. Check **Findings** beside **History** after making changes.
- Outside a text field, **Delete** or **Backspace** asks to remove the selection. Deleting a Group removes its contents. Deleting a Bounded Context removes its Context Relationships and either its own file or its block in a shared Glossary. Extract any children sharing a file before deleting the file owner. The editor promotes its nested list entries one level and keeps their Glossaries. Resolve references from surviving Terms first.
- **Ctrl/⌘ Z** undoes a saved command, including all affected files. **Ctrl/⌘ Shift Z** redoes it. Inside a field these shortcuts apply to the text. The Site keeps up to 100 commands in memory for the current session. Reloading the tab, restarting the server or changing the model externally can end that undo history.

The Site edits the original Markdown. The Writer uses Source Locations and headings to find the lines to change, including declarations of Outside Terms. It checks the result before replacing the affected files and refuses a save if the Working Copy has changed. An edited paragraph may be rewrapped.

### Versions

The package has a version and so does the Glossary Format, and they are counted apart.
`clarity --version` prints both: the version of the package, and each format version it reads.
The format version is a whole number that a model states in its map (`glossary-format: 3`); it changes only when files written for the old one would be read differently.
The package follows semantic versioning.
A release that reads a new format version still reads the older ones, and is a minor release.
A release that stops reading a format version is a major one.

## Working on Clarity

```sh
npm install

npm run clarity -- lint                 # check Clarity's own model
npm run clarity -- check                # the Checks a model asks for, run against its code
npm run clarity -- review               # what needs a person
npm run clarity -- sentences history    # every relationship of one context's terms as a sentence
npm run clarity -- crossing history model   # what crosses between two contexts, each way
npm run clarity -- verbs                # the verbs in use, to be merged over time
npm run clarity -- term Revision        # everything about one term
npm run clarity -- history              # every commit that changed the model, and what it changed
npm run clarity -- timeline Revision    # how one term has changed, commit by commit
npm run clarity -- comparison           # what has changed and is not yet committed
npm run clarity -- rename Leg Passage --dry-run --model examples/cargo-shipping   # what a rename would change
npm run serve                           # the local site, at http://localhost:4600
npm run clarity -- skills               # the Skills an agent follows, and how to install them
npm run clarity -- format               # how the files are written, as an agent is told it
```

Add `--model examples/cargo-shipping` to read the example model instead: `npm run clarity -- lint --model examples/cargo-shipping`.
It has [deliberate flaws](examples/cargo-shipping/README.md#deliberate-flaws) for the Rules to find.

## Clarity's own domain model

Clarity describes itself in the Glossary Format.
[`GLOSSARY-MAP.md`](GLOSSARY-MAP.md) lists its Bounded Contexts, and each context's `GLOSSARY.md` sits beside the code of that context.

| Context | Glossary | What it is about |
| --- | --- | --- |
| Domain Modelling | [`packages/model`](packages/model/GLOSSARY.md) | What a domain model is made of, and the one form of it that everything else works on. |
| Authoring | [`packages/authoring`](packages/authoring/GLOSSARY.md) | How a model is written in files, and how those files are read. |
| History | [`packages/history`](packages/history/GLOSSARY.md) | How a model has changed over time. |
| Architecture | [`packages/architecture`](packages/architecture/GLOSSARY.md) | What software is made of, which part of the domain each piece is built for, and where it runs. |
| Checking | [`packages/checking`](packages/checking/GLOSSARY.md) | Finding what is wrong or doubtful in a model, and in what is supposed to follow it. |
| Viewing | [`packages/viewing`](packages/viewing/GLOSSARY.md) | How people and agents read, explore and question a model through its Views. |
| Viewing → Map Geography | [`packages/viewing/geography`](packages/viewing/geography/GLOSSARY.md) | Where contexts, groups and crossings appear on the map. |
| Viewing → Visibility | [`packages/viewing/visibility`](packages/viewing/visibility/GLOSSARY.md) | What readers see at each scale and how they reveal or fold it. |
| Stewardship | [`packages/stewardship`](packages/stewardship/GLOSSARY.md) | Who decides what the words mean, and how people and agents change the model. |

A term marked `proposed` is waiting for the owner's confirmation.

## What is here

| Path | What it is |
| --- | --- |
| [`docs/glossary-format.md`](docs/glossary-format.md) | The Glossary Format: how a model is written in `GLOSSARY.md` files. |
| [`docs/architecture-format.md`](docs/architecture-format.md) | How architecture is written down: the Module Map, the link from LikeC4, Documents, Decision Records and `clarity.toml`. |
| [`docs/model.md`](docs/model.md) | The Clarity Domain Model: the one form every format is read into, and the Rules applied to it. |
| [`docs/history.md`](docs/history.md) | History: how a model's past is read from Git commits, and kept. |
| [`docs/skills.md`](docs/skills.md) | The Skills: what they are, how they are installed in a repository, and how they are checked. |
| [`docs/ci.md`](docs/ci.md) | How every change is checked, how a release is cut, and Clarity in another repository's CI. |
| [`CHANGELOG.md`](CHANGELOG.md) | What changed in each release, and when the Glossary Format changed. |
| [`docs/checks.md`](docs/checks.md) | Checks: tests of code against the model, and the Port for adding one. |
| [`docs/several-repositories.md`](docs/several-repositories.md) | A proposal, not built: how a model could be kept in several repositories. |
| [`packages/model`](packages/model) | The Clarity Domain Model itself. |
| [`packages/authoring`](packages/authoring) | The Translator for the Glossary Format: its Parser, and a Writer that renames a term. |
| [`packages/architecture`](packages/architecture) | The Module Map, the Architecture Model and how one is read from LikeC4, and the Documents and Decision Records. |
| [`packages/checking`](packages/checking) | The Rules, the Port for Checks and the Checks. |
| [`packages/history`](packages/history) | History: Revisions, Model Changes, Lineages and the History Store. |
| [`packages/viewing`](packages/viewing) | A model read back as sentences and diagrams, shared by every View. |
| [`skills`](skills) | The Skills an agent follows: Migrate, Maintain, Synchronise and Review for the model, Modularise and Draw for the architecture beside it, and one that sets Clarity up. `clarity skills install` puts them in a repository, and the agent then sets Clarity up. |
| [`packages/stewardship`](packages/stewardship) | What the Skills share, the standing instructions for agents, the code that installs both, and the evals that check them. |
| [`apps/cli`](apps/cli) | The `clarity` command line. |
| [`apps/site`](apps/site) | The Geographic Map View for local and exported models. |
| [`scripts/build.ts`](scripts/build.ts) | The build that makes the published package. |
| [`examples/cargo-shipping`](examples/cargo-shipping/README.md) | An example model: cargo shipping, in seven contexts. |
| [`archive/`](archive/README.md) | The five prototypes the format was chosen from, and the assessment that compared them. |

The code is TypeScript, checked with the TypeScript 7 compiler.
Inside this repository nothing is built: Node runs the `.ts` files as they are (Node 22.18 or later), and the site strips the types from what it sends to the browser.
Node will not do that for a file under `node_modules`, so the published package is built: `npm run build` uses rolldown to write `dist/`, with the command line as one JavaScript file and the site's front end as another.
`npm pack` and `npm publish` run the build first, and a test installs the packed package into an empty directory and runs it there.

```
npm run typecheck      # tsc, for the Node code and then the browser code
npm run lint           # oxlint, with its type-aware rules
npm run format         # oxfmt
npm test
npm run build          # dist/, the published package
npm run check          # typecheck, lint, format, test, and Clarity's own model
npm run test:site      # the Site, in a real browser
```

## Checks and releases

Every pull request and every push to `main` runs `npm run check` on Node 22.18 and on the current Node, checks the example model, and opens every page of the Site in a browser.
A release is cut from `main` by a workflow that a person starts: it runs the same checks, publishes to npm and creates the GitHub release.
[`docs/ci.md`](docs/ci.md) says how both work, and gives a workflow that another repository can copy to check its own model on every pull request.
