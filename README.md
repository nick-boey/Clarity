# Clarity

Tooling for Domain-Driven Design when much of the code is written by agents.

A domain model that lives in a repository is only useful if the people who own the domain can read it, question it and correct it.
Glossaries written by agents grow quickly, and without a consistent way to look at them they fill with terms nobody remembers agreeing to.
Clarity's aim is a standard, simple way to store a domain model beside the code, with tooling that lints it and shows it the same way every time: to an agent through a CLI, and to a person through a local site that reloads as the model changes.

**Status: prototypes.**
This repository currently compares five ways of storing the same model on disk.
Nothing here is a specification yet.
Start with the [assessment](docs/assessment.md), which recommends `GLOSSARY.md` files extended with relations as the store, and generated views for everything else.

![The local site showing one term](docs/screenshots/term.png)

## Clarity's own domain model

Clarity describes itself in the format it recommends: [`core/GLOSSARY-MAP.md`](core/GLOSSARY-MAP.md) and a `GLOSSARY.md` for each of its five Bounded Contexts ([Domain Modelling](core/model/GLOSSARY.md), [Authoring](core/authoring/GLOSSARY.md), [History](core/history/GLOSSARY.md), [Checking](core/checking/GLOSSARY.md), [Viewing](core/viewing/GLOSSARY.md)).
A term marked `proposed` is waiting for the owner's confirmation.

```sh
node core/clarity.mjs lint      # or review, sentences, verbs, term <name>, serve
```

The format is specified in [`docs/glossary-format.md`](docs/glossary-format.md).

## What is here

| Path | What it is |
| --- | --- |
| [`docs/assessment.md`](docs/assessment.md) | The comparison of the formats, with a recommendation. |
| [`docs/glossary-format.md`](docs/glossary-format.md) | The Glossary Format: how a model is written in `GLOSSARY.md` files. It is the format the assessment recommended, with the owner's decisions applied. |
| [`docs/model.md`](docs/model.md) | The Clarity Domain Model: the one shape every format is read into, and the generic lint rules. |
| [`example/`](example/README.md) | The example domain every prototype stores: cargo shipping, with deliberate flaws for the linter to find. |
| [`core/`](core/) | What every format shares: normalising and linting the model, the CLI, and the local site. Also the Translator for the Glossary Format, and Clarity's own model. |
| [`prototypes/`](prototypes/CONTRACT.md) | One directory per on-disk format, each with the example model, an adapter and its findings. |

| Prototype | The model is stored as |
| --- | --- |
| [`00-yaml`](prototypes/00-yaml/) | YAML in the shape of the Clarity Domain Model. The baseline, and the canonical copy of the example. |
| [`01-cml`](prototypes/01-cml/) | Context Mapper Language (`.cml`). |
| [`02-glossary-md`](prototypes/02-glossary-md/) | `GLOSSARY.md` files extended with relations. |
| [`03-glossary-mermaid`](prototypes/03-glossary-mermaid/) | `GLOSSARY.md` files for the terms, Mermaid diagrams for the relations. |
| [`04-glossary-likec4`](prototypes/04-glossary-likec4/) | `GLOSSARY.md` files for the terms, a LikeC4 model for the relations. |

## Trying it

Node 22 or later.

```sh
(cd core && npm install)

cd prototypes/02-glossary-md        # or any other prototype
node clarity.mjs lint               # check the model
node clarity.mjs term Itinerary     # everything about one term
node clarity.mjs sentences routing  # every relation as a sentence to confirm or dispute
node clarity.mjs review             # what needs a person
node clarity.mjs serve              # the local site, at http://localhost:4600
```

`04-glossary-likec4` needs its own `npm install` first, because it reads its files through LikeC4.
The others need nothing more; `01-cml` and `03-glossary-mermaid` have optional extra commands that check the model against Context Mapper and Mermaid themselves, described in their READMEs.

Every prototype has the same commands, because each is an adapter in front of the same core:

```
 files on disk            adapter              Clarity Domain Model          views
 (YAML, CML,         ->   load(dir)      ->    docs/model.md     ->   lint · CLI · local site
  GLOSSARY.md, …)         + format lint        + generic lint
```

Edit a file under a prototype's `model/` while `serve` is running and the site updates in place.
