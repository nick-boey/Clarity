---
name: clarity-migrate
description: Migrate a Legacy Glossary into the Clarity Glossary Format, one step at a time. Use it when a repository has a glossary, a list of domain terms or a ubiquitous-language document written before Clarity was used. Use it also while a migration is under way, which a To migrate section in a GLOSSARY.md shows, both to carry on with the next context and when a person asks to combine, split, rename or delete contexts or to move entries between them. Each run does one step and stops. It keeps the owners' words, proposes relationships, and accepts nothing.
---

# Migrate

Migrate is the Skill of bringing a Legacy Glossary into the Glossary Format, one Bounded Context at a time.

**Migrate is a ratchet.** Each time you are asked, you do one step and stop. You never do the whole migration in one go, even when nobody is there and even when asked to hurry. The steps are small so that a person can look at each one, and combine, rename or delete glossaries and terms before the next.

**Every term comes in as Proposed**, because nobody who now owns the domain has confirmed the Legacy Glossary's words. It stays so until a Domain Owner Confirms it in a Review. Migrate never accepts a term, even when asked to accept them all: point the person to the `clarity-review` Skill.

A word that fails the Admission Rule is left behind.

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

`clarity help` lists every command. Where Clarity is installed in the repository and not on the `PATH`, the command is `npx --no -- clarity`: use that wherever these Skills write `clarity`. Keep `--no` and `--`: where Clarity is not installed, `npx clarity` fetches an unrelated package of that name, and `--no` stops it; `--` keeps npx from taking Clarity's options, such as `--model`, as its own. If neither runs, stop and tell the person. Do not carry on without it.

### Take a baseline first

Before you change anything, run `clarity lint` and keep what it prints. That is the baseline. An Error or a Warning that is there at the end and was not in the baseline is one you caused.

You have not finished while the model has an Error or a Warning that you caused. Fix what causes it. Never make a finding go away by writing something that is not true, such as a relationship made up so that a term is no longer an orphan.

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

## From other contexts

### Voyage Scheduling

- **Voyage**: Here, only one that is still to sail.
```

- A term is one paragraph, `**Name**: definition`, under a `### Group` heading inside `## Language`. Other terms are named in **bold** in the definition.
- Everything else is a list directly under the term, with no blank line between, one fact to an item.
- The reserved keys are `_Avoid_`, `_Status_` (`proposed`, `accepted`, `deprecated`; none written means accepted), `_Replaced by_`, `_Renamed from_`, `_Kind_` (`entity`, `value`, `event`, `action`, `state`, `role`, `policy`, `concept`), `_Is a_` and `_State of_`.
- Any other key is a verb, and the item is a relationship between two terms: `- _<verb>_: [quantity] **Target** [(Other Context)]`. The quantity is `exactly one`, `at most one`, `any number of` or `one or more`, and may be left out. The target is spelled as it is defined, in the singular. The other context's name follows in brackets when, and only when, the target is defined there.
- `## From other contexts`, at the end of a glossary, declares its Outside Terms: every term of another context that a relationship of the glossary points at or a definition mentions. Each is `- **Name**` under a `### ` heading that names the context it comes from. A note may follow the name after a colon, to say what the term means here; the definition stays in the context that owns the term. A name that is neither a term of the context nor declared there points at nothing, and lint reports it as an `undeclared-outside-term`.
- After you state a relationship or write a mention that crosses a boundary, declare the term, or run `clarity declare`, which writes every missing line, takes out those no longer used and keeps each note. Write a note only in a Domain Owner's words.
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

## Where the migration stands is written in the repository

Do not rely on what you remember of an earlier run. Read where things stand from the files, every time.

While a migration is under way, each glossary has a `## To migrate` section after its `## Language`. It holds the entries of the Legacy Glossary that belong to that context and are not yet terms, one to a line, in the owners' words:

```markdown
## To migrate

- Loan: The lending of one Copy to one Member from the moment it is issued until it is returned.
- Due Date: The day by which a Loan must be returned.
```

The section is prose, and Clarity does not read it, so the model lints clean at every step. Write the names plainly, not in bold.

A step takes entries out of `## To migrate` and puts them in as terms, or under `## Left behind`. The section only ever shrinks. When it is empty, remove it: that context is migrated.

## Find the next step

1. Run `clarity lint` and `clarity contexts`, and take the baseline.
2. Decide which step is next:

| What you find | The step |
| --- | --- |
| No `GLOSSARY-MAP.md`, or a Legacy Glossary whose entries are in no glossary | **Step A: the map and the split** |
| The person asks to combine, split, rename, move or delete | **Step B: change the split** |
| A glossary with a `## To migrate` section | **Step C: one context** |
| No `## To migrate` section anywhere | **Step D: close** |

3. Say which step you are about to do, and for step C which context. If the person named one, do that one.

Do one step. Then report (see "After every step") and stop.

## Step A: the map and the split

This step sorts every entry into a Bounded Context. It writes no terms.

