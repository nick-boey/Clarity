---
name: clarity-migrate
description: Migrate every Legacy Glossary of a repository into the Clarity Glossary Format in one pass, so that Clarity can read and check it, without deciding what any word means. Use it when a repository has glossaries, lists of domain terms or ubiquitous-language documents written before Clarity was used, including glossaries already close to the Glossary Format that state no Status. Every term comes in Unreviewed and every context is listed under To review in the map, for the clarity-review Skill to take further. It keeps the owners' words, writes no relationship they did not state, and accepts nothing.
---

# Migrate

Migrate is the Skill of bringing every Legacy Glossary of a repository into the Glossary Format at once, so that Clarity can read and check it, without deciding what any word means.

**Migrate converts; it does not design.** It changes how the words are written, never what they say. It keeps the Legacy Glossary's own split into contexts, its own groups, its own order and its own definitions. Every question of design (whether a word passes the Admission Rule, how the terms relate, which context a word belongs to, what order tells the story) is left for a Domain Owner in a Review.

**Every term comes in Unreviewed**, because nobody who now owns the domain has considered the Legacy Glossary's words. Every context comes in under `## To review` in the map. Migrate never accepts a term, even when asked to accept them all: point the person to the `clarity-review` Skill.

**Migrate is done in one pass**, because nothing in it needs a person's decision. Commit each glossary on its own, so that the change to each can be read apart, and finish them all in the same run.

**Migrate deletes nothing without saying so.** A Markdown file can hold anything: tables, code, notes, links. Every line of every file you touch is still there at the end, unchanged, reformatted or moved, unless it is listed in your report as removed, with the reason. Section 5 checks this against the diff before you finish.

