---
glossary-format: 3
checks: module-map, architecture, documents
---

# Clarity

Clarity keeps a team's domain model beside its code, in a form that people and agents can both read, question and correct. A model is written in files, translated into one common form, checked, and shown back as views. It is split into seven top-level Bounded Contexts covering what a model is, how it is written, how it has changed, what software is built from it, how it is checked, how people view and explore it, and who decides what its words mean.

## Contexts

- [Domain Modelling](packages/model/GLOSSARY.md) `model` (core)
- [Authoring](packages/authoring/GLOSSARY.md) `authoring` (supporting)
- [History](packages/history/GLOSSARY.md) `history` (supporting)
- [Architecture](packages/architecture/GLOSSARY.md) `architecture` (supporting)
- [Checking](packages/checking/GLOSSARY.md) `checking` (core)
- [Viewing](packages/viewing/GLOSSARY.md) `viewing` (core)
  - [Map Geography](packages/viewing/geography/GLOSSARY.md) `geography` (core)
  - [Visibility](packages/viewing/visibility/GLOSSARY.md) `visibility` (core)
- [Stewardship](packages/stewardship/GLOSSARY.md) `stewardship` (core)

## External systems

- **Git** `git` — The version control system that a model's files are kept in. Its commits are the only record of how a model has changed.
- **Codebase** `codebase` — The source code that is supposed to speak a domain model's language, in whatever programming languages it is written.
- **Linter** `linter` — A tool that already checks a codebase and can be given further rules to enforce.

## Relationships

- **Authoring -> Domain Modelling**: The Domain Model that the Glossary Format records.
- **Architecture -> Domain Modelling**: The Bounded Contexts and Groups that a Module is built for.
- **Checking -> Architecture**: The Module Map and the Architecture Model, which a Check compares with the code and with each other.
- **Checking -> Domain Modelling**: The Domain Model that every Rule is applied to, and the Avoided Words and Deprecated Terms that a Check looks for.
- **Viewing <-> Map Geography**: The Geographic Map View shows boundaries and Crossings, whose positions are fixed on the map.
- **Map Geography -> Domain Modelling**: The Bounded Contexts and Groups that shape the terrain and the dependencies that meet at a Crossing.
- **Viewing <-> Visibility**: The Model Map has a Level of Detail. Visibility Rules govern what the reader sees for a Selection.
- **Visibility -> Map Geography**: A Fold gathers the Crossings that still lead outside the folded region.
- **Viewing -> Domain Modelling**: The Domain Model a View shows. Its Bounded Contexts, Groups, Terms and Term Relationships give the Model Map its regions and paths.
- **Authoring -> Checking**: Findings, which Authoring delivers as Feedback at the Source Location of what each is about.
- **Checking -> Authoring**: The Clarity Domain Model format that Rules read.
- **Viewing -> Authoring**: The Clarity Domain Model format that Views read.
- **Viewing -> Architecture**: The Module Map and the Diagrams that a View shows for a Selection.
- **Viewing -> Checking**: Findings, which identify Terms and Bounded Contexts that need attention. A View shows them beside the Terms and gathers them into the Review Queue.
- **History -> Domain Modelling**: The Domain Model as it stood at a Commit, and the Terms and Term Relationships that a Model Change is about.
- **History -> Authoring**: The Translator, which reads the files of each commit into a Revision.
- **Viewing -> History**: Lineages, Model Changes and Revision Comparisons. A View shows changes in a Timeline and as highlights for a Selection.
- **Stewardship -> Domain Modelling**: Terms and their Status, which a Domain Owner Confirms and an Agent may only Propose.
- **Stewardship -> Authoring**: The Glossary Format, which every Skill writes in, and the Legacy Glossaries that Migrate brings into it.
- **Stewardship -> Checking**: Findings, which a Skill must clear before it has finished.
- **Stewardship -> Viewing**: The command line and the JSON View, through which a Skill reads the model, and the Review Queue and Sentences that a Review works through.
- **Stewardship -> History**: Who Confirmed a Term, and when.
- **Codebase -> Stewardship**: The language of the Domain Model, which Synchronise carries into the code.
- **History -> Git**: Commits, each of which is read as one Revision. They are the only source of truth for the History.
- **Checking -> Codebase**: The names in code that a Check compares with the Terms of its Bounded Context.
- **Checking -> Linter**: The form a Linter accepts when it carries out a Check.

## Left out

- `archive/` — The prototypes that the Glossary Format was chosen from, each with a copy of the example model in its own format.