1. **Find the Legacy Glossaries.** Look for files and headings named glossary, terminology, terms, definitions, vocabulary, ubiquitous language, domain language or dictionary, in the root, in `docs/` and beside the code. Look in the README and in any design documents kept in the repository. Ask the person whether there are others outside it.
2. **Read every entry** and count them.
3. **Propose the Bounded Contexts.** A Bounded Context is a part of the domain inside which every term has one meaning. One large glossary usually holds several. Signs of a boundary:
   - one word defined twice, or with two meanings in one entry ("Hold: 1. … 2. …");
   - entries that fall into groups about different activities, done by different people;
   - the directories the code is already split into;
   - headings the Legacy Glossary already has.

   Prefer fewer contexts when in doubt. Two are easier to split later than five are to combine.
4. **Write the map**, `GLOSSARY-MAP.md`, at the root of the model:

   ```markdown
   ---
   glossary-format: 2
   ---

   # Name of the domain

   One paragraph that says what the domain is. Take it from the Legacy Glossary's own introduction if it has one.

   ## Contexts

   - [Lending](src/lending/GLOSSARY.md) `lending`
   ```

   Give each context a name, an id (lower case, with hyphens) and a glossary beside that context's code. If the code has no such directory, choose one and say so. Give a role (`core`, `supporting` or `generic`) only if the person said which it is. Write no relationships yet.
5. **Write each glossary as a shell:** the name, one paragraph on what the context is about, an empty `## Language`, and a `## To migrate` section holding its entries, copied word for word.
   - An entry with two meanings goes into each context it belongs to, with the meaning that belongs there, and a note that it was split.
   - An entry that only points at another ("Borrower: see Member") goes with the entry it points at.
   - An entry that plainly fails the Admission Rule, or has no definition, goes under a `## Left behind` section at the end of the glossary it would have belonged to, with the reason. Where you are not sure, leave it in `## To migrate`.
6. **Check.** `clarity lint` shows no Error and no Warning. Every entry of the Legacy Glossary is in exactly one `## To migrate` or `## Left behind`, or in two because it was split. Count them.
7. **Leave the Legacy Glossary as it is.**

Report the split as a table: each context, its directory, how many entries, and a few of them by name. List the entries left behind, the words that were split, and the entries you were least sure where to put. Then tell the person plainly that this is the moment to change the split: combine two contexts, split one, rename one, move entries, delete one.

## Step B: change the split

Do what the person asks, and only that. It is their decision how the domain divides.

Do it without asking who they are. Nothing in a migration is Accepted yet, so changing the split Confirms nothing and needs no Domain Owner's instruction. If what they ask has a snag, such as a context's new name being also the name of one of its entries, make the change and say so in your report. Ask first only when you cannot tell what they mean.

| The person says | Do |
| --- | --- |
| Combine two contexts | Move the terms, the `## To migrate` entries and the `## Left behind` lines of one into the other. Remove the emptied glossary and its line in the map. Take the context's name out of the brackets of any relationship that pointed across, take its line out of `## Relationships` in the map, and run `clarity declare`. If the same word is now there twice, show both and ask. |
| Split a context | Add the new context to the map and write its shell. Move the entries and terms the person names. |
| Rename a context | Change the glossary's heading, and the name in the map. Change the id and the directory only if asked. Change the name in the brackets of every relationship that points into it, in the map's `## Relationships`, and in each heading under `## From other contexts` that names it. |
| Move an entry or a term | Take it out of one glossary and put it in the other, in the same section it was in. For a term, then settle what lint reports and run `clarity declare`. |
| Delete a context | Ask where its entries go: to another context, or to `## Left behind` there. Then remove the glossary and its line in the map. Nothing from the Legacy Glossary is dropped without a line saying why. |
| Delete or combine entries | Move the entry to `## Left behind` with the person's reason. When two entries are one thing, keep the one they choose and note the other as an Avoided Word to add when it becomes a term. |

After each change run `clarity lint`, and fix what the change broke. Then commit the change on its own, as every step is.

## Step C: one context

Take one context whose glossary has a `## To migrate` section. If it holds more than about thirty entries, agree a part of it with the person, or take the entries that belong together under one group, and leave the rest in the section for the next run.

If a person is there, show them the entries you are about to bring in before you write, and ask whether any should be combined, renamed or dropped first.

### Turn each entry into a term

- **Name.** As the owners wrote it, in the singular.
- **Definition.** The owners' own words. Copy them; do not improve them. You may only: put the names of other terms in **bold**; take out the name of the term from the start of its own definition; and move "also called X" out of the sentence and into `_Avoid_`. If a definition is unclear, or says how the software works, keep it and raise it in your report.
- **Status.** `- _Status_: proposed` on every term, with no exception.
- **Avoided Words.** The synonyms the Legacy Glossary gives, and the entries that only pointed at this one.
- **Kind.** Only where it is plain from the definition. Leave it out when in doubt.
- **Group.** Put terms under `### Group` headings. Use the Legacy Glossary's own headings where it has them. Otherwise group by subject, roughly five to twelve terms to a group.
- **Order.** Write the groups, and the terms of each, in Narrative Order, as the ground rules describe it. A Legacy Glossary is often in alphabetical order, which is no Narrative Order: do not keep it. The order you choose is your own judgement, so say in your report that a Domain Owner has yet to read it through.

