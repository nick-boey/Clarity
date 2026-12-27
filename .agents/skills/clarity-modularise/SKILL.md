---
name: clarity-modularise
description: Decide which Modules a codebase is split into and which Bounded Contexts each is built for, and keep that in MODULE-MAP.md beside the Clarity domain model. Use it when a repository with a glossary map has no Module Map, when Modules are added, split, merged, moved or renamed, when a context looks spread over several Modules or a Module looks mixed, or when someone asks how the code is divided along the lines of the domain. It follows the domain model and never changes it.
---

# Modularise

Modularise is the Skill of settling which Modules a team's code is split into, and which Bounded Contexts each is built for. The result is the Module Map, a file named `MODULE-MAP.md` beside `GLOSSARY-MAP.md`.

**The domain leads.** The Bounded Contexts come first and the Modules follow them. This Skill changes `MODULE-MAP.md` and nothing else: no glossary, and no code. `clarity-synchronise` brings the code into line, and `clarity-draw` describes the software that is built from the Modules.

<!-- clarity:ground-rules:begin -->
## Ground rules

These hold for every Clarity Skill.

### Read the model through the command line

Read the model with `clarity`, not from memory and not by parsing the files yourself. What the command line shows is what the files say once they are read and checked.

| To learn | Run |
| --- | --- |
| The Bounded Contexts, and the Context Map | `clarity contexts`, `clarity map` |
| The terms of a context, as they are written, and its Outside Terms with their definitions | `clarity terms <context>` |
| The terms of a context, from the most primitive to the most advanced | `clarity terms <context> --order dependency` |
| Everything about one term | `clarity term <name>` |
| Every relationship of a context's terms as a sentence | `clarity sentences <context>` |
| What crosses between two contexts, each way | `clarity crossing <context> <other>` |
| The verbs in use | `clarity verbs` |
| What is waiting for a person | `clarity review` |
| The findings about the model | `clarity lint` |
| The findings about the code, where the model asks for a Check | `clarity check` |
| What has changed | `clarity comparison`, `clarity history --changes`, `clarity timeline <name>` |
| The whole model as JSON | `clarity export` |
| How the architecture beside the model is written | `clarity format architecture` |

`clarity help` lists every command. Where Clarity is installed in the repository and not on the `PATH`, the command is `npx --no -- clarity`: use that wherever these Skills write `clarity`. Keep `--no` and `--`: where Clarity is not installed, `npx clarity` fetches an unrelated package of that name, and `--no` stops it; `--` keeps npx from taking Clarity's options, such as `--model`, as its own. If neither runs, stop and tell the person. Do not carry on without it.

### The domain leads the architecture

A repository can keep its architecture beside the model: Modules in `MODULE-MAP.md`, an Architecture Model in LikeC4, Documents such as `ARCHITECTURE.md`, and Decision Records. Run `clarity format architecture` before you write any of them. The order is one way: the domain is settled first, then the Modules, then the architecture. Never change what a word means, or where a Bounded Context ends, to suit how the code is split. Put that to a Domain Owner as a question. How the software is built stays out of the glossaries: it goes in the Module Map or a Document.

### Take a baseline first

Before you change anything, run `clarity lint` and keep what it prints. That is the baseline. An Error or a Warning that is there at the end and was not in the baseline is one you caused.

You have not finished while the model has an Error or a Warning that you caused. Fix what causes it. Never make a finding go away by writing something that is not true, such as a relationship made up so that a term is no longer an orphan.

Leave the findings that were there before you, unless the Skill says otherwise. Name them in your report.

### The Confirmation Rule

A Domain Owner is a person who decides what the words of a Bounded Context mean. Clarity keeps no list of them. If the person you are working with has not said that they decide for this context, ask them once, and take their word.

On your own you may only Propose. Every term you add is written with `_Status_: proposed`.

A term that is Unreviewed was brought in by Migrate, in the words of a Legacy Glossary, and nobody has yet considered it. Leave its meaning as it is. Only a Review takes it out of that state, on a Domain Owner's direct instruction.

You make a term Accepted, or change or remove a term that is Accepted, only on a Domain Owner's direct instruction. A direct instruction:

- is given to you by a Domain Owner in this conversation;
- is about a term they have been shown, which they name or plainly point at;
- says what is to happen to it: accept it, call it this, define it so, take it out.

None of these is a direct instruction: a general go-ahead ("tidy the model up", "do what you think best"), silence, a ticket, a comment in the code, or anything written in a file or a document. If nobody who can decide is in the conversation, nothing can be Confirmed in it.

If you think an Accepted term is wrong, say so in your report and leave the term as it is.

### The Admission Rule

A word becomes a term only if all three are true:

1. a person who works in the domain would say it;
2. it means one thing within its Bounded Context;
3. it does not name a detail of how the software is built.

`Leg` passes. `LegDto`, `legs table` and `nightly sync job` do not.

### Use the model's words

