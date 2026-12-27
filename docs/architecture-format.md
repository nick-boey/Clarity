# How architecture is written down

Clarity reads a repository's architecture from files the team keeps beside the code, and shows it with the domain it is built for.
This page says which files those are, how each is written and how they are tied together.
All of them are optional, and each works without the ones below it.

| File | What it says | How strict |
| --- | --- | --- |
| `GLOSSARY-MAP.md`, `GLOSSARY.md` | What the words of the domain mean. | [The Glossary Format](glossary-format.md) |
| `MODULE-MAP.md` | Which Modules the code is split into, and which Bounded Contexts each is built for. | The form below |
| `*.c4` | What the software is made of, how its parts use each other and where they run. | [LikeC4](https://likec4.dev), with one line that names a Module |
| `ARCHITECTURE.md` and other Documents | Why it is so. | Free prose |
| Decision Records | What was decided, and when. | Free prose, with optional front matter |
| `clarity.toml` | Where the Documents and Decision Records lie. | The settings below |

It is designed from the top of that table to the bottom.
Settle the domain first, then the Modules, then the architecture.
Each file names things from the ones above it, and no glossary names a Module, an Element or a Document.

## MODULE-MAP.md

The Module Map lies beside `GLOSSARY-MAP.md`.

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
A Module with no `for` is built for no context. Give one that only builds or publishes the software the role `host`.
Where one Module lies inside another, the innermost holds the code.

| Module Role | What it does |
| --- | --- |
| `domain` | Decides what is true. This is the role when none is written. |
| `contract` | Says what is passed between Modules or applications. |
| `adapter` | Connects a domain to storage, a service or a device. |
| `client` | Shows a domain to people, or calls it. |
| `host` | Puts the others together and runs them. |

## The Architecture Model

Clarity reads an Architecture Model written in [LikeC4](https://likec4.dev), and the repository supplies LikeC4 itself: a `likec4.config.json` beside `GLOSSARY-MAP.md`, and the package `likec4` installed there, in a directory just below or in one above.
Clarity takes only the data from LikeC4. It lays out and draws every Diagram itself.

### The Module an Element is built from

An Element names its Modules by their paths in the Module Map, as `module` in its metadata:

```likec4
routing = component "Routing" {
    metadata {
        module "src/routing"
    }
}

shop = container "Shop" {
    metadata {
        module ["src/orders", "src/prices"]
    }
}
```

This is the only tie between a drawing and the domain.
An Element is for the contexts that its own Modules, and those of the Elements in it, are built for.
Nobody writes those contexts down a second time, and Clarity does not guess them from names.

### The Level of an Element

A tag or a kind named `person`, `system`, `container` or `component` gives an Element its Level.
A shape of `person` does too.
An Element with none of these is a grouping, and what holds it is asked instead.

### Diagrams

| In LikeC4 | On the Site |
| --- | --- |
| `view` | Structure Diagram |
| `dynamic view` | Sequence Diagram |
| `deployment view` | Deployment Diagram |

## ARCHITECTURE.md

`ARCHITECTURE.md` holds what a drawing cannot: the reasons, the rules the code keeps to and what was given up.
It has no form of its own, and Clarity does not report one that is missing.
Where it lies says what it is about:

- **Beside a `GLOSSARY.md`**, it is about that Bounded Context and the software built for it.
- **Beside `GLOSSARY-MAP.md`**, it is about the whole, and so about no one context.
- **At the path of a Module**, it is about that Module. `clarity.toml` has to include it, unless a glossary lies there too.

Leave the parts and the connections to the Architecture Model, and name the Diagram instead.
Where a Document links to a `.c4` file, the Site turns the id of a Diagram in code, such as `` `shop-parts` ``, into a link to that Diagram.

A link from one Markdown file to another opens the other on the Site.
A code block marked `mermaid` is drawn as a picture, by [Pele](https://pele.run). One that cannot be drawn is shown as text, with the reason.
Use Mermaid for a sketch that explains the prose. Clarity does not read it as part of the Architecture Model, so nothing in it is tied to a context.

## Decision Records

A Decision Record is a Markdown file for one decision.
Its front matter can say what it is about:

```markdown
---
status: accepted
contexts: [routing, booking]
modules: [src/routing]
---

# Keep each Itinerary as one document
```

| Key | Value |
| --- | --- |
| `status` | A word such as `proposed`, `accepted` or `superseded`. The Site sets back a Decision Record that is superseded, deprecated or rejected. |
| `contexts` | The ids or the names of the contexts it is about. |
| `modules` | The paths of its Modules, as the Module Map has them. |

A Decision Record is tied to a context when its front matter names that context, or when a Document about that context links to it.

## clarity.toml

`clarity.toml` lies beside `GLOSSARY-MAP.md` and says where the Documents and Decision Records are.
Everything in it has a default, so write only what differs.
These are the defaults:

```toml
[documents]
include = ["*.md"]
exclude = ["AGENTS.md", "CLAUDE.md"]
whole = ["ARCHITECTURE.md"]

[decisions]
include = ["docs/adr/*.md", "docs/adrs/*.md", "docs/decisions/*.md", "doc/adr/*.md"]
exclude = ["README.md", "index.md", "template.md"]
link-by = ["front-matter", "documents"]
mentions = ["ADR {number}", "ADR-{number}"]
contexts = "contexts"
modules = "modules"
status = "status"
```

One context can have patterns of its own, under its id.
Each list it gives replaces the general one:

```toml
[documents.contexts.routing]
include = ["*.md", "docs/**/*.md"]
```

### Patterns

The patterns under `documents` start from the directory of each `GLOSSARY.md`, and those under `decisions` from the root.
`whole` picks the Documents about the whole repository, and starts from the root too: `whole = ["ARCHITECTURE.md", "docs/*.md"]`.

| Pattern | Picks |
| --- | --- |
| `*.md` | Files in the directory itself |
| `docs/*.md` | Files in its `docs` directory |
| `docs/**/*.md` | Files in `docs`, at any depth |
| `**/ARCHITECTURE.md` | Every `ARCHITECTURE.md` at or below the directory |
| `{README,TESTING}.md` | Either name |
| `../ARCHITECTURE.md` | A file in the directory above |
| `/docs/routing/*.md` | Files from the root of the repository |

- Only Markdown files count. The glossaries, the two maps and the Decision Records are never listed as Documents.
- A pattern under `exclude` with no `/` in it holds for a file of that name wherever it lies.
- A file at or below a nested context's own glossary is about that context, and not the one around it.
- `node_modules`, a directory whose name begins with a dot, and a path the map leaves out are not entered.
- In a shared Glossary, only the context linked without a fragment has a directory to start from. Tie Decision Records to the others by front matter.

### Tying Decision Records to contexts

| `link-by` | Ties a Decision Record to |
| --- | --- |
| `front-matter` | The contexts its front matter names |
| `documents` | The contexts of every Document that links to it |
| `location` | The context whose directory it lies in, for teams that keep Decision Records beside the code |

`contexts`, `modules` and `status` are the names of the front matter keys, for a repository that already uses others.
`mentions` are the ways prose names a Decision Record.
`{number}` is the number its file name starts with, as in `0012-one-itinerary.md`.
The Site makes such a mention a link, unless two files have that number.

## Where the Site shows it

- **A context's page** has an **Architecture** tab, with the Modules built for the context and the Diagrams that show them, and a **Documents** tab.
- **Architecture** has the Module Matrix and every Diagram, across all the contexts.
- **Documents** has every Document and Decision Record, those tied to no context included.

An exported Site holds the Module Map, the Diagrams and every Document listed on the Documents page, with their pictures. It names types in the code, and holds none of the code itself. A link to a Markdown file that is not listed is left as plain text.

## Checking it

Ask for the Checks in the front matter of `GLOSSARY-MAP.md`, and run `clarity check`:

```markdown
---
glossary-format: 3
checks: module-map, architecture, documents
---
```

[Checks](checks.md) lists what each one reports.
