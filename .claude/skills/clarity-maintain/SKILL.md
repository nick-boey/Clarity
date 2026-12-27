---
name: clarity-maintain
description: Maintain a Clarity domain model while ordinary work happens. Use it when a person asks for a term to be added, renamed, redefined, related or deprecated, and when your own work meets a concept the model has no word for. The model changes first and the code follows.
---

# Maintain

Maintain is the Skill of changing a Domain Model when the people who own the domain change their language: adding a term, redefining or renaming one, relating two, deprecating one.

**The model leads.** A change a person asks for is made to the model first. The code follows, by the `clarity-synchronise` Skill. Only very rarely is the model changed to match what the code already does, and never on your own judgement.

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

## 1. Before you change anything

1. Take the baseline: `clarity lint`.
2. Find the Bounded Context the work belongs to: `clarity contexts`. Check the map for the context's file and any heading fragment. Only the context linked without a fragment supplies that directory's code scope.
3. Check whether the context is under Review: listed under `## To review` in the map, with Unreviewed terms. Leave an Unreviewed term's meaning as it is: the Review settles it with a Domain Owner. A change a Domain Owner asks for to such a context is made as to any other.
4. Read that context: `clarity terms <context>`. Look up each term the work touches with `clarity term <name>`. It shows the definition, the Avoided Words, the relationships in and out, and which definitions mention the term. `clarity terms <context>` ends with the context's Outside Terms: the terms it uses from other contexts, each with the definition its own context gives it.

## 2. Decide which case you are in

**A person asks for a change to the language.** "Call it a Stretch from now on." "A Booking can now have two Customers." Change the model first, as section 3 says. Then carry the change into the code with `clarity-synchronise`, or say plainly in your report that the code still owes it.

**Your work meets a concept the model has no word for.** First check that it really is missing: search `clarity terms` for the idea, not only the word, and check the Avoided Words. If a term already means it, use that term. If none does and the word passes the Admission Rule, Propose a term (section 3, "Add a term"). If it fails the Admission Rule, it is a detail of the software: name it as you would any code, and keep it out of the model.

**Your work adds or moves part of the software.** That changes no language, so it changes no glossary. Where the repository has a `MODULE-MAP.md`, give a new Module its line there and say which contexts it is built for. Then give its Element in the Architecture Model the same path as `module`. Write the reasons in the `ARCHITECTURE.md` beside the glossary, or in a Decision Record that names its contexts in its front matter. `clarity format architecture` shows each. If you cannot say which context a Module is built for, ask. For more than one part, follow `clarity-modularise` and then `clarity-draw`.

**The code and the model disagree.** Do not change the model to match the code. Either the code is behind, which is work for `clarity-synchronise`, or the model is wrong, which is a question for a Domain Owner. Report it and leave the model alone. Change the model to match the code only when a Domain Owner, shown both, tells you directly that the code is right.

**Ordinary work that changes no language.** Use the model's words for everything you name, and change nothing in the model.

## 3. Make the change

Do one change at a time, and run `clarity lint` after each.

### Add a term

1. Test the word against the Admission Rule.
2. Put it in the `GLOSSARY.md` of its context, under the `### Group` it belongs with, at its place in the Narrative Order: after a term it is tied to, or straight before the term that uses it.
3. Write the definition in the words the person used. If you had to choose the words yourself, say so in your report.
4. Write `- _Status_: proposed`. A Domain Owner who gives you a word and its meaning has asked for the term, and has not yet accepted it. Leave the status out only if they say, in so many words, that the term is accepted. Otherwise write it as Proposed, show them the term as written, and ask.
5. Relate it. State each relationship from the new term, so that no Accepted term is changed: `- _belongs to_: exactly one **Itinerary**`. Take the verb from `clarity verbs` where one fits. State only what the person said or the definition says. A term with no relationship and no mention is reported as an `orphan-term`. If you cannot truthfully relate it, ask the person how it stands to the terms around it. If a relationship or the definition names a term of another context, see "Relate two terms" below.
6. List under `_Avoid_` the other words the person said they do not want used for it.