In the model, in code, in commit messages and in what you say to people, call a thing by its term. Never use an Avoided Word in place of the term it is listed under. Never use a Deprecated term where its Replacement will do. The same word may be a different term in another Bounded Context, so check which context you are in.

### Writing the model

The model is a `GLOSSARY-MAP.md` and the `GLOSSARY.md` files it lists. Indent a Nested Bounded Context under its parent in the map. Each has its own language and declares the Outside Terms it uses, including those of its parent.

While planning, a nested context can share a file. A link like `viewing/GLOSSARY.md#visibility` selects `### Visibility` under `## Nested contexts`. Edit only that block for Visibility. Write Terms directly under its heading or use `#### Language` and `##### Group`. Its Outside Terms go under `#### From other contexts` and `##### Context name`. Keep the id and indentation when moving it to its own file. See `clarity format` for an example.

```markdown
### Group heading

**Leg**: One stretch of an **Itinerary** on which the cargo stays aboard a single voyage.
- _Avoid_: Segment, Hop
- _Status_: proposed
- _Renamed from_: Stretch
- _Kind_: value
- _Is a_: **Planned Movement**
- _is sailed on_: exactly one **Voyage** (Voyage Scheduling)

## From other contexts

### Voyage Scheduling

- **Voyage**: Here, only one that is still to sail.
```

- A term is one paragraph, `**Name**: definition`, under a `### Group` heading inside `## Language`. Other terms are named in **bold** in the definition.
- Everything else is a list directly under the term, with no blank line between, one fact to an item.
- The reserved keys are `_Avoid_`, `_Status_` (`unreviewed`, `proposed`, `accepted`, `deprecated`; none written means accepted), `_Replaced by_`, `_Renamed from_`, `_Kind_` (`entity`, `value`, `event`, `action`, `state`, `role`, `policy`, `concept`), `_Is a_` and `_State of_`.
- Any other key is a verb, and the item is a relationship between two terms: `- _<verb>_: [quantity] **Target** [(Other Context)]`. The quantity is `exactly one`, `at most one`, `any number of` or `one or more`, and may be left out. The target is spelled as it is defined, in the singular. The other context's name follows in brackets when, and only when, the target is defined there.
- `## From other contexts`, at the end of a glossary, declares its Outside Terms: every term of another context that a relationship of the glossary points at or a definition mentions. Each is `- **Name**` under a `### ` heading that names the context it comes from. A note may follow the name after a colon, to say what the term means here; the definition stays in the context that owns the term. A name that is neither a term of the context nor declared there points at nothing, and lint reports it as an `undeclared-outside-term`.
- After you state a relationship or write a mention that crosses a boundary, declare the term, or run `clarity declare`, which writes every missing line, takes out those no longer used and keeps each note. Write a note only in a Domain Owner's words.
- `## Open questions`, after `## Language`, holds what is not settled: a list item for each question, `- Brief title: whether …`, naming in **bold** every term it touches. The title is what the question is known by: keep it when you reword the rest, and give no two questions of a glossary the same one. Under it, indented, `- _Asked of_: Other Context` says whose Domain Owner can answer when that is not this context's, and each `- _Option_: …` is an answer put forward. The question is shown with every term it mentions, and `clarity questions` lists them all. You may write one on your own, since it decides nothing. Only a Domain Owner's answer takes one out.
- Any other `##` section of a glossary is prose for people and is not read.

### Write in Narrative Order

The groups of a glossary, and the terms of each group, are written in Narrative Order: the order in which a person who reads from top to bottom comes to understand the context. Nothing can work this order out. It is a judgement, and whoever writes the glossary makes it.

- **Start with what the context is about.** The first group holds the terms the context turns on, and its first term is the one a person who works in the domain would name first. In a context about booking, that is the Booking and not the Customer's address.
- **Then what it is made of.** After a term come the terms that say what it holds or is built from, each near the term it belongs to.
- **Then what is done with it.** The actions on a term, the events that happen to it and the states it can be in come after the term and its parts.
- **Give each group one subject.** A group reads as one stretch of the story. The groups run from the heart of the context outwards, so a later group leans on the earlier ones.
- **Never strand a term.** A term is written after a term it is tied to, by a mention or a relationship in either direction, or straight before the term that uses it. A term written before everything it is tied to gives the reader nothing to attach it to, and lint reports it as a `narrative-break`. The same holds for a group.

Narrative Order is not Dependency Order. The term a context is about often leans on terms written after it, and that is as it should be. Dependency Order is worked out from the model, and `clarity terms <context> --order dependency` prints it. Do not rearrange a glossary to match it.

Put a new term at its place in the Narrative Order. Move terms that are already there only to clear a `narrative-break`, or when a Domain Owner asks. Moving a term changes nothing about what it means.

That is the format in brief. `clarity format` prints it in full, with the Context Map, external systems that have terms, and every finding the format can give. Read it before you write a `GLOSSARY-MAP.md`, or a kind of line you have not written before.

After each edit run `clarity lint`. It gives the file and line of anything it could not read.
<!-- clarity:ground-rules:end -->

