# The architecture of Clarity

Clarity is one command that reads a team's Domain Model from files, checks it and shows it.
Nothing of it runs on a server that the team does not start.
`index` shows who uses it and `containers` shows what runs, both in [the Architecture Model](architecture/clarity.c4).
[`MODULE-MAP.md`](MODULE-MAP.md) says which Module is built for which Bounded Context.

Four contexts have reasons of their own, beside their Glossaries: [History](packages/history/ARCHITECTURE.md), [Architecture](packages/architecture/ARCHITECTURE.md), [Checking](packages/checking/ARCHITECTURE.md) and [Viewing](packages/viewing/ARCHITECTURE.md).

## The rules the code keeps to

**The files are the source of truth.**
Nothing else in Clarity stores the model.
The one thing it keeps, the History Store, can be thrown away and rebuilt from Git.

**Everything is drawn from one form of the model, and never from the files.**
A Translator reads the files into the Clarity Domain Model, and the Rules, the command line and the Site work on that.
A new way of writing a model therefore needs only a new Translator.
[The Clarity Domain Model](docs/model.md) has the form, and `check-the-model` in [the command line](apps/cli/ARCHITECTURE.c4) shows it being used.

**Domain Modelling leans on nothing, and says what a Translator has to be.**
Authoring supplies the Translator and the command hands it to whatever needs one.
So History reads old Commits through a Translator without naming the Glossary Format, and `domain-parts` in [the command line](apps/cli/ARCHITECTURE.c4) shows a line that no `package.json` has.

**A Writer writes nothing to disk.**
It gives back the new text of each file, and the command or the Site server saves it.
It rewrites only the lines that state what changed, so every other line stays as its author left it.
Writing a whole model out, which would move it from one format to another, is not built.

## Run from source here, and built for everyone else

Nothing is built inside this repository.
Node runs the TypeScript as it is, and the Site server takes the types out of each file as the browser asks for it.
Node will not run TypeScript under `node_modules`, which is where an installed Clarity lies, so the package that is published is built first.
Because the two ways differ, a test packs Clarity, installs it into an empty directory and runs it there.

The built Site carries what it imports, except what draws Mermaid.
That is as large as the rest together, so it is fetched only for a Document that needs it.

## Publishing

`publishing` and `release-a-version`, in [the Architecture Model](architecture/clarity.c4), show the way from this repository to a team.

- A release is started by a person, and publishes only when that person asks it to. Without that it is a rehearsal.
- The job that publishes runs no code from the repository. It stages the file that another job packed.
- npm trusts the workflow to stage a version and not to publish one, so nobody can install it until the owner approves it. No npm token is kept as a secret.
- The tag is created last, so a tag means that the release is complete.

The documentation holds the same Site as `clarity serve` shows, with files in place of a server.
A copy holds the model, the Module Map, the Diagrams and the Documents, and none of the code.

[Checks and releases](docs/ci.md) has the steps.
