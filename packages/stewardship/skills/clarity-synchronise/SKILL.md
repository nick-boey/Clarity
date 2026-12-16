---
name: clarity-synchronise
description: Synchronise code with a Clarity domain model. Use it after the model has changed (a term renamed, deprecated or added, a relation changed), or when asked to bring a context's code into line with its glossary. It changes the code, refactorings included, and never the model.
---

# Synchronise

Synchronise is the Skill of bringing the code into line with the Domain Model. You read the model, find where the code says something else, and change the code so that it speaks the model's language.

**Synchronise changes the code and never the model.** If the code shows that the model is wrong, you stop on that point and report it. That is a Domain Owner's question.

Clarity has no automated check of code against the model yet. You search the code yourself.

<!-- clarity:ground-rules -->

## 1. Choose the scope

Work on one Bounded Context at a time. Its code is the directory its `GLOSSARY.md` is in, and everything below it: `clarity contexts` names the contexts, and `GLOSSARY-MAP.md` gives each glossary's path. If the person named no context, start with the one whose model changed most recently (`clarity history`).

Take the baseline: `clarity lint`. Note the state of the code too: run the repository's build and tests before you change anything, and keep the result.

## 2. Find what the model changed

Find the point at which the code was last in line with the model, and read what the model has changed since.

- The person names a commit, a tag or a date: `clarity compare <commit>`.
- The model was changed on this branch and the code has not followed yet: `clarity compare --base main`.
- Nobody knows: read `clarity history --changes` back as far as it helps, then check the whole scope against the model as it stands now (section 3 does that anyway).

For a term that was renamed, `clarity timeline "<name>"` shows every name it has had.

## 3. List the words, and search for every one

Build the list from `clarity export`, for the context you are working on. Each term gives:

| In the model | Look in the code for | It should be |
| --- | --- | --- |
| `avoid` | each Avoided Word | the term |
| `status: deprecated` with `replacedBy` | the Deprecated term's name | the Replacement |
| `renamedFrom` | each former name | the term's name now |

Write the list down as a table before you search, one row to a word: the word, the term it should be, the number of matches, and what you did about them. Fill it in as you go. It goes in your report. A word with no number against it has not been checked.

Search the scope for each word on its own, without regard to case, so that it is found inside longer names: `trip` finds `tripDuration`, and `assign` finds `assignItinerary`. For a word of several parts, search every form code writes it in. For `Planned Route`: `PlannedRoute`, `plannedRoute`, `planned_route`, `planned-route`, `PLANNED_ROUTE`, `plannedroute`, and the plurals. Search names of files and directories, comments, tests, messages shown to people, and documents inside the scope, as well as the code.

Judge each match by its meaning, not its spelling:

- It is a use of the Avoided Word when the word stands for the term, or for something of the term. If Trip is avoided for Itinerary, `tripDuration` is the duration of an Itinerary, and becomes `itineraryDuration`.
- An Avoided Word is avoided **in place of its term**. `path` meaning a place on disk is not `Path` meaning an Itinerary. Leave it.
- The same word can be a different term in another Bounded Context. Only this context's words apply inside this scope.
- A name that comes from outside (a library, a file format, a protocol, another team's interface) is not yours to change. Leave it and say so.
- If you cannot tell, do not guess. List the match as a question.

Then check the relations. Write a second table from `clarity sentences <context>`, one row to a sentence: the sentence, where the code holds the same two things, and whether the code agrees. Look at each quantity ("exactly one" in the model, a list in the code), each direction, and each "is a kind of". A sentence with nothing written against it has not been checked. Note also any relation the code has and the model does not.

Last, look for domain words the code uses that the model has no term for and no Avoided Word for. List them. Do not add them to the model: that is `clarity-maintain`.

## 4. Write the plan

Write every finding down before you change anything: where it is (file and line), what the code says, what the model says, and what you will do.

Sort the findings into steps small enough for a person to review one at a time:

1. One term to a step: every use of one old word, across the scope, in one change.
2. Names first, structure after. A rename that changes no behaviour comes before a refactoring that makes a relation true.
3. Each step leaves the build and the tests passing.

Mark any step that changes what others depend on: a public interface, a stored field or column, a message or file format, a URL, a configuration key. Renaming these can break things outside the scope. Do not make such a change silently. If a person is there, show them the plan and ask about the marked steps. If not, do the unmarked steps and report the marked ones as owed.

## 5. Carry it out

For each step:

1. Make the change, with the tools the language gives for a safe rename where it has them.
2. Run the build and the tests. If one fails, fix the step or undo it. Never weaken a test to get past it.
3. Search again for the old word. The step is done when nothing is left but the matches you decided to leave.
4. Commit the step on its own, with a message in the model's words: "Rename Stop to Port Call in Voyage Scheduling".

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
2. The build and the tests pass, as they did before you started.
3. `clarity compare` shows no change to the model that is not committed, and no commit of yours touches a `GLOSSARY.md` or the `GLOSSARY-MAP.md`. `clarity lint` matches the baseline.

## 8. Report

- What was changed, step by step, in the model's words.
- The table of words, with the number of matches for each, and the table of sentences.
- What was left on purpose, and why.
- The steps marked as changing what others depend on, if they were not done.
- Every question for a Domain Owner from section 6.
- The domain words the code uses that the model lacks.
