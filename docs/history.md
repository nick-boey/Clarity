# History

The History of a model is how it has changed over time: which term was added when, how often a definition was rewritten, when a term relationship first appeared, who accepted a term.
It is read from the Git commits that changed the model's files, and from nothing else.
The words used here are defined in [`packages/history/GLOSSARY.md`](../packages/history/GLOSSARY.md), and the code is in [`packages/history`](../packages/history/src/history.ts).

```
 commits on the        Translator          Revisions           compare each           Model Changes
 Mainline that     ->  reads the files  -> (one model per  ->  with the one      ->   in Lineages,
 changed the model     of each commit      commit)             before it              kept in the store
```

## What is read

- **The Mainline.** History follows one branch, the one checked out unless `--branch` names another, from its newest commit back to its first, taking the first parent at every merge. What a merged branch changed appears once, at the merge.
- **Revisions.** Only a commit that changed a model file gives a Revision. The Translator reads the files as that commit holds them, straight from Git, without checking anything out.
- **Unreadable.** A Revision whose files the Translator reports an error in is Unreadable. It is listed with the reason and has no changes. The Revisions on either side of it are compared with each other, so what changed across it is told at the next commit that reads.
- **No model at all.** A commit that holds no model file is a model with nothing in it, so the first Revision adds every term it has.
- **Where the model is.** The model's directory is the one Clarity is run in, or `--model`. Where a commit holds no model there and holds one somewhere else in the repository, the model is taken to have moved, and is read from where it was. If several directories held a model then, the one followed is the one that shares most files with the model at the next commit: files that Git says were renamed into it, or that hold the same text. A directory that shares none held another model, so this model began later. The first Revision read from a new place says that the model moved, and from where to where. A term keeps its Lineage across the move.
- **Shallow clones.** Where only the newest commits were fetched, the History starts later than it began, and says so.

## Model Changes

Every difference between two Revisions is one of these.

| Change | What it records |
| --- | --- |
| `term-added`, `term-removed` | A term that was not there before, or is no longer there. |
| `term-renamed` | A term under a new name in the same context. |
| `term-moved` | A term in another context under the same name. |
| `term-redefined` | A new definition, with the old and the new. A definition that differs only by the name of a renamed term is not a new one. |
| `status-changed` | A new status: who proposed, accepted or deprecated the term, and when. |
| `term-amended` | A new kind, group, replacement, avoided words or former names. |
| `relation-added`, `relation-removed` | A term relationship that was not there before, or is no longer there. |
| `relation-reworded` | A new verb between the same two terms. |
| `quantity-changed` | A quantity changed, added or taken away. |
| `question-asked` | An Open Question that was not there before. |
| `question-settled` | An Open Question that is no longer there. |
| `question-amended` | An Open Question in other words, in another context, asked of another context or with other options. |
| `context-map-changed` | A context, an external system or a relationship added, removed or changed, or the model renamed. This includes a change to a context’s parent. Stating an already inferred parent leaves the model unchanged. |

### When a term is the same term

A Lineage is one term followed through every Revision. Between two Revisions a term is the same term when:

1. it has the same name in the same context; or
2. the later term gives the earlier name as a `_Renamed from_`; or
3. it has the same name in another context, and only one term could be meant; or
4. it keeps its definition word for word in the same context, and only one term could be meant.

Anything else is one term removed and another added.
A `_Renamed from_` written in a later commit joins the two Lineages after the fact, which is how a rename that was missed is put right.

### When a definition is the same definition

Renaming a term changes the text of every definition that mentions it. A definition that differs only by the name of a term renamed between the same two Revisions is the same definition, so it is not reported as `term-redefined`. One that changed in some other way as well is reported, with the old and the new text in full.

- **What counts as the name.** The name as it is written, capitals included: in bold or in plain words, in the singular or the plural (`**Leg**s`, `**Legs**`, `Legs`, and `Itineraries` for `Itinerary`). A word that only holds the name, such as `Legend`, is not it. `a` and `an` before the name are read as one word, so `a Leg` may become `an Itinerary Part`.
- **What still counts as a change.** A mention that gains or loses its bold, or goes from one to many, has changed.
- **Whose name it is.** A name stands for the renamed term unless another term in the same context has that name. Where Routing renames its Leg and Voyage Scheduling keeps a Leg of its own, a definition in Voyage Scheduling that goes from Leg to Stretch now names another term, and is reported.
- **The context map.** The same holds for the summary of the model, of a context and of an external system, and for the description of a relationship. For a relationship, the contexts looked at are the two it joins; for the summary of the model or of an external system, all of them.

