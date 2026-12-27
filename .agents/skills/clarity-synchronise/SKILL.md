---
name: clarity-synchronise
description: Synchronise code with a Clarity domain model. Use it after the model has changed (a term renamed, deprecated or added, a relationship changed), or when asked to bring a context's code into line with its glossary. It changes the code, refactorings included, and never the model.
---

# Synchronise

Synchronise is the Skill of bringing the code into line with the Domain Model. You read the model, find where the code says something else, and change the code so that it speaks the model's language.

**Synchronise changes the code and never the model.** If the code shows that the model is wrong, you stop on that point and report it. That is a Domain Owner's question.

`clarity check` runs the Checks a model asks for. The first of them finds Avoided Words and Deprecated terms in the names the code uses. It is a start and not the whole job: it runs only where the map's front matter turns it on, and it does not read comments, text shown to people or documents, former names, or relationships. Use it where it is on, and search the code yourself for the rest.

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

## 1. Choose the scope

Work on one Bounded Context at a time. Use `clarity contexts` and the links in `GLOSSARY-MAP.md`. A directory belongs to its nearest enclosing Glossary. A nested context linked by a heading fragment has no directory of its own yet. Use the scope of the task to identify its code. If the person named no context, start with the one whose model changed most recently (`clarity history`).

Take the baseline: `clarity lint`. Note the state of the code too: run the repository's build and tests before you change anything, and keep the result.

## 2. Find what the model changed

Find the point at which the code was last in line with the model, and read what the model has changed since.

- The person names a commit, a tag or a date: `clarity comparison <commit>`.
- The model was changed on this branch and the code has not followed yet: `clarity comparison --base main`.
- Nobody knows: read `clarity history --changes` back as far as it helps, then check the whole scope against the model as it stands now (section 3 does that anyway).

For a term that was renamed, `clarity timeline "<name>"` shows every name it has had.

## 3. List the words, and search for every one

Build the list from `clarity export`, for the context you are working on. Each term gives:

| In the model | Look in the code for | It should be |
| --- | --- | --- |
| `avoid` | each Avoided Word | the term |
| `status: deprecated` with `replacedBy` | the Deprecated term's name | the Replacement |
| `renamedFrom` | each former name | the term's name now |

If the model asks for a Check, run `clarity check` first and take its findings for this scope as the start of your list. If it asks for none, do not turn one on yourself: the map is part of the model, and Synchronise does not change it. Say in your report that a Check could be turned on.

Write the list down as a table before you search, one row to a word: the word, the term it should be, the number of matches, and what you did about them. Fill it in as you go. It goes in your report. A word with no number against it has not been checked.

Search the scope for each word on its own, without regard to case, so that it is found inside longer names: `trip` finds `tripDuration`, and `assign` finds `assignItinerary`. For a word of several parts, search every form code writes it in. For `Planned Route`: `PlannedRoute`, `plannedRoute`, `planned_route`, `planned-route`, `PLANNED_ROUTE`, `plannedroute`, and the plurals. Search names of files and directories, comments, tests, messages shown to people, and documents inside the scope, as well as the code.

Judge each match by its meaning, not its spelling:

