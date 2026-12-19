---
glossary-format: 2
---

# Clarity

Clarity keeps a team's domain model beside its code, in a form that people and agents can both read, question and correct. A model is written in files, translated into one common form, checked, and shown back as views. It is split into seven Bounded Contexts covering what a model is, how it is written, how it has changed, how it is checked, how it is shown, how people explore it, and who decides what its words mean.

## Contexts

- [Domain Modelling](packages/model/GLOSSARY.md) `model` (core)
- [Authoring](packages/authoring/GLOSSARY.md) `authoring` (supporting)
- [History](packages/history/GLOSSARY.md) `history` (supporting)
- [Checking](packages/checking/GLOSSARY.md) `checking` (core)
- [Viewing](packages/viewing/GLOSSARY.md) `viewing` (core)
- [Exploration](apps/site/GLOSSARY.md) `exploration` (core)
- [Stewardship](packages/stewardship/GLOSSARY.md) `stewardship` (core)

## External systems

- **Git** `git` — The version control system that a model's files are kept in. Its commits are the only record of how a model has changed.
- **Codebase** `codebase` — The source code that is supposed to speak a domain model's language, in whatever programming languages it is written.
- **Linter** `linter` — A tool that already checks a codebase and can be given further rules to enforce.

## Relationships

- **Authoring -> Domain Modelling**: The Clarity Domain Model, which every Translator must produce exactly as Domain Modelling defines it, and the Port a Translator plugs into.
- **Checking -> Domain Modelling**: The Clarity Domain Model that every Rule is applied to, and the Avoided Words and Deprecated Terms that a Check looks for.
- **Viewing -> Domain Modelling**: The Clarity Domain Model in one published form, from which every View is drawn.
- **Authoring -> Checking**: Findings, which Authoring delivers as Feedback at the Source Location of what each is about.
- **Viewing -> Checking**: Findings, which a View shows beside the Term each is about and gathers into the Review Queue.
- **History -> Domain Modelling**: The Clarity Domain Model, which every Revision is, and the Terms and Term Relationships that a Model Change is about.
- **History -> Authoring**: The Translator, which reads the files of each commit into a Revision.
- **Viewing -> History**: Lineages and their Model Changes, which a View shows as a Timeline, and Revision Comparisons.
- **Exploration -> Domain Modelling**: Bounded Contexts, Groups, Terms and Term Relationships give the Model Map its regions and paths.
- **Exploration -> Viewing**: The Geographic Map View presents the Review Queue, the Neighbourhood of a selected Term and its Timeline.
- **Exploration -> Checking**: Findings identify the terms and contexts that need attention.
- **Exploration -> History**: Model Changes supply the highlights and dated events for a selection.
- **Stewardship -> Domain Modelling**: Terms and their Status, which a Domain Owner Confirms and an Agent may only Propose.
- **Stewardship -> Authoring**: The Glossary Format, which every Skill writes in, and the Legacy Glossaries that Migrate brings into it.
- **Stewardship -> Checking**: Findings, which a Skill must clear before it has finished.
- **Stewardship -> Viewing**: The command line and the JSON View, through which a Skill reads the model, and the Review Queue and Sentences that a Review works through.
- **Stewardship -> History**: Who Confirmed a Term, and when.
- **Codebase -> Stewardship**: The language of the Domain Model, which Synchronise carries into the code.
- **History -> Git**: Commits, each of which is read as one Revision. They are the only source of truth for the History.
- **Checking -> Codebase**: The names used in code, which a Check Adapter turns from one programming language's conventions into plain words.
- **Checking -> Linter**: The form of rule a Linter accepts, which a Check Adapter writes its rules in.

## Left out

- `archive/` — The prototypes that the Glossary Format was chosen from, each with a copy of the example model in its own format.
