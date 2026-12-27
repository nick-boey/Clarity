---
name: clarity-review
description: Review one Bounded Context of a Clarity domain model with a Domain Owner. Use it when a Domain Owner wants to confirm or correct a context, to take a context listed under To review through its Unreviewed terms and held-back Design Warnings after a migration, or when Proposed terms and findings have built up. It asks one question at a time, starting with what most needs a person, records each decision in the glossary, and moves a context out of To review when it is done.
---

# Review

Review is the Skill of taking a Domain Owner through one Bounded Context in an Interview: first what is waiting for a decision, then the sentences of the context. Each decision is written into the glossary as it is given.

**Review is where the model is designed.** Migrate brings words in as they were written, Unreviewed, and decides nothing. Review decides: whether each word passes the Admission Rule, what it means, how it relates to the others, and in what order the context tells its story.

**A context under Review** is one listed under `## To review` in the map. Its Design Warnings are held back from `clarity lint`, which gives one `under-review` Note for it instead. `clarity review <context>` lists them, with its Unreviewed terms. Sitting by sitting, the Review works through both. When none of either is left, lint gives a `review-finished` Note, and the context moves to `## Contexts` (section 5).

**A Review needs a Domain Owner in the conversation.** If there is none, do not hold one. Print what a Review would cover (section 2) and stop.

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

## 1. Set up

1. Ask which Bounded Context to review, if it was not said. One context to a sitting.
2. Ask who is deciding. Write down the names of the Domain Owners present: the record of the sitting names them.
3. Take the baseline: `clarity lint`. Check that nothing in the model is changed and not yet committed: `clarity comparison`. If something is, ask the person whether to commit it first, so that the Review's changes stand apart.
4. Find the last Review of this context. Each Review ends by marking the commit with a tag named `reviewed/<context id>/<date>`. List them with `git tag --list "reviewed/<context id>/*" --sort=-creatordate`; the first is the last Review. If there is none, ask the Domain Owner for a commit or a date to start from. If they have none, this is the first Review and everything is new.

## 2. Draw up the agenda

Gather the items for this context only, in this order. Each item appears once, under the first heading it fits.

1. **Errors and Warnings.** From `clarity lint`, those whose file is this context's glossary, and those about a relationship of this context in the Context Map, such as a term that points at a context the map does not say this one needs. For a context under Review, add the Design Warnings held back for it, from `clarity review <context>`.
2. **Unreviewed and Proposed terms.** From `clarity review <context>`. Take the Unreviewed terms a group at a time, in the order they are written.
3. **What has changed since the last Review.** From `clarity comparison <tag>` (or the commit the owner named): terms added, renamed, redefined or moved, relationships added, removed or reworded.
4. **Open Questions.** From `clarity questions <context>`: those the context holds, and those another context asks of it. Leave one whose answer is not this owner's to give.
5. **Deprecated terms, and names shared with another context.** From `clarity review`.
6. **What crosses the boundary.** From `clarity terms <context>`, the context's Outside Terms: each term it uses from another context, with the definition its own context gives it and what this context says of it. From `clarity map`, each relationship of this context in the Context Map, with its note and the count of what crosses.
7. **The sentences.** From `clarity sentences <context>`: the relationships nobody has changed, to be read through if time allows.
8. **The Narrative Order.** From `clarity terms <context>`: the groups and the terms of each, by name only, in the order they are written. It is one item, and it comes last because the answers before it may add, move or take out terms.

Keep the sitting short enough to finish. Tell the owner how many items there are under each heading. If headings 1 to 5 hold more than about twenty items, agree with the owner which part to do now, a group of terms at a time, and leave the rest for the next sitting. Headings 5 to 7 are done only when the others are finished, and may be left for another day.

## 3. Ask one question at a time

Put one item to the owner, wait for the answer, record it (section 4), then go on. Do not put a list of questions in one message.

Show the model's own words, not a summary of them. Ask something that can be answered with yes, no, or a correction.

- **A Proposed term.** Show the name, the definition as written, its Avoided Words and its relationships as sentences. "Accept it as it stands, reword it, or take it out?"
- **An Unreviewed term.** Show it as for a Proposed term. Nobody has considered it yet, so ask first whether it is a word the people who work here use, and whether it means one thing here; then whether the definition is right. Where its definition names another term, or plainly implies a relationship ("A Loan is for one Copy"), propose the relationship as a sentence and ask: "Is this true? A Loan is for exactly one Copy." Write a relationship only when the owner says it is. If it points at a term of another context, run `clarity declare` afterwards.
- **A finding.** Say what it reports in plain words, show the term it is about, and offer the ways it could be settled. "Dwell Time is related to nothing. Is it still a word you use? If so, what does it belong to?"
- **A change.** Show before and after. "Leg now reads: … It used to read: … Is the new wording right?"
- **An Outside Term.** Show the name, the context it comes from, the definition that context gives it, and the sentences and definitions of this context that use it. Show what this context says of it, if it says anything. "Voyage comes from Voyage Scheduling, where it reads: … Is that the word you mean here? Does it mean anything narrower here?" The Outside Terms of one context may be put together, a handful at a time.
- **A relationship in the Context Map.** Show the line and its note, then what crosses, from `clarity crossing <context> <other>`: the relationships as sentences and the mentions, each way. "The map says Routing needs Voyage Scheduling, for: … Is that still what Routing takes from it?"
- **The Narrative Order.** Show the groups and their terms by name, in the order written. "Read from top to bottom, is this the order in which you would explain the context to someone new? What would you move?"
- **A sentence.** Read it as `clarity sentences` gives it. "Is this true? A Leg is sailed on exactly one Voyage." The sentences of one term may be put together, a handful at a time.