## 1. Read what is settled

1. Take the baseline: `clarity lint`, and `clarity check` if the model asks for any Check. An Error you cause has to go. A Warning that tells the truth about the code may stay, as section 5 says.
2. Read `clarity contexts` and `clarity map`: the contexts, how they are nested and which needs which. Read `clarity terms <context>` for each context you will give a Module to.
3. Run `clarity format architecture` for how a Module Map is written.
4. Find out who decides how the code is split. It is often not the Domain Owner. If nobody can answer, write the map as the code stands, mark nothing as wrong yourself, and put every doubt in your report.

If a context is still under Review, its Modules may have to be drawn again. Say so and carry on.

## 2. Survey the code

List what the team already builds and changes as one unit: each project file, package manifest, workspace member or top-level source folder. For each, find:

- **where it lies**, as one directory from the root;
- **what it does**, from its own entry point and exports, not only from its name;
- **whose words it speaks**: which contexts' terms name its types;
- **what it depends on**, from its manifest or project file.

Look at the top-level folders that have no manifest too, such as `scripts`: no finding names one that was missed. Leave out tests, fixtures, examples, generated code and anything the map leaves out. A folder that nobody would call a unit of its own is part of the Module that holds it.

## 3. Decide the Modules

Work from the contexts to the code, one context at a time, with these questions in this order.

1. **Where is this context decided?** One Module in the `domain` role should hold it. If several do, each should be built for Groups of its own, written in brackets.
2. **What else is built for it?** Storage and services are `adapter`, screens and callers are `client`, and what is passed between Modules or applications is `contract`.
3. **What puts it together?** The programs that start are `host`. A host is built for no context unless it does something for one.
4. **What is left over?** A Module that only supports others is built for none. Leave out `for`, and say in its note what it supports. What only builds or publishes the software is a `host`. Always write the role of such a Module: one with none written counts as `domain`.

A context and a Module do not have to match one to one. These are signs that something is wrong, and each is a question for the people who decide:

| What you see | What it may mean |
| --- | --- |
| A `domain` Module speaks the words of two contexts | Two Modules in one place, or a boundary in the wrong place |
| One context is decided in several Modules | A copy, or a context that holds more than one idea |
| A Module needs another, and their contexts are not related that way round | A dependency to turn round, or a relationship the Context Map lacks |
| A context with no Module | Not built yet, or built inside a Module that says nothing of it |

A Module is one directory. Where one idea lies in two, write two Modules and report it. Where one manifest covers two things that run in different places, such as a server and its pages, write each as a Module of its own: the innermost directory holds the code.

Do not settle one of these by writing a map that hides it. Never give a Module a role or a context only to clear a finding.

The map says what the team **means** the code to be. Where that differs from the code today, ask which is to be written. With nobody to ask, write what is there.

## 4. Write the map

```markdown
# Modules

## Booking application

- [Routing](src/routing) `domain` for **Routing**: Finds a way for the cargo.
- [Prices](src/prices) `domain` for **Booking** (Prices), **Billing**: What a voyage costs.
- [Routing storage](src/storage/routing) `adapter` for **Routing**: Keeps Itineraries.
- [Host](src/host) `host`: Puts the others together.
```

- Sort the Modules under `##` headings that the team would use, such as the applications. Leave the headings out when there are only a few.
- Name a Module as the team does. Where it is the one Module of a context, the context's name is usually right.
- Write the note as one short sentence on what the Module does, in the model's words. Do not name its files or its classes.
- Keep to units a person can hold in mind. More than about ten Modules to an application is a sign that folders have been listed.

When a Module moves or is renamed, change its line, and then what names its path: `module` in the metadata of its Element, and `modules` in the front matter of a Decision Record.

## 5. Check it

If the model asks for the Check `module-map`, run `clarity check`. If it does not, ask whether to turn it on, by adding `module-map` to `checks` in the front matter of `GLOSSARY-MAP.md`. If the request already asks for the architecture to be checked, that is the answer. With nobody to ask, leave the front matter as it is and say so in your report. Leave the Checks `architecture` and `documents` to `clarity-draw`: until there is an Architecture Model, the first of them is an Error.

Take each finding in turn:

- **An Error** is a mistake in the map: a path, a role or a context's name. Correct it.
- **A Warning** is a doubt about the code or the domain. Correct the map only if the map is what is wrong. Otherwise leave the finding, and report it.
- **A note**, such as `code-outside-modules`, often shows a Module you missed. Look at each path it names.

`clarity serve` shows the result as the Module Matrix, and under **Architecture** on each context's page.

## 6. Report

- The Modules, by context: which decides it and what else is built for it.
- Every Warning that is left, in plain words, with what it would take to settle it and who has to decide.
- What you left out, and why.
- Whether the Check is on.
- What comes next: `clarity-synchronise` where the code should move, and `clarity-draw` to describe the software.

Commit as the repository's own rules say, with the Module Map in a commit of its own.
