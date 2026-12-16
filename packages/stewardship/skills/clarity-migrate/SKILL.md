---
name: clarity-migrate
description: Migrate a Legacy Glossary into the Clarity Glossary Format. Use it when a repository has a glossary, a list of domain terms or a ubiquitous-language document written before Clarity was used, and it is to become a GLOSSARY-MAP.md and one GLOSSARY.md per Bounded Context. It works one context at a time, keeps the owners' words, proposes relations, and accepts nothing.
---

# Migrate

Migrate is the Skill of bringing a Legacy Glossary into the Glossary Format, one Bounded Context at a time.

A Legacy Glossary was written before Clarity was used, and nobody who now owns the domain has confirmed its words. So **every term comes in as Proposed**, and stays so until a Domain Owner Confirms it in a Review. Migrate never accepts a term, even when asked to accept them all: point the person to the `clarity-review` Skill.

A word that fails the Admission Rule is left behind.

<!-- clarity:ground-rules -->

## The stages

| Stage | What it does | Ends with |
| --- | --- | --- |
| 1. Survey | Finds the Legacy Glossaries and proposes the Bounded Contexts. Changes nothing. | A proposal the person agrees or corrects. |
| 2. One context | Writes one glossary, with its terms and their relations, and lists it in the map. | A commit, a report, and a stop for review. |
| … | Stage 2 again for each context. | |
| 3. Close | Checks the whole model and settles what happens to the Legacy Glossary. | A final report. |

Stop at the end of every stage and report. If a person is there, wait for them before the next stage. Never put two contexts in one stage.

## Stage 1: survey

Change nothing in this stage.

1. **Find the Legacy Glossaries.** Look for files and headings named glossary, terminology, terms, definitions, vocabulary, ubiquitous language, domain language or dictionary, in the root, in `docs/` and beside the code. Look in the README and in any wiki or design documents kept in the repository. Ask the person whether there are others outside it.
2. **Check whether a model is already there.** If `GLOSSARY-MAP.md` exists, run `clarity lint` and `clarity contexts`, take the baseline, and migrate only what the model does not yet hold.
3. **Read every entry** and count them.
4. **Propose the Bounded Contexts.** A Bounded Context is a part of the domain inside which every term has one meaning. One large glossary usually holds several. Signs of a boundary:
   - one word defined twice, or with two meanings in one entry ("Hold: 1. … 2. …");
   - entries that fall into groups about different activities, done by different people;
   - the directories the code is already split into;
   - headings the Legacy Glossary already has.

   Give each context a name, an id (lower case, with hyphens), and the directory its `GLOSSARY.md` will go in: beside that context's code. If the code has no such directory, propose one and say so.
5. **Sort every entry** into one context, or into the list of what is left behind. An entry is left behind when it fails the Admission Rule, when it has no definition, or when it only points at another entry ("Borrower: see Member"). A pointer is not lost: the word becomes an Avoided Word of the term it points at.
6. **Report the proposal:** each Legacy Glossary and its size; each proposed context with its directory, its number of entries and a few of them by name; every entry left behind, with the reason; every word that seems to mean two things; the order you would migrate in, starting with the context the others lean on.

Wait for the person to agree or correct the contexts. If nobody is there, say in your report that the contexts are your proposal, and go on.

## Stage 2: one context

### Write the map entry

If there is no `GLOSSARY-MAP.md`, write it at the root of the model:

```markdown
---
glossary-format: 1
---

# Name of the domain

One paragraph that says what the domain is. Take it from the Legacy Glossary's own introduction if it has one.

## Contexts

- [Lending](src/lending/GLOSSARY.md) `lending`
```

List a context in the map in the stage that writes its glossary, not before: a glossary that is listed and not there is an Error. Give a context a role (`core`, `supporting` or `generic`) only if the person said which it is.

### Write the glossary

```markdown
# Lending

One paragraph that says what this context is about.

## Language

### Loans

**Loan**: …
```

**Turn each entry into a term.**