While you ask:

- Do not argue for the wording that is there, least of all if you wrote it. If the owner hesitates, ask what they would say instead.
- Write the owner's words, not a tidier version of them. Read back what you wrote.
- "I don't know", "ask someone else" and "not now" are answers. Record them as open and move on.
- If an answer shows that a word means two things, or belongs to another context, record that as open. Splitting a context is not done in the middle of a Review.

## 4. Record each answer as it is given

Change the glossary straight after each answer, then run `clarity lint`.

| The owner says | Do |
| --- | --- |
| Accept it | Remove the `- _Status_: proposed` or `- _Status_: unreviewed` line. |
| Reword it | Write their words. Read the new definition back. Remove the status line only if they then accept it; an Unreviewed term they reword and do not yet accept becomes `proposed`. |
| It is not a word we use | Take it out, or move it under `## Left behind` with their reason if they want it kept in view. |
| Call it something else | `clarity rename "Old Name" "New Name"`. It changes the name everywhere the model uses it and notes the old one. Then check the plain-word uses it lists. |
| Take it out | Remove the term, then every relationship, mention and Outside Term line that lint reports. |
| It is no longer used | Add `- _Status_: deprecated`, and `- _Replaced by_: **Term**` if they name one. |
| What an Outside Term means here | Write their words as a note after its name under `## From other contexts`: `- **Voyage**: Here, only one that is still to sail.` Take the note out if they say it means nothing narrower here. The definition itself belongs to the other context: if they say it is wrong, record that as open for that context's Domain Owner. If they say the word means something else here, it is a term of this context: add it in their words, or record it as open. |
| What crosses a boundary | Write their words as the note of the relationship in the Context Map. If they say which context needs which, write the line from the context that needs to the one that is needed: `- **Routing -> Voyage Scheduling**: Voyages and their schedules.` Write `<->` only if they say each needs the other. If they say the two are not connected, take the line out, then settle each relationship and mention that lint reports. |
| That sentence is false | Remove the relationship, or change its verb, quantity or target as they say. |
| Move this term, or this group | Move it where they say, with every line that belongs to it. Change nothing else about it. |
| Something is missing | Add the term or relationship in their words. If it names a term of another context, run `clarity declare`. A term they dictate and accept in the same breath needs no status line; otherwise it is Proposed. |
| Open | Change nothing. Add a line to the `## Open questions` section at the end of the glossary: `- Brief title: the question`, with every term it touches in **bold**. If another context's Domain Owner must answer, add `- _Asked of_: Other Context` indented under it, and name the person in the question if the owner does. Create the section if it is not there. |

A term becomes Accepted only when the Domain Owner says so about that term. "They all look fine" covers the terms they have been shown in this sitting and no others. Never accept the rest of a context in bulk.

When a Domain Owner settles an open question, write their answer into the model and take the question out in the same commit. The History then shows, for every term the question mentions, when it was asked and when it was settled. Say in the commit message what the answer was.

## 5. Close the sitting

Stop when the agenda agreed for this sitting is done, or when the owner has had enough.

1. `clarity lint`. Nothing new against the baseline may remain. A Warning the owner chose to leave is recorded under `## Open questions`.
2. `clarity comparison` lists what the sitting changed. Read it to the owner as the outcome: accepted, reworded, renamed, taken out, deprecated, and left open. Correct anything they say is not what they decided.
3. If the context is under Review and lint now gives its `review-finished` Note, show the owner that no Unreviewed term and no Design Warning is left, and ask whether it is finished. If they say so, move its line from `## To review` to `## Contexts` in the map. From then on its Warnings are shown like any other context's.
4. Commit the glossary, with a message that names the context and the Domain Owners: "Review Routing with Ana Lima". The History then shows when each term was accepted, and the message shows who decided.
5. Mark the commit: `git tag -a "reviewed/<context id>/<date>" -m "Reviewed with <names>"`, with the date as `YYYY-MM-DD`. Push the tag when you push the commit, if pushing is yours to do.

## 6. Report

- What was decided, as read back in section 5.
- What is still Unreviewed or Proposed, and what was left open.
- For a context under Review: how many Unreviewed terms and Design Warnings are left, or that it has moved to `## Contexts`.
- What was not reached, for the next sitting.
- What the code now owes: every rename, removal and deprecation is work for `clarity-synchronise`.
