<!-- clarity:begin -->
## The domain model

This repository keeps its domain model beside its code, with Clarity. The model leads: the code follows it.

- **Where it is.** `GLOSSARY-MAP.md`, at the root, lists seven top-level Bounded Contexts: Domain Modelling, Authoring, History, Architecture, Checking, Viewing and Stewardship. Each has a `GLOSSARY.md` beside its code in `packages/`, and its words apply down to the next Glossary. Map Geography and Visibility are nested within Viewing and declare the Outside Terms they use. Viewing's Glossary also supplies the language for `apps/site/`.
- **How to read it.** Through the command line, not by opening the files or from memory. In this repository the command is run from source, as `npm run clarity --`: `npm run clarity -- terms <context>` lists a context's terms, `npm run clarity -- term <name>` tells everything about one, and `npm run clarity -- lint` gives the findings. Wherever a Skill writes `clarity`, run it that way.
- **Before you name anything** (a type, a function, a field, a file, a heading), look the word up with `npm run clarity -- term <name>`. Use the model's word for the thing.
- **Never use an Avoided Word** in place of its term, in code, comments, commit messages or conversation. Do not use a Deprecated term where its Replacement will do.
- **The Admission Rule.** A word becomes a term only if a person who works in the domain would say it, it means one thing within its Bounded Context, and it does not name a detail of how the software is built.
- **The Confirmation Rule.** Only a Domain Owner settles what a word means. On your own you may add a term only as `_Status_: proposed`. You accept a term, or change one that is accepted, only when a Domain Owner tells you to directly, about that term.

Follow a Skill for work on the model or the architecture beside it. They are installed in `.agents/skills/` and `.claude/skills/`, from the Skills written in `skills/`.

| When | Skill |
| --- | --- |
| The work needs a word the model lacks, or a person asks for a term to be added, renamed, redefined, related or deprecated | `clarity-maintain` |
| The model has changed and the code must follow, or the code uses words the model does not | `clarity-synchronise` |
| Modules were added, moved, split or merged, or someone asks how the code is divided along the lines of the domain | `clarity-modularise` |
| Someone asks for a diagram of the architecture, of a flow or of where things run, or the software has changed and the diagrams must follow | `clarity-draw` |
| A Domain Owner wants to go through a context and confirm or correct it | `clarity-review` |
| The repository has a glossary that is not yet in the Glossary Format | `clarity-migrate` |

Do not finish any work on the model while `npm run clarity -- lint` shows an Error or a Warning that the work caused.
<!-- clarity:end -->
