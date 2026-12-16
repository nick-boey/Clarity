---
name: clarity-review
description: Review one Bounded Context of a Clarity domain model with a Domain Owner. Use it when a Domain Owner wants to confirm or correct a context, after a migration, or when Proposed terms and findings have built up. It asks one question at a time, starting with what most needs a person, and records each decision in the glossary.
---

# Review

Review is the Skill of taking a Domain Owner through one Bounded Context in an Interview: first what is waiting for a decision, then the sentences of the context. Each decision is written into the glossary as it is given.

**A Review needs a Domain Owner in the conversation.** If there is none, do not hold one. Print what a Review would cover (section 2) and stop.

<!-- clarity:ground-rules -->

## 1. Set up

1. Ask which Bounded Context to review, if it was not said. One context to a sitting.
2. Ask who is deciding. Write down the names of the Domain Owners present: the record of the sitting names them.
3. Take the baseline: `clarity lint`. Check that nothing in the model is changed and not yet committed: `clarity compare`. If something is, ask the person whether to commit it first, so that the Review's changes stand apart.
4. Find the last Review of this context. Each Review ends by marking the commit with a tag named `reviewed/<context id>/<date>`. List them with `git tag --list "reviewed/<context id>/*" --sort=-creatordate`; the first is the last Review. If there is none, ask the Domain Owner for a commit or a date to start from. If they have none, this is the first Review and everything is new.

## 2. Draw up the agenda

Gather the items for this context only, in this order. Each item appears once, under the first heading it fits.

1. **Errors and Warnings.** From `clarity lint`, those whose file is this context's glossary.
2. **Proposed terms.** From `clarity review`, those of this context.
3. **What has changed since the last Review.** From `clarity compare <tag>` (or the commit the owner named): terms added, renamed, redefined or moved, relations added, removed or reworded.
4. **Deprecated terms, and names shared with another context.** From `clarity review`.
5. **The sentences.** From `clarity sentences <context>`: the relations nobody has changed, to be read through if time allows.

Keep the sitting short enough to finish. Tell the owner how many items there are under each heading. If headings 1 to 4 hold more than about twenty items, agree with the owner which part to do now, a group of terms at a time, and leave the rest for the next sitting. Heading 5 is done only when the others are finished, and may be left for another day.

## 3. Ask one question at a time

Put one item to the owner, wait for the answer, record it (section 4), then go on. Do not put a list of questions in one message.

Show the model's own words, not a summary of them. Ask something that can be answered with yes, no, or a correction.

- **A Proposed term.** Show the name, the definition as written, its Avoided Words and its relations as sentences. "Accept it as it stands, reword it, or take it out?"
- **A finding.** Say what it reports in plain words, show the term it is about, and offer the ways it could be settled. "Dwell Time is related to nothing. Is it still a word you use? If so, what does it belong to?"
- **A change.** Show before and after. "Leg now reads: … It used to read: … Is the new wording right?"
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
| Accept it | Remove the `- _Status_: proposed` line. |
| Reword it | Write their words. Read the new definition back. Remove the status line only if they then accept it. |
| Call it something else | Change the name, add `- _Renamed from_: Old Name`, and change every relation and mention that lint then reports. |
| Take it out | Remove the term, then every relation and mention that lint reports. |
| It is no longer used | Add `- _Status_: deprecated`, and `- _Replaced by_: **Term**` if they name one. |
| That sentence is false | Remove the relation, or change its verb, quantity or target as they say. |
| Something is missing | Add the term or relation in their words. A term they dictate and accept in the same breath needs no status line; otherwise it is Proposed. |
| Open | Change nothing. Add a line to the `## Open questions` section at the end of the glossary: the term, the question, and who can answer it. Create the section if it is not there. It is prose, and Clarity does not read it. |

A term becomes Accepted only when the Domain Owner says so about that term. "They all look fine" covers the terms they have been shown in this sitting and no others. Never accept the rest of a context in bulk.

When an open question is settled later, take its line out of `## Open questions`.

## 5. Close the sitting

Stop when the agenda agreed for this sitting is done, or when the owner has had enough.

1. `clarity lint`. Nothing new against the baseline may remain. A Warning the owner chose to leave is recorded under `## Open questions`.
2. `clarity compare` lists what the sitting changed. Read it to the owner as the outcome: accepted, reworded, renamed, taken out, deprecated, and left open. Correct anything they say is not what they decided.
3. Commit the glossary, with a message that names the context and the Domain Owners: "Review Routing with Ana Lima". The History then shows when each term was accepted, and the message shows who decided.
4. Mark the commit: `git tag -a "reviewed/<context id>/<date>" -m "Reviewed with <names>"`, with the date as `YYYY-MM-DD`. Push the tag when you push the commit, if pushing is yours to do.

## 6. Report

- What was decided, as read back in section 5.
- What is still Proposed, and what was left open.
- What was not reached, for the next sitting.
- What the code now owes: every rename, removal and deprecation is work for `clarity-synchronise`.