**The mechanical part may be scripted**, and in a large repository it should be: writing the status line under every term, making each `_Avoid_` line a list item, writing each relationship of the map with `->`. A migrate command for the command line is planned to do it ([#47](https://github.com/nick-boey/Clarity/issues/47)); use it once `clarity help` lists one. Until then, a short script of your own is fine, as long as it rewrites only the lines it means to and leaves every other line as it was. With many glossaries, you may give each to a subagent, with this Skill and the glossary's path, and review each one's diff yourself as section 5 says.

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

## 1. Find the Legacy Glossaries

1. Run `clarity lint` and keep it: that is the baseline.
2. Look for files and headings named glossary, terminology, terms, definitions, vocabulary, ubiquitous language, domain language or dictionary, in the root, in `docs/` and beside the code. Look in the README and in any design documents kept in the repository. Ask the person whether there are others outside it.
3. Count the entries of each.
4. A `GLOSSARY.md` that is already listed in a `GLOSSARY-MAP.md`, and whose terms state no Status, is a Legacy Glossary too: nobody has confirmed its words through Clarity. It is migrated like any other, which for it mostly means writing the status line.

## 2. One context to each Legacy Glossary

Take the split the Legacy Glossaries already have, and do not make one of your own.

- A Legacy Glossary kept beside the code of one part of the system is one Bounded Context, and its `GLOSSARY.md` is written beside that code.
- A single Legacy Glossary for the whole repository is one Bounded Context, with its headings as groups, and its `GLOSSARY.md` beside it. Whether it holds several contexts is a question for a Domain Owner. List the signs you saw, such as a word defined twice or with two meanings, in your report.
- A map that already exists keeps the contexts it lists.

## 3. The map

Write `GLOSSARY-MAP.md` at the root of the model, or bring the one there into the format. Read `clarity format` first.

```markdown
---
glossary-format: 3
---

# Name of the domain

One paragraph that says what the domain is. Take it from the Legacy Glossary's own introduction if it has one.

## To review

- [Lending](src/lending/GLOSSARY.md) `lending`
```

- **Every context goes under `## To review`**, none under `## Contexts`. That is what holds back its Design Warnings until a Review has finished with it.
- Give each context a name, an id (lower case, with hyphens) and the path of its glossary. Give a role (`core`, `supporting` or `generic`) only if the person, or the Legacy Glossary, said which it is.
- **A map that is already there**, written in version 1 or 2 of the format: run `clarity upgrade` before anything else. It states version 3, turns each relationship round so that it reads from the context that needs to the one that is needed, takes the patterns out, and writes each glossary's `## From other contexts`. Version 3 has no patterns, so list in your report each pattern the map had, with its line: `shared-kernel`, `partnership` and `unknown` each became `<->`, and `separate-ways` became no relationship. Each of those, and each word that stood where a pattern does and named none, is a question for the Review. Then move every context under `## To review`.
- **Relationships.** Write only those the Legacy Glossary states. A relationship is written from the context that needs to the one that is needed, with what the Legacy Glossary says crosses the boundary as its note: `- **Lending -> Collection**: Copy and Title, which every Loan names.` Where it says each context needs the other, write `<->`. Correct how a line is written so that it reads: `every context` is `every other context`, and a line that names several contexts at one end becomes one line for each. Where two contexts are said to be connected and nothing says which needs which, do not choose: leave the line out, keep the Legacy Glossary's words where they are, and list it in your report as a question for the Review. Write no relationship nobody stated.
- **Summaries.** Where the map's line and the glossary's opening paragraph both describe a context, keep the glossary's paragraph and take the description off the map's line.

## 4. Each glossary

Bring each glossary into the Glossary Format. One commit to a glossary: "Migrate Lending from its legacy glossary".

### Turn each entry into a term

- **Name.** As the owners wrote it.
- **Definition.** The owners' own words. Copy them; do not improve them. You may only: put the names of the context's other terms in **bold**; take out the name of the term from the start of its own definition; and move "also called X" out of the sentence and into `_Avoid_`. A word that only another context defines stays plain, unless the Legacy Glossary itself says it is that context's word ("see Voyage in Scheduling"): whether this context means the other's term is a question for the Review. If a definition is unclear, or says how the software works, keep it and list it in your report.
- **Status.** `- _Status_: unreviewed` on every term, with one exception: a term the Legacy Glossary plainly retires, as "superseded by", "no longer used" or "deprecated in favour of", is `- _Status_: deprecated`, with `- _Replaced by_: **Term**` where it names what replaces it. Never write `accepted` or `proposed`, and never leave the status out.
- **Avoided Words.** The synonyms the Legacy Glossary gives, and the entries that only point at this one ("Borrower: see Member"). Each is a list item, `- _Avoid_: …`, under the term.
- **Kind.** Only where the Legacy Glossary says it. Leave it out otherwise.
- **Relationships.** Only those the Legacy Glossary states as relationships between terms, in a form that can be written as one. Do not read relationships out of definitions: that is design, and a Review proposes them.
- **Outside Terms.** Where a relationship the Legacy Glossary states points at a term of another context, or a definition names one as that context's word, the glossary declares the term under `## From other contexts`. Run `clarity declare` once the glossaries are written: it writes every missing line. Write no note there: a note is a Domain Owner's words.
- **Groups.** The Legacy Glossary's own headings, as `### Group` headings. Where it has none, write the terms under one group named for the context. Text the Legacy Glossary writes under a heading, before its first entry, stays where it is: it is the group's description.
- **Order.** The order the Legacy Glossary has. Do not rearrange it.
- **Everything else** the Legacy Glossary says, such as notes or links to issues, stays as prose in a `##` section of its own after `## Language`. Questions it leaves open go under `## Open questions`, one list item to each, in its own words after a brief title and a colon, with the terms they name in **bold**.

An entry that cannot be written as a term, because it has no definition, goes under a `## Left behind` section at the end of the glossary, with the reason. Leave every other entry in, even one you think fails the Admission Rule: list those in your report, for the Review.

### Check each glossary

Run `clarity lint` after each.

- **Errors:** none may remain.
- **Warnings:** the Warnings about how the files are written, such as `annotation-layout`, `summary-mismatch`, `unqualified-target`, `old-format-version` and `pattern-written`, must all be cleared: migrating is what clears them. An `undeclared-outside-term` or an `unused-outside-term` means a glossary's `## From other contexts` is behind what it uses: run `clarity declare`.
- **Design Warnings** are held back while the context is under review, and `lint` gives one `under-review` Note for the context instead. Leave them. They are the Review's work.
- An `undefined-mention` that is held back means a bold word is not a term. Take the bold off if you put it there.

## 5. Close

1. `clarity lint` on the whole model. No Error, and no Warning that is not in the baseline. Each context has its `under-review` Note.
2. **Review the diff of every file you changed**, against the commit before the migration: `git diff <commit> -- <file>`. Read every removed line, and find where it went: the same words in an added line (reformatted, as `_Avoid_: x` became `- _Avoid_: x`), or the same text elsewhere (moved). A removed line you cannot account for is put back, unless it is one you meant to remove, in which case it goes in your report with the reason. A quick way to see what is left to account for is to list the removed lines whose text does not appear among the added ones. Do this for a subagent's work as for your own.
3. Check that every entry of every Legacy Glossary is accounted for: it is a term, an Avoided Word, or a line under a `## Left behind`.
4. Ask the person what is to happen to a Legacy Glossary that was not itself turned into a `GLOSSARY.md`: removed, or replaced by a line that points at `GLOSSARY-MAP.md`. Do not remove it yourself.
5. `clarity review` counts the Unreviewed terms by context. Suggest the order in which the contexts are reviewed: those other contexts lean on first, and the small ones that can be finished in one sitting.

## Report

- Each context, its glossary, and how many terms came in.
- What was left behind, and why, and any line removed, with the reason. Say that the diff of every file was reviewed.
- The relationships written in the map, each with its note. Each pattern an older map had, with its line. Each pair of contexts the Legacy Glossary says are connected without saying which needs which.
- What you were unsure of: definitions that are unclear or describe the software, entries that may fail the Admission Rule, words that may mean two things, and contexts that may be more than one. Each is a question for the Review.
- What the person can do now: hold a Review of a context with the `clarity-review` Skill. A context leaves `## To review` when it has no Unreviewed term and no Design Warning left, and lint then says so with a `review-finished` Note.
