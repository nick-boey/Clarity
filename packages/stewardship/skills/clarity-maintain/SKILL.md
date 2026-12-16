---
name: clarity-maintain
description: Maintain a Clarity domain model while ordinary work happens. Use it when a person asks for a term to be added, renamed, redefined, related or deprecated, and when your own work meets a concept the model has no word for. The model changes first and the code follows.
---

# Maintain

Maintain is the Skill of changing a Domain Model when the people who own the domain change their language: adding a term, redefining or renaming one, relating two, deprecating one.

**The model leads.** A change a person asks for is made to the model first. The code follows, by the `clarity-synchronise` Skill. Only very rarely is the model changed to match what the code already does, and never on your own judgement.

<!-- clarity:ground-rules -->

## 1. Before you change anything

1. Take the baseline: `clarity lint`.
2. Find the Bounded Context the work belongs to: `clarity contexts`. A context's words apply to the directory its `GLOSSARY.md` is in, and everything below.
3. Read that context: `clarity terms <context>`. Look up each term the work touches with `clarity term <name>`. It shows the definition, the Avoided Words, the relations in and out, and which definitions mention the term.

## 2. Decide which case you are in

**A person asks for a change to the language.** "Call it a Stretch from now on." "A Booking can now have two Customers." Change the model first, as section 3 says. Then carry the change into the code with `clarity-synchronise`, or say plainly in your report that the code still owes it.

**Your work meets a concept the model has no word for.** First check that it really is missing: search `clarity terms` for the idea, not only the word, and check the Avoided Words. If a term already means it, use that term. If none does and the word passes the Admission Rule, Propose a term (section 3, "Add a term"). If it fails the Admission Rule, it is a detail of the software: name it as you would any code, and keep it out of the model.

**The code and the model disagree.** Do not change the model to match the code. Either the code is behind, which is work for `clarity-synchronise`, or the model is wrong, which is a question for a Domain Owner. Report it and leave the model alone. Change the model to match the code only when a Domain Owner, shown both, tells you directly that the code is right.

**Ordinary work that changes no language.** Use the model's words for everything you name, and change nothing in the model.

## 3. Make the change

Do one change at a time, and run `clarity lint` after each.

### Add a term

1. Test the word against the Admission Rule.
2. Put it in the `GLOSSARY.md` of its context, under the `### Group` it belongs with.
3. Write the definition in the words the person used. If you had to choose the words yourself, say so in your report.
4. Write `- _Status_: proposed`. Leave the status out only if a Domain Owner has told you directly that this term, as now worded, is accepted.
5. Relate it. State each relation from the new term, so that no Accepted term is changed: `- _belongs to_: exactly one **Itinerary**`. Take the verb from `clarity verbs` where one fits. State only what the person said or the definition says. A term with no relation and no mention is reported as an `orphan-term`. If you cannot truthfully relate it, ask the person how it stands to the terms around it.
6. List under `_Avoid_` the other words the person said they do not want used for it.

### Rename a term

Do this only on a Domain Owner's direct instruction.

1. Change the name where the term is defined. Keep the same paragraph: do not delete the term and write a new one.
2. Add the old name to the term: `- _Renamed from_: Old Name`. If it already has former names, add to the list. This is what lets the History follow the term across the rename. Do not put the old name under `_Avoid_` as well.
3. Run `clarity lint`. It reports every relation and every mention that still uses the old name, in every context, with file and line. Change each to the new name. Change nothing else in those definitions.
4. Check with `clarity timeline "<New Name>"` once it is committed, or `clarity compare` before: it must say the term was renamed, not that one term was removed and another added.

### Redefine a term

Do this only on a Domain Owner's direct instruction, and write their words. Put the names of other terms in **bold**. If the new definition makes one of the term's relations untrue, show the person the sentence (`clarity sentences <context>`) and ask.

### Relate two terms

Add one list item to the term the relation starts from. Reuse a verb the model already has (`clarity verbs`). Give a quantity only if the person stated it. If the target is in another context, its context's name follows in brackets, and the Context Map must relate the two contexts. If it does not, lint reports an `unrelated-mention`: ask a Domain Owner whether the two contexts are related, and how. Do not add a relationship to the Context Map on your own.

### Deprecate a term

Do this only on a Domain Owner's direct instruction.

1. Keep the term. Add `- _Status_: deprecated`, and `- _Replaced by_: **Other Term**` if something replaces it. If nothing does, ask once; a Deprecated term with no Replacement is reported as a Warning.
2. Run `clarity lint`. A relation or a definition that still uses the term is reported as `uses-deprecated`. Point each at the Replacement where the sentence stays true. Where it would not stay true, ask.

### Take a term out

Only on a Domain Owner's direct instruction. Prefer deprecating: a Deprecated term still explains older text. If it is to go, remove the term, then every relation and mention that lint reports.

## 4. Check your work

1. `clarity lint`. Compare it with the baseline. Nothing new may remain.
2. `clarity compare --base main` (name the branch your work will join, if it is not `main`). It lists every change to the model since your branch left that one. Read every line. Each must be a change you were asked for, a term you Proposed, or what follows from one of those: a rename also shows every definition that names the term as redefined. Anything else is an accident: undo it.
3. Read your own words. Check the commit message, the code you named and your report against the Avoided Words of the contexts you touched.

Commit as the repository's own rules say. Keep the change to the model in a commit of its own where you can, so that the History reads cleanly.

## 5. Report

Say, in the model's words:

- what changed in the model, as `clarity compare` tells it;
- which terms are Proposed and now wait for a Domain Owner, each with its definition;
- what the code still owes, for `clarity-synchronise`;
- anything in the model you think is wrong and left alone;
- the findings that were in the baseline and are still there.
