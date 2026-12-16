---
name: clarity-setup
description: Set Clarity up in a repository. Use it once, when a repository is to start keeping its domain model with Clarity, or when the Clarity Skills are installed and the repository has no standing instructions for agents or no GLOSSARY-MAP.md yet. It checks that the clarity command runs, installs the standing instructions, and either starts an empty model with the person or hands over to clarity-migrate.
---

# Set up

Set up is the Skill of making a Repository ready to keep its Domain Model with Clarity: the command runs, every agent is told the model is there, and the model has a place to start.

It adds no terms. Terms come from the people who own the domain, through `clarity-migrate` and `clarity-maintain`. Do not read the code to make a model from it: the model leads.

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
| The findings | `clarity lint` |
| What has changed | `clarity compare`, `clarity history --changes`, `clarity timeline <name>` |
| The whole model as JSON | `clarity export` |

`clarity help` lists every command. If `clarity` is not found, stop and tell the person. Do not carry on without it.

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

After each edit run `clarity lint`. It gives the file and line of anything it could not read.
<!-- clarity:ground-rules:end -->

## 1. Check that the command runs

Run `clarity help`. If `clarity` is not found, stop. Tell the person that the Skills need the `clarity` command, that it needs Node 22.18 or later, and that Clarity's README says how to get it. Do not go on until it runs.

## 2. Look at what is there

Change nothing yet. Find out:

- **A model.** Is there a `GLOSSARY-MAP.md`? Run `clarity lint`: `map-missing` means there is none.
- **A Legacy Glossary.** A glossary, a list of terms or a ubiquitous-language document written before Clarity was used: look in the root, in `docs/`, in the README and beside the code.
- **The standing instructions.** Does `AGENTS.md` or `CLAUDE.md` have the lines between `<!-- clarity:begin -->` and `<!-- clarity:end -->`?
- **The Skills.** Are they in `.agents/skills/` or `.claude/skills/`, and were they put there by `clarity skills install` or by another tool?

Tell the person what you found, in a few lines.

## 3. Install the standing instructions

The standing instructions are the few rules every agent reads at the start of every session: where the model is, to use its words, who may confirm a term, and which Skill to reach for.

- If the Skills were put in by another tool, run `clarity skills install --instructions-only`, so that two tools do not look after the same files.
- Otherwise run `clarity skills install`. It puts the Skills in `.agents/skills/` and `.claude/skills/` as well, and brings them up to date if they are there.

Either way the instructions go into `AGENTS.md`, which is made if it is not there. Only the lines between the two marks are written.

Claude Code reads `CLAUDE.md` and not `AGENTS.md`. If the repository has a `CLAUDE.md`, or the person works with Claude Code, ask whether the instructions should go there as well. If they say yes, add `--claude-md` to the command. Do not write to `CLAUDE.md` without asking.

Say which files were changed.

## 4. Give the model a place to start

Take the first case that fits.

**There is a model already.** Change nothing in it. Report what `clarity lint` and `clarity review` show.

**There is a Legacy Glossary.** Do not write a map. Tell the person that `clarity-migrate` brings it in, one step at a time, and that its first step writes the map and sorts the entries into Bounded Contexts. Stop there, unless they ask you to go on.

**There is neither.** Start an empty model with the person. Ask, one question at a time:

1. What is the domain called, and what is it, in a sentence or two?
2. Which Bounded Contexts does it have, and where is the code of each? A Bounded Context is a part of the domain inside which every word has one meaning. If they are not sure, start with one. More can be added later.

Then write `GLOSSARY-MAP.md` at the root, and one glossary beside each context's code:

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

## 5. Check, commit and report

1. `clarity lint` shows no Error. `clarity contexts` lists what you wrote.
2. Commit as the repository's own rules say: the standing instructions, the Skills if they were installed, and the map and glossaries if you wrote them.
3. Report what is now in place and what comes next:
   - a Legacy Glossary to bring in: `clarity-migrate`;
   - words to add as the work needs them: `clarity-maintain`;
   - a Domain Owner to confirm what is Proposed: `clarity-review`;
   - `clarity serve` shows the model as a local site.