### When an Open Question is the same one

A change to an Open Question is in the Lineage of every term the question mentions, so `clarity timeline` tells it for each of them. The change lists those terms under `mentions`, and has no `term` of its own. One that is amended is told for the terms it mentioned before as well as those it mentions now.

Between two Revisions an Open Question is the same one when:

1. it says the same thing in the same context, with a renamed term read as the same name; or
2. it says the same thing in another context; or
3. it says nearly the same thing in the same context.

Nearly the same is a measure of the letters the two share, from 0 to 1. Where both open with the same terms, up to the first colon, only what follows is measured, and 0.6 is enough. Where they open with different terms the whole question is measured, and must reach 0.8, because the same words asked of another term are usually another question. Where several could match, the closest are matched first.

Anything else is one question settled and another asked.
This is a judgement on the wording alone, so it can be wrong: a question rewritten from end to end is told as settled and asked, and two short questions that differ by a word may be told as one amended. Settling one question and asking a similar one in separate commits leaves no doubt.
Whether a question was answered or dropped is not recorded: the message of the commit that settled it is the place to say.

### When a term relationship is the same one

A term relationship is the same one for as long as it says the same thing of the same two Lineages, so renaming a term adds and removes none.
One taken away and one put in between the same two terms, in one commit, is the term relationship reworded.
A term relationship written before the term it points at existed is the same one once the term is there.

## The History Store

Reading every commit again each time would be slow in a long-lived repository, so what is read is kept.

- **Where.** By default in a file among Git's own, `.git/clarity/history-<directory>-<branch>.jsonl`. It is never committed and can be deleted at any time.
- **What.** A header, then one line of JSON for each Revision with its commit and its Model Changes, in order, and a line for the Checkpoint each time it moves. A Revision read from another directory than the model is in now says which (`dir`), and the first one read from a new place says where the model moved from and to (`moved`). Lines are only ever added. Authors' names are kept; their addresses are not.
- **Catch Up.** Each time the History is asked for, the commits made since the Checkpoint are read and added. Nothing else is read again.
- **Rebuild.** The store is emptied and every commit read again when `--rebuild` asks, when the Checkpoint is no longer on the Mainline because commits were rewritten, when the file cannot be read, when it was written by a Clarity that reads commits differently, and when the model's directory is not the one the store was built for. A model that has moved is therefore read again once, from its new directory.
- **How a long history is read.** Git is asked once which commits there are and which files each of them changed. The files of each commit are then read through one Git process that stays open, and a directory that a commit did not change is not read again. On a terminal, a read that takes more than a second says how far it has got. `node packages/history/test/measure.ts` generates a repository with 400 commits and times a Rebuild of it.
- **Another place.** A store is anything that implements `HistoryStore`: `read`, `append` and `clear`. `fileStore` and `memoryStore` are the two that exist.

## Commands

```sh
clarity history                    # every commit that changed the model, newest first, with counts
clarity history --changes          # the same, with every change as a sentence
clarity history --limit 5 --json
clarity timeline "Former Name"     # one term's changes, commit by commit, whatever it was called
clarity comparison                 # the newest commit against the files as they are now
clarity comparison v1.0            # a commit against the files as they are now
clarity comparison v1.0 v2.0       # two commits, compared directly
clarity comparison --base main     # where this branch left main, against the newest commit
```

`comparison` shows a Revision Comparison: where the model ended up and not each step on the way: a term added and then removed in between does not appear. A rename is told once, as the rename and the Former Name, and not again for each definition that mentions the term.

## In the site

`clarity serve` shows the same things. The History page lists every Revision with its changes, what is changed and not yet committed, and the terms that have changed most. With `--branch`, what is not yet committed is shown only when the named branch's newest commit is the one checked out, since the files belong to that commit; otherwise the page says why it is left out. Each term's page has its Timeline, and each context's page says how often each of its terms has changed.

![The History page](screenshots/clarity-history.png)

![A term's Timeline](screenshots/clarity-timeline.png)

## From code

```ts
import { translator } from "@clarity/authoring";
import { compareRevisions, openHistory } from "@clarity/history";

const history = await openHistory({ dir: ".", translator });
history.revisions;                       // each commit, with its Model Changes
history.lineages;                        // each term followed through time
history.lineageOf.get("history/revision"); // the Lineage of a term in the model now

// A long read can say how far it has got.
await openHistory({ dir: ".", translator, onProgress: (read, toRead) => {} });

const comparison = await compareRevisions({ dir: ".", translator, base: "main" });
```

`compare(before, after)` compares any two models and knows nothing of Git.
