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
| The terms of a context | `clarity terms <context>` |
| Everything about one term | `clarity term <name>` |
| Every relation of a context as a sentence | `clarity sentences <context>` |
| The verbs in use | `clarity verbs` |
| What is waiting for a person | `clarity review` |
| The findings about the model | `clarity lint` |
| The findings about the code, where the model asks for a Check | `clarity check` |
| What has changed | `clarity comparison`, `clarity history --changes`, `clarity timeline <name>` |
| The whole model as JSON | `clarity export` |

`clarity help` lists every command. Where Clarity is installed in the repository and not on the `PATH`, the command is `npx --no -- clarity`: use that wherever these Skills write `clarity`. Keep `--no` and `--`: where Clarity is not installed, `npx clarity` fetches an unrelated package of that name, and `--no` stops it; `--` keeps npx from taking Clarity's options, such as `--model`, as its own. If neither runs, stop and tell the person. Do not carry on without it.

### Take a baseline first

Before you change anything, run `clarity lint` and keep what it prints. That is the baseline. An Error or a Warning that is there at the end and was not in the baseline is one you caused.

You have not finished while the model has an Error or a Warning that you caused. Fix what causes it. Never make a finding go away by writing something that is not true, such as a relation made up so that a term is no longer an orphan.

Leave the findings that were there before you, unless the Skill says otherwise. Name them in your report.

### The Confirmation Rule

A Domain Owner is a person who decides what the words of a Bounded Context mean. Clarity keeps no list of them. If the person you are working with has not said that they decide for this context, ask them once, and take their word.

On your own you may only Propose. Every term you add is written with `_Status_: proposed`.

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

The model is a `GLOSSARY-MAP.md` and one `GLOSSARY.md` for each Bounded Context, kept beside that context's code. You change the model by editing those files.

```markdown
### Group heading

**Leg**: One stretch of an **Itinerary** on which the cargo stays aboard a single voyage.
- _Avoid_: Segment, Hop
- _Status_: proposed
- _Renamed from_: Stretch
- _Kind_: value
- _Is a_: **Planned Movement**
- _is sailed on_: exactly one **Voyage** (Voyage Scheduling)
```

- A term is one paragraph, `**Name**: definition`, under a `### Group` heading inside `## Language`. Other terms are named in **bold** in the definition.
- Everything else is a list directly under the term, with no blank line between, one fact to an item.
- The reserved keys are `_Avoid_`, `_Status_` (`proposed`, `accepted`, `deprecated`; none written means accepted), `_Replaced by_`, `_Renamed from_`, `_Kind_` (`entity`, `value`, `event`, `action`, `state`, `role`, `policy`, `concept`), `_Is a_` and `_State of_`.
- Any other key is a verb, and the item is a relation: `- _<verb>_: [quantity] **Target** [(Other Context)]`. The quantity is `exactly one`, `at most one`, `any number of` or `one or more`, and may be left out. The target is spelled as it is defined, in the singular. The other context's name follows in brackets when, and only when, the target is defined there.
- Any other `##` section of a glossary is prose for people and is not read.

That is the format in brief. `clarity format` prints it in full, with the Context Map, its patterns and every finding the format can give. Read it before you write a `GLOSSARY-MAP.md`, or a kind of line you have not written before.

After each edit run `clarity lint`. It gives the file and line of anything it could not read.
<!-- clarity:ground-rules:end -->

## 1. Check that the command runs

Run `clarity help`, and if that is not found, `npx --no -- clarity help`. If neither runs, stop. Tell the person that the Skills need the `clarity` command, that it needs Node 22.18 or later, and that `npm install --save-dev clarity-ddd` installs it in the repository. Do not go on until it runs.

## 2. Look at what is there

Change nothing yet. Find out:

- **A model.** Is there a `GLOSSARY-MAP.md`? Run `clarity lint`: `map-missing` means there is none.
- **A Legacy Glossary.** A glossary, a list of terms or a ubiquitous-language document written before Clarity was used: look in the root, in `docs/`, in the README and beside the code.
- **The files agents read.** Which of `AGENTS.md`, `CLAUDE.md` and the like does the repository have? Does any hold the lines between `<!-- clarity:begin -->` and `<!-- clarity:end -->` already?
- **How `clarity` is run here.** Plainly as `clarity`, as `npx --no -- clarity`, or through something else, such as a script of the repository's own.

Tell the person what you found, in a few lines.

## 3. Give the model a start

Take the first case that fits.

**There is a model already.** Change nothing in it. Report what `clarity lint` and `clarity review` show.

**There is a Legacy Glossary.** Start the migration. Tell the person that `clarity-migrate` brings a Legacy Glossary in one step at a time, then follow that Skill for its first step, the map and the split: it writes the `GLOSSARY-MAP.md` and sorts the entries into Bounded Contexts, and writes no terms. Stop where that step stops, so that the person can change the split before any context is migrated.

**There is neither.** Start an empty model with the person. Ask, one question at a time:

1. What is the domain called, and what is it, in a sentence or two?
2. Which Bounded Contexts does it have, and where is the code of each? A Bounded Context is a part of the domain inside which every word has one meaning. If they are not sure, start with one. More can be added later.

Then write `GLOSSARY-MAP.md` at the root, and one glossary beside each context's code. `clarity format` shows both in full.

```markdown
---
glossary-format: 1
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

If the request already answers both, do not ask again. If it does not, the model's start does not wait on the answer: section 3 is done by now, so finish with section 5, write nothing here, and end your report with the two questions.

To write them:

1. `clarity skills instructions` prints them, between their two marks.
2. Fill them in for this repository. Keep every rule as it is written, and keep the block under thirty lines.
   - **Where the model is.** Give the path of the `GLOSSARY-MAP.md` if it is not at the root, and name the Bounded Contexts if there are only a few. If a migration has just begun, say so, and that `clarity-migrate` takes it further.
   - **How to run the command.** If `clarity` is run some other way here, write the commands that way.
   - **Where the Skills are.** Name the directory they are installed in.
3. Put the block in the file.
   - If the file has the two marks already, replace what is between them and nothing else.
   - If it has not, add the block at the end, after a blank line.
   - If there is no such file, make it with the block alone.
   - Leave every other line of the file exactly as it was.

## 5. Check, commit and report

1. `clarity lint` shows no Error. `clarity contexts` lists what you wrote.
2. If you wrote the Standing Instructions, check that every line outside the two marks is as it was.
3. Commit as the repository's own rules say. Keep the Standing Instructions and the start of the model in separate commits.
4. Report what is now in place and what comes next:
   - a migration that has begun: change the split, or ask for the first context, with `clarity-migrate`;
   - words to add as the work needs them: `clarity-maintain`;
   - a Domain Owner to confirm what is Proposed: `clarity-review`;
   - `clarity serve` shows the model as a local site.