- It is a use of the Avoided Word when the word stands for the term, or for something of the term. If Trip is avoided for Itinerary, `tripDuration` is the duration of an Itinerary, and becomes `itineraryDuration`.
- An Avoided Word is avoided **in place of its term**. `path` meaning a place on disk is not `Path` meaning an Itinerary. Leave it.
- The same word can be a different term in another Bounded Context. Only this context's words apply inside this scope.
- A name that comes from outside (a library, a file format, a protocol, another team's interface) is not yours to change. Leave it and say so.
- If you cannot tell, do not guess. List the match as a question.

Then check the relationships. Write a second table from `clarity sentences <context>`, one row to a sentence: the sentence, where the code holds the same two things, and whether the code agrees. Look at each quantity ("exactly one" in the model, a list in the code), each direction, and each "is a kind of". A sentence with nothing written against it has not been checked. Note also any relationship the code has and the model does not.

Where the repository has a `MODULE-MAP.md`, check the shape of the code too:

- Each Module the map builds for this context still lies at the path it gives, and new code for the context lies in one of them.
- A domain Module holds one context, and a context, or each of its Groups, is decided in one Module. If the model asks for the Check `module-map`, take its findings. Otherwise compare them by hand.
- Where there is an Architecture Model, the Element for each of those Modules names the Module's path as `module` in its metadata.
- The `ARCHITECTURE.md` beside the glossary, and the Decision Records about the context, say why the code has its shape. Read them before you plan to change it. Do not undo a decision without asking.

Last, look for domain words the code uses that the model has no term for and no Avoided Word for. List them. Do not add them to the model: that is `clarity-maintain`.

## 4. Write the plan

Write every finding down before you change anything: where it is (file and line), what the code says, what the model says, and what you will do.

Sort the findings into steps small enough for a person to review one at a time:

1. One term to a step: every use of one old word, across the scope, in one change.
2. Names first, structure after. A rename that changes no behaviour comes before a refactoring that makes a relationship true.
3. Each step leaves the build and the tests passing.

Moving code from one Module to another, or splitting a Module, is a step of its own and is marked as below: the people who own the code decide how it is split.

Mark any step that changes what others depend on: a public interface, a stored field or column, a message or file format, a URL, a configuration key. Renaming these can break things outside the scope. Do not make such a change silently. If a person is there, show them the plan and ask about the marked steps. If not, do the unmarked steps and report the marked ones as owed.

## 5. Carry it out

For each step:

1. Make the change, with the tools the language gives for a safe rename where it has them.
2. Run the build and the tests. If one fails, fix the step or undo it. Never weaken a test to get past it.
3. Search again for the old word. The step is done when nothing is left but the matches you decided to leave.
4. If the step moved or renamed a Module, bring what names it into line in the same step: its line in `MODULE-MAP.md`, `module` in the metadata of its Element, `modules` in the front matter of a Decision Record, and the Document that explains it. Leave the text of a Decision Record as it is: it records what was decided at the time. Where the step changed how the software is put together, and not only its names, `clarity-draw` brings the Diagrams into line.
5. Commit the step on its own, with a message in the model's words: "Rename Stop to Port Call in Voyage Scheduling".

## 6. Stop and report when the code shows the model is wrong

Synchronise changes names and structure. It does not change what the software does for the people who use it. Stop on a finding, and leave both the code and the model as they are, when:

- bringing the code into line would change behaviour that works and that someone relies on;
- the code needs a distinction the model does not make, such as two things the model calls by one term;
- a word the model avoids turns out to mean something different in the code from the term it is listed under;
- a Deprecated term has no Replacement and the code still needs the concept;
- two parts of the model ask the code for opposite things.

Write the finding as a question a Domain Owner can answer: the term, what the model says (quote `clarity term`), what the code does (file and line), and what would have to be decided. Then carry on with the other steps. One open question does not stop the rest.

## 7. Check your work

1. Search the scope once more for every word on your list. Nothing may be left except the matches you listed as left on purpose.
2. The build and the tests pass, as they did before you started. Where the model asks for a Check, `clarity check` reports nothing in the scope that you have not listed as left on purpose.
3. `clarity comparison` shows no change to the model that is not committed, and no commit of yours touches a `GLOSSARY.md` or the `GLOSSARY-MAP.md`. `clarity lint` matches the baseline.

## 8. Report

- What was changed, step by step, in the model's words.
- The table of words, with the number of matches for each, and the table of sentences.
- What was left on purpose, and why.
- The steps marked as changing what others depend on, if they were not done.
- Every question for a Domain Owner from section 6.
- The domain words the code uses that the model lacks.