- **Name.** As the owners wrote it, in the singular.
- **Definition.** The owners' own words. Copy them; do not improve them. You may only: put the names of other terms in **bold**; take out the name of the term from the start of its own definition; and move "also called X" out of the sentence and into `_Avoid_`. If a definition is unclear, or says how the software works, keep it and raise it in the stage report. If an entry gives two meanings, it is two terms: ask which contexts they belong to.
- **Status.** `- _Status_: proposed` on every term, with no exception.
- **Avoided Words.** The synonyms the Legacy Glossary gives, and the entries that only pointed at this one.
- **Kind.** Only where it is plain from the definition. Leave it out when in doubt.
- **Group.** Put terms under `### Group` headings, in the order they should be read. Use the Legacy Glossary's own headings where it has them. Otherwise group by subject, roughly five to twelve terms to a group.

**Record what was left behind.** End the glossary with a `## Left behind` section: each entry of this context that did not become a term, with the reason. It is prose, and Clarity does not read it. A Domain Owner can overrule it in the Review.

### Propose the relations

A Legacy Glossary seldom states a relation, so this is most of the work. Go through the terms one at a time.

1. **Mentions first.** Read the definition. Wherever it names another term, make the name bold. That is already a link Clarity can follow and check.
2. **Then relations.** Write a relation where the definition, or another entry, says or plainly implies it:
   - "A Loan is for one Copy" gives `- _is for_: exactly one **Copy**`.
   - "A Reference Copy is a Copy that may not leave the branch" gives `- _Is a_: **Copy**`.
   - "Overdue: said of a Loan that …" gives `- _State of_: **Loan**`.
3. **State it from the term whose definition says it.**
4. **Use few verbs.** Start from the ones the definitions use most: `has`, `belongs to`, `is for`. After each context run `clarity verbs`. It shows each verb that is used only once or twice: for each, use a verb the model already has if one says the same thing, and keep the new one only if none does.
5. **Give a quantity** only when the words give one: "one", "each", "one or more", "any number".
6. **Do not invent.** Never write a relation because a term would otherwise be reported as an orphan. If you believe a relation holds and nothing written says so, put it in the stage report as a question.
7. **Across a boundary.** When the target is in another context, its context's name follows in brackets, and the Context Map must relate the two contexts. Add the relationship to `## Relationships` in the map, saying what crosses the boundary. Choose the pattern that fits; where you cannot tell, write `customer-supplier` with the context that defines the term upstream, and list it in the stage report for a Domain Owner to check. If the target's context is not migrated yet, leave the relation out, note it, and add it in that context's stage.

Read the result back as sentences: `clarity sentences <context>`. Take out any sentence you could not defend from the Legacy Glossary's words.

### Check the stage

Run `clarity lint`.

- **Errors:** none may remain.
- **Warnings you caused by a slip:** fix them. An `undefined-mention` means a word is bold that is not a term: either it was left behind, so take the bold off, or it should have come in.
- **`orphan-term`:** a term with no relation and no mention. First look again: does its definition, or another, truly say nothing about how it stands to the rest? If nothing does, leave it unrelated. Clarity is gaining a way to set such Warnings aside while a migration is under way, so that they wait for a Domain Owner and do not block the work: look in `clarity help` for it, and use it if it is there. If it is not, list the orphan terms in the stage report as what the Review must settle first. Do not silence them in any other way.

A stage is finished when lint shows no Error, and no Warning that you caused other than the orphan terms you have set aside or reported.

### Commit, report and stop

Commit the stage on its own: the new glossary and the map, with a message such as "Migrate Lending from the legacy glossary". Leave the Legacy Glossary as it is.

Report:

- the terms that came in, by group, with the count;
- what was left behind, and why;
- the relations proposed, with the count, and the command that reads them back: `clarity sentences <context>`;
- the orphan terms, and the questions about relations you did not write;
- any relationship you added to the Context Map, with the pattern you chose;
- what the Domain Owner does next: a Review of this context with the `clarity-review` Skill, in which they Confirm each term. Until then every term is Proposed.

Then stop. Go on to the next context when the person says so, or straight away if nobody is there.

## Stage 3: close

1. `clarity lint` on the whole model, against the baseline.
2. `clarity review` to count what waits for a Domain Owner, by context.
3. Check that every entry of every Legacy Glossary is accounted for: it is a term, an Avoided Word, or listed under a `## Left behind`.
4. Ask the person what is to happen to the Legacy Glossary: removed, or replaced by a line that points at `GLOSSARY-MAP.md`. Do not remove it yourself. While both exist, the Legacy Glossary is no longer the place to change a definition.

Report the contexts, the counts of terms and relations (`clarity stats`), what is left behind, what is still an orphan, and the order in which you suggest the contexts are reviewed.