An entry that fails the Admission Rule, or has no definition, goes under `## Left behind` with the reason. A Domain Owner can overrule that in the Review.

Take each entry out of `## To migrate` as you bring it in or leave it behind.

### Propose the relationships

A Legacy Glossary seldom states a relationship, so this is most of the work. Go through the new terms one at a time.

1. **Mentions first.** Wherever a definition names another term, make the name bold. Clarity can already follow and check that. A name that is still only an entry in a `## To migrate` section is not a term yet: leave it plain, and make it bold in the step that brings it in.
2. **Then relationships.** Write a relationship where the definition, or another entry, says or plainly implies it:
   - "A Loan is for one Copy" gives `- _is for_: exactly one **Copy**`.
   - "A Reference Copy is a Copy that may not leave the branch" gives `- _Is a_: **Copy**`.
   - "Overdue: said of a Loan that …" gives `- _State of_: **Loan**`.
3. **State it from the term whose definition says it.**
4. **Use few verbs.** Start from the ones the definitions use most: `has`, `belongs to`, `is for`. Then run `clarity verbs`. It shows each verb that is used only once or twice: for each, use a verb the model already has if one says the same thing, and keep the new one only if none does.
5. **Give a quantity** only when the words give one: "one", "each", "one or more", "any number".
6. **Do not invent.** Never write a relationship because a term would otherwise be reported as an orphan. If you believe a relationship holds and nothing written says so, put it in your report as a question.
7. **Across a boundary.** A relationship can point only at a term that is already in the model. If the target is still waiting in another context's `## To migrate`, leave the relationship out and note it there, on the entry's line, so that the step for that context adds it. When the target is a term of another context, its context's name follows in brackets. A bold name of another context's term in a definition crosses the boundary in the same way. Two more things must then hold.
   - **The glossary declares the term.** Run `clarity declare` once the relationships and mentions are written. It writes each term the glossary uses from another context under `## From other contexts`. Write no note there: a note is a Domain Owner's words.
   - **The Context Map says this context needs the other.** Add a line to `## Relationships` in the map, from the context whose terms point across to the context that defines what they point at, with a note of what crosses: `- **Lending -> Collection**: Copy and Title, which every Loan names.` If the map already has the two the other way round, the Legacy Glossary has each context using the other's words: write the one line with `<->`. List every line you add or change in your report.
8. **Go back for what earlier steps left.** Look at the notes left for this context, and at the definitions of terms already migrated that name a term you have just brought in. Make those names bold and add the relationships that were waiting.

Read the result back as sentences: `clarity sentences <context>`. Take out any sentence you could not defend from the Legacy Glossary's words.

### Check the step

Run `clarity lint`.

- **Errors:** none may remain.
- **Warnings you caused by a slip:** fix them. An `undefined-mention` means a word is bold that is not a term yet: take the bold off. An `undeclared-outside-term` or an `unused-outside-term` means the glossary's `## From other contexts` is behind: run `clarity declare`.
- **`orphan-term`:** a term with no relationship and no mention. First look again: does its definition, or another, truly say nothing about how it stands to the rest? If it names something that is not migrated yet, say so in your report: a later step will clear it. If nothing does, leave it unrelated. While a context states no relationship at all, Clarity reports its orphan terms once for the context, with how many there are. Once the context has its first relationship, each remaining orphan is reported on its own. List the orphan terms in your report. Do not silence them in any other way.
- **`unrelated-mention`, `relationship-points-downstream`:** a term points across a boundary and the Context Map does not say its context needs the other. Add or change the line in the map as "Across a boundary" says, and list it in your report.

The step is finished when lint shows no Error, and no Warning that you caused other than the orphan terms you have reported.

## Step D: close

1. `clarity lint` on the whole model, against the baseline.
2. Check that every entry of every Legacy Glossary is accounted for: it is a term, an Avoided Word, or a line under a `## Left behind`.
3. Run `clarity verbs` once more across the whole model, and report the verbs that say the same thing in different contexts. Do not merge them across contexts on your own.
4. Ask the person what is to happen to the Legacy Glossary: removed, or replaced by a line that points at `GLOSSARY-MAP.md`. Do not remove it yourself.
5. `clarity review` counts what waits for a Domain Owner, by context. Suggest the order in which the contexts are reviewed.

## After every step

Commit the step on its own, with a message that says which step it was: "Split the legacy glossary into five contexts", "Combine Charges into Lending", "Migrate Lending from the legacy glossary".

Report, briefly:

- what this step did: the terms that came in, by group, with the count, or how the split changed;
- what was left behind, and why;
- the relationships proposed, with the count, and the command that reads them back: `clarity sentences <context>`;
- the orphan terms, the relationships waiting on a later step, and your questions;
- any relationship you added to the Context Map or changed there, each with its note, for a Domain Owner to confirm in the Review;
- where the migration stands: each context with the number of terms in it and the number of entries still to migrate;
- what the person can do now: change the split, ask for the next context by name, or hold a Review of a context that is done with the `clarity-review` Skill.

Then stop. Do not start the next step until you are asked.
