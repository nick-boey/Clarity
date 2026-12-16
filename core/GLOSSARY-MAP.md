# Clarity

Clarity keeps a team's domain model beside its code, in a form that people and agents can both read, question and correct. A model is written in files, translated into one common form, checked, and shown back as views. It is split into four Bounded Contexts along the lines where Clarity is meant to be extended: what a model is, how it is written, how it is checked and how it is shown.

## Contexts

- [Domain Modelling](model/GLOSSARY.md) `model` (core)
- [Authoring](authoring/GLOSSARY.md) `authoring` (supporting)
- [Checking](checking/GLOSSARY.md) `checking` (core)
- [Viewing](viewing/GLOSSARY.md) `viewing` (core)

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
- **Git → Domain Modelling** (conformist): Commits, each of which is read as one Revision.
- **Codebase → Checking** (anticorruption-layer): The names used in code, which a Check Adapter turns from one programming language's conventions into plain words.
- **Linter → Checking** (conformist): The form of rule a Linter accepts, which a Check Adapter writes its rules in.