### Rename a term

Do this only on a Domain Owner's direct instruction.

1. See what would change: `clarity rename "Old Name" "New Name" --dry-run`. Add `-c <context>` if more than one context has a term of that name.
2. Make the change: `clarity rename "Old Name" "New Name"`. It changes the name where the term is defined, every relationship that points at it, every mention in bold and every line that declares it as an Outside Term, in every context, and adds `- _Renamed from_: Old Name` to the term. That line is what lets the History follow the term across the rename. Do not put the old name under `_Avoid_` as well.
3. It lists the places where the old name is written in plain words, not bold. Read each, and change those that mean the term. Change nothing else in those definitions.
4. Run `clarity lint`, and fix whatever still uses the old name.
5. Check with `clarity comparison`: it must say the term was renamed, not that one term was removed and another added.

### Redefine a term

Do this only on a Domain Owner's direct instruction, and write their words. Put the names of other terms in **bold**. If the new definition makes one of the term's relationships untrue, show the person the sentence (`clarity sentences <context>`) and ask.

### Relate two terms

Add one list item to the term the relationship starts from. Reuse a verb the model already has (`clarity verbs`). Give a quantity only if the person stated it.

If the target is in another context, the relationship crosses a boundary, and three things must hold. A mention of another context's term in a definition crosses the boundary in the same way.

1. The target's context follows it in brackets: `- _is sailed on_: exactly one **Voyage** (Voyage Scheduling)`.
2. The glossary declares the target as an Outside Term. Run `clarity declare`: it writes the line under `## From other contexts` and keeps every note. Write no note of your own there.
3. The Context Map says that this context needs the other. If it does not, lint reports an `unrelated-mention`: ask a Domain Owner whether this context needs the other's words. Add the relationship to the Context Map only when they say it does, from the context that needs to the one that is needed, with a note of what crosses in their words: `- **Routing -> Voyage Scheduling**: Voyages and their schedules.` Write `<->` only when they say each context needs the other.

A relationship that points at a term of a context that needs this one, and that this one is not said to need, is reported as `relationship-points-downstream`. If the sentence stays true turned round, state it from the other term. If it does not, ask a Domain Owner whether each context needs the other.

`clarity crossing <context> <other>` lists everything that crosses between two contexts, each way. Read it before you change a relationship in the Context Map.

### Deprecate a term

Do this only on a Domain Owner's direct instruction.

1. Keep the term. Add `- _Status_: deprecated`, and `- _Replaced by_: **Other Term**` if something replaces it. If nothing does, ask once; a Deprecated term with no Replacement is reported as a Warning.
2. Run `clarity lint`. A relationship or a definition that still uses the term is reported as `uses-deprecated`. Point each at the Replacement where the sentence stays true. Where it would not stay true, ask.

### Take a term out

Only on a Domain Owner's direct instruction. Prefer deprecating: a Deprecated term still explains older text. If it is to go, remove the term, then every relationship, mention and Outside Term line that lint reports.

## 4. Check your work

1. `clarity lint`. Compare it with the baseline. Nothing new may remain.
2. `clarity comparison --base main` (name the branch your work will join, if it is not `main`). It lists every change to the model since your branch left that one. Read every line. Each must be a change you were asked for, or a term you Proposed. Anything else is an accident: undo it.
3. Read your own words. Check the commit message, the code you named and your report against the Avoided Words of the contexts you touched.

Commit as the repository's own rules say. Keep the change to the model in a commit of its own where you can, so that the History reads cleanly.

## 5. Report

Say, in the model's words:

- what changed in the model, as `clarity comparison` tells it;
- which terms are Proposed and now wait for a Domain Owner, each with its definition;
- what the code still owes, for `clarity-synchronise`;
- anything in the model you think is wrong and left alone;
- the findings that were in the baseline and are still there.
