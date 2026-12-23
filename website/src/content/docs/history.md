---
title: History
description: Follow a term through renames, compare two commits and understand gaps in the record.
---

Open [Clarity’s history](/Clarity/examples/clarity/#/explore?panel=history) or run `clarity history --changes` in your own repository. Each entry shows a commit that changed the model files. A commit that only touched code adds no entry.

## What a revision contains

A revision is the model read from one commit. Clarity follows the first parent at a merge, so changes from a branch appear together when the branch lands. Files you’ve edited since the last commit form the working copy. Use `clarity comparison` to see those edits.

## Follow a rename

Suppose the team calls a stretch of a journey a **Leg** now. Rename the term, update references and record the old name on the new definition.

```markdown
**Leg**: One stretch of a journey on a single voyage.
- _Renamed from_: Stretch
```

Run `clarity timeline Leg`. The timeline follows the same name within a context and uses the former name to join the two parts of the history. If you also moved it, write `- _Renamed from_: Stretch (Routing)` to identify its previous context. Without that information a rename can look like a removal and an addition.

A definition that mentions the term changes its text when the term is renamed. Clarity doesn’t report it as redefined when the new name is the only difference. If the definition changed in another way too, it’s reported as usual.

## Follow a question

An [open question](/Clarity/format/#keep-a-question-open) is recorded when it first appears in a glossary and again when it is deleted. Both appear in the timeline of every term the question mentions. History knows a question by its title, the words before the first colon. Reword the rest and the timeline shows it as amended. Change the title and the timeline shows one question settled and another asked. Say how it was answered in the message of the commit that deletes it.

## Unreadable commits

A missing file or malformed glossary can prevent Clarity from reading an old revision in full. It marks that revision **Unreadable** and compares the readable revisions on either side. You can see the combined change, but you can’t assign individual edits to the skipped commit.

Use `git show <commit>:GLOSSARY-MAP.md` to inspect the map at that point. If history starts later than expected, check whether the clone is shallow. Fetch the missing commits before rebuilding the local history with `clarity history --rebuild`.

See [the comparison command](/Clarity/commands/#comparison) for examples and [History internals](/Clarity/spec/history/) for matching and storage.
