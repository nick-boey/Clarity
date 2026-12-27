---
name: clarity-setup
description: Set Clarity up in a repository. Use it once the clarity command and the Clarity Skills are installed, when a repository is to start keeping its domain model with Clarity, and again later to bring its standing instructions up to date. It checks that the command runs, writes the standing instructions for agents into the repository's own file if the person wants them, and then starts the model, by beginning the migration of a Legacy Glossary or by starting an empty model with the person.
---

# Set up

Set up is the Skill of making a Repository ready to keep its Domain Model with Clarity. It does three things, in order: it checks that the command runs, it gives the model a start, and it writes the Standing Instructions if the person wants them.

It adds no terms of its own. Terms come from the people who own the domain, through `clarity-migrate` and `clarity-maintain`. Do not read the code to make a model from it: the model leads.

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

## 1. Check that the command runs

Run `clarity help`, and if that is not found, `npx --no -- clarity help`. If neither runs, stop. Tell the person that the Skills need the `clarity` command, that it needs Node 22.18 or later, and that `npm install --save-dev clarity-ddd` installs it in the repository. Do not go on until it runs.

## 2. Look at what is there

Change nothing yet. Find out:

- **A model.** Is there a `GLOSSARY-MAP.md`? Run `clarity lint`: `map-missing` means there is none.
- **A Legacy Glossary.** A glossary, a list of terms or a ubiquitous-language document written before Clarity was used: look in the root, in `docs/`, in the README and beside the code.
- **The files agents read.** Which of `AGENTS.md`, `CLAUDE.md` and the like does the repository have? Does any hold the lines between `<!-- clarity:begin -->` and `<!-- clarity:end -->` already?
- **What is written about the architecture.** Is there a `MODULE-MAP.md`, a `likec4.config.json`, or an `ARCHITECTURE.md` beside the code? Where are the Decision Records, often called ADRs, kept?
- **How `clarity` is run here.** Plainly as `clarity`, as `npx --no -- clarity`, or through something else, such as a script of the repository's own.

Tell the person what you found, in a few lines.

## 3. Give the model a start

Take the first case that fits.

**There is a model already.** Change nothing in it. Report what `clarity lint` and `clarity review` show.

**There is a Legacy Glossary.** Migrate it. Tell the person that `clarity-migrate` brings every Legacy Glossary into the Glossary Format in one pass, deciding nothing about what the words mean: every term comes in Unreviewed, and every context is listed under `## To review` for a Domain Owner to go through with `clarity-review`. Then follow that Skill.

**There is neither.** Start an empty model with the person. Ask, one question at a time:

1. What is the domain called, and what is it, in a sentence or two?
2. Which Bounded Contexts does it have, and where is the code of each? A Bounded Context is a part of the domain inside which every word has one meaning. If they are not sure, start with one. More can be added later.

Then write `GLOSSARY-MAP.md` at the root and glossaries beside the code. A nested context without a folder can share its parent’s file under `## Nested contexts`. `clarity format` shows both in full.

```markdown
---
glossary-format: 3
---

# Name of the domain

The person's sentence or two.

## Contexts

- [Lending](src/lending/GLOSSARY.md) `lending`
```

```markdown
# Lending

One paragraph, in the person's words, on what this context is about.

## Language
```

Write no terms, no relationships and no role for a context, unless the person gives them. If nobody is there to answer, do not make a model up: report that the model is waiting for a person, and leave it out.

## 4. Write the Standing Instructions, if the person wants them

The Standing Instructions are the few rules every agent reads at the start of every session, before it follows any Skill: where the model is and how to read it, to use its words, the Admission Rule and the Confirmation Rule, and which Skill to reach for. Without them an agent that is not following a Skill does not know the model is there.

They go in a file the repository already gives its agents, or a new one. That file is the person's, so ask before you write:

1. Do they want the Standing Instructions?
2. In which file? `AGENTS.md` is read by most agents. Claude Code reads `CLAUDE.md` and not `AGENTS.md`. They may want one, both, or another file.

If the request already answers both, do not ask again. If it does not, the model's start does not wait on the answer: section 3 is done by now, so go on to section 5, write nothing here, and end your report with the two questions.

To write them:

1. `clarity skills instructions` prints them, between their two marks.
2. Fill them in for this repository. Keep every rule as it is written, and keep the block under thirty lines.
   - **Where the model is.** Give the path of the `GLOSSARY-MAP.md` if it is not at the root, and name the Bounded Contexts if there are only a few. If contexts are still under Review after a migration, say so, and that `clarity-review` takes each one through.
   - **How to run the command.** If `clarity` is run some other way here, write the commands that way.
   - **Where the Skills are.** Name the directory they are installed in.
3. Put the block in the file.
   - If the file has the two marks already, replace what is between them and nothing else.
   - If it has not, add the block at the end, after a blank line.
   - If there is no such file, make it with the block alone.
   - Leave every other line of the file exactly as it was.

## 5. Say where the Documents are, if Clarity would not find them

`clarity serve` shows the Markdown files beside each `GLOSSARY.md`, and the Decision Records in `docs/adr`. If section 2 found them there, or found none, write nothing. If they lie elsewhere, or the front matter of the Decision Records uses other keys, show the person a `clarity.toml` that finds them, and write it beside `GLOSSARY-MAP.md` if they agree. `clarity format architecture` lists every setting. Write only what differs from the defaults.

Do not start a Module Map or an Architecture Model here. Say in your report that `clarity-modularise` and `clarity-draw` can follow once the contexts are settled.

## 6. Check, commit and report

1. `clarity lint` shows no Error. `clarity contexts` lists what you wrote.
2. If you wrote the Standing Instructions, check that every line outside the two marks is as it was.
3. Commit as the repository's own rules say. Keep the Standing Instructions and the start of the model in separate commits.
4. Report what is now in place and what comes next:
   - contexts under Review after a migration: go through them one at a time with a Domain Owner, with `clarity-review`;
   - words to add as the work needs them: `clarity-maintain`;
   - a Domain Owner to confirm what is Unreviewed or Proposed: `clarity-review`;
   - `clarity serve` shows the model as a local site.
