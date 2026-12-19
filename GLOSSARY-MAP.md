---
glossary-format: 1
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

- **Domain Modelling → Authoring** (conformist): The Clarity Domain Model, which every Translator must produce exactly as Domain Modelling defines it, and the Port a Translator plugs into.
- **Domain Modelling → Checking** (customer-supplier): The Clarity Domain Model that every Rule is applied to, and the Avoided Words and Deprecated Terms that a Check looks for.
- **Domain Modelling → Viewing** (published-language): The Clarity Domain Model in one published form, from which every View is drawn.
- **Checking → Authoring** (customer-supplier): Findings, which Authoring delivers as Feedback at the Source Location of what each is about.
- **Checking → Viewing** (customer-supplier): Findings, which a View shows beside the Term each is about and gathers into the Review Queue.
- **Domain Modelling → History** (customer-supplier): The Clarity Domain Model, which every Revision is, and the Terms and Term Relationships that a Model Change is about.
- **Authoring → History** (customer-supplier): The Translator, which reads the files of each commit into a Revision.
- **History → Viewing** (customer-supplier): Lineages and their Model Changes, which a View shows as a Timeline, and Revision Comparisons.
- **Domain Modelling → Exploration** (published-language): Bounded Contexts, Groups, Terms and Term Relationships give the Model Map its regions and paths.
- **Viewing → Exploration** (customer-supplier): The Geographic Map View presents the Review Queue, the Neighbourhood of a selected Term and its Timeline.
- **Checking → Exploration** (customer-supplier): Findings identify the terms and contexts that need attention.
- **History → Exploration** (customer-supplier): Model Changes supply the highlights and dated events for a selection.
- **Domain Modelling → Stewardship** (customer-supplier): Terms and their Status, which a Domain Owner Confirms and an Agent may only Propose.
- **Authoring → Stewardship** (customer-supplier): The Glossary Format, which every Skill writes in, and the Legacy Glossaries that Migrate brings into it.
- **Checking → Stewardship** (customer-supplier): Findings, which a Skill must clear before it has finished.
- **Viewing → Stewardship** (open-host-service): The command line and the JSON View, through which a Skill reads the model, and the Review Queue and Sentences that a Review works through.
- **History → Stewardship** (customer-supplier): Who Confirmed a Term, and when.
- **Stewardship → Codebase** (conformist): The language of the Domain Model, which Synchronise carries into the code.
- **Git → History** (conformist): Commits, each of which is read as one Revision. They are the only source of truth for the History.
- **Codebase → Checking** (anticorruption-layer): The names used in code, which a Check Adapter turns from one programming language's conventions into plain words.
- **Linter → Checking** (conformist): The form of rule a Linter accepts, which a Check Adapter writes its rules in.

## Left out

- `archive/` — The prototypes that the Glossary Format was chosen from, each with a copy of the example model in its own format.
