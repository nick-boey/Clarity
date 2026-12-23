# History

How a domain model has changed over time, and how that is kept quick to ask about.

## Language

### Reading the past

**History**: How a **Domain Model** has changed over time: its **Revision**s and the **Model Change**s between them. It is read from the commits in which the model's files changed, and those commits are the only source of truth for it.
- _Avoid_: Changelog, Audit trail
- _follows_: exactly one **Mainline**
- _has_: any number of **Revision**
- _has_: any number of **Model Change**

**Commit**: A recorded change to a **Repository**, with an author, a time and a message. The word and its meaning are taken from Git as they are.
- _Avoid_: Changeset, Check-in

**Mainline**: The one line of **Commit**s that a **History** follows: from the newest Commit of a chosen branch back to the first, taking the first parent wherever branches were merged. What a merged branch changed therefore appears once, at the Commit that merged it. A **Domain Model** kept in more than one **Repository** would have a Mainline in each.
- _Avoid_: Trunk, Log, Branch history
- _has_: one or more **Commit**

**Revision**: The **Domain Model** as it stood at one **Commit**, read by a **Translator** from the files of that commit. Only a Commit that changed the model's files gives a new Revision.
- _Avoid_: Version, Snapshot
- _comes from_: exactly one **Commit**

**Unreadable**: Said of a **Revision** whose files the **Translator** could not read in full, because they were malformed or were written in a way Clarity no longer reads. No **Model Change** is worked out from or to an Unreadable Revision: the Revisions on either side of it are compared with each other instead.
- _Avoid_: Broken, Corrupt, Skipped
- _Kind_: state
- _State of_: **Revision**

**Working Copy**: The **Domain Model** as its files stand now, including whatever has been changed and not yet committed. It is not a **Revision**, because no **Commit** holds it yet.
- _Avoid_: Draft, Uncommitted model, Dirty model

### What changed

**Model Change**: One difference between two **Revision**s: a **Term** added, renamed, redefined, moved to another **Bounded Context** or given a new **Status**, or a **Term Relationship** added or removed. Every difference between two Revisions is one Model Change or another, so that nothing changes unrecorded. In a **History**, each Model Change lies between a Revision and the one before it, and carries the **Commit** it was made in, and so who made it and when.
- _Avoid_: Diff, Delta, Edit
- _Kind_: event
- _comes from_: at most one **Commit**
- _belongs to_: at most one **Lineage**

**Lineage**: One **Term** followed through every **Revision**, whatever it was called and whichever **Bounded Context** it was in at the time. The **Model Change**s of a Lineage are the whole story of that Term: counting them says how often it has changed.
- _Avoid_: Identity, Thread, Stream
- _follows_: exactly one **Term** (Domain Modelling)

**Revision Comparison**: Every **Model Change** between the **Revision**s at two **Commit**s, or between a Revision and the **Working Copy**, worked out by comparing the two directly. It shows where the model ended up and not each step on the way: a **Term** added and then removed in between does not appear. The two Commits need not be on the **Mainline**, so it is how a branch is reviewed before it is merged: the branch's newest Commit is compared with the Commit at which it left the Mainline. Comparing the newest Commit with the Working Copy shows what has been changed and not yet committed. The Model Changes of a **History** are those of comparing each Revision with the one before it.
- _Avoid_: Diff view, Compare, Changes report
- _compares_: one or more **Revision**
- _points at_: one or more **Commit**
- _compares_: at most one **Working Copy**
- _has_: any number of **Model Change**

### Changes to a Term

**Term Added**: A **Term** that was not in the **Revision** before. It starts a **Lineage**.
- _Kind_: event
- _Is a_: **Model Change**

**Term Removed**: A **Term** taken out of the model. It ends a **Lineage**.
- _Kind_: event
- _Is a_: **Model Change**

**Term Renamed**: A **Term** given a new name within its **Bounded Context**. One **Commit** that takes a Term out under one name and puts one in under another is read as a rename, and the **Lineage** carries on, when the new Term gives the old name as a **Former Name** or keeps the old **Definition** word for word. Otherwise it is read as a **Term Removed** and a **Term Added**. A Former Name written in a later Commit joins the two Lineages after the fact, which is how a rename that was missed is put right.
- _Kind_: event
- _Is a_: **Model Change**

**Term Moved**: A **Term** taken out of one **Bounded Context** and put into another, under the same name, by the same **Commit**. The **Lineage** carries on.
- _Kind_: event
- _Is a_: **Model Change**

**Term Redefined**: The **Definition** of a **Term** changed.
- _Kind_: event
- _Is a_: **Model Change**

**Status Changed**: A **Term** given a new **Status**. It is the record of who proposed, accepted or deprecated the Term, and when.
- _Kind_: event
- _Is a_: **Model Change**

**Term Amended**: Anything else about a **Term** changed: its **Kind**, its **Group**, its **Avoided Word**s, its **Former Name**s or its **Replacement**.
- _Kind_: event
- _Is a_: **Model Change**

### Changes to a Term Relationship and to the map

**Term Relationship Added**: A **Term Relationship** that was not in the **Revision** before. A Term Relationship counts as the same one for as long as it runs between the same two **Lineage**s with the same **Verb**, so renaming a **Term** adds no Term Relationships. The first Term Relationship Added is when a Term Relationship was introduced.
- _Renamed from_: Relation Added
- _Kind_: event
- _Is a_: **Model Change**

**Term Relationship Removed**: A **Term Relationship** taken out of the model.
- _Renamed from_: Relation Removed
- _Kind_: event
- _Is a_: **Model Change**

**Term Relationship Reworded**: The **Verb** of a **Term Relationship** changed. It is read where one **Commit** takes one Term Relationship away and puts one in between the same two **Term**s, so that settling on fewer Verbs does not make old Term Relationships look new.
- _Renamed from_: Relation Reworded
- _Kind_: event
- _Is a_: **Model Change**

**Quantity Changed**: The **Quantity** of a **Term Relationship** changed, added or taken away.
- _Kind_: event
- _Is a_: **Model Change**

**Context Map Changed**: A **Bounded Context**, an **External System** or a **Context Relationship** added, removed or changed, or the **Domain Model** itself given a new name or summary.
- _Kind_: event
- _Is a_: **Model Change**

### Changes to an Open Question

**Question Asked**: An **Open Question** that was not in the **Revision** before. It is part of the story of every **Term** the Open Question mentions, and is shown in the **Lineage** of each.
- _Status_: proposed
- _Kind_: event
- _Is a_: **Model Change**

**Question Settled**: An **Open Question** taken out of the model, because it has been answered or no longer matters. It is shown in the **Lineage** of every **Term** the Open Question mentioned.
- _Status_: proposed
- _Kind_: event
- _Is a_: **Model Change**

**Question Amended**: An **Open Question** put in other words, or asked of another **Bounded Context**, and still open. It keeps a correction to the wording from being read as one Open Question settled and another asked.
- _Status_: proposed
- _Kind_: event
- _Is a_: **Model Change**

### Keeping it to hand

**History Store**: A kept copy of the **Model Change**s of a **History**, in order, so that questions about the past can be answered without reading every commit again: how often a **Term** has changed, say, or when a **Term Relationship** first appeared. It holds nothing that cannot be rebuilt from the commits, and can be thrown away at any time.
- _Avoid_: Event store, History cache, Database
- _holds_: any number of **Model Change**
- _has_: exactly one **Checkpoint**

**Checkpoint**: The **Commit** up to which a **History Store** holds the **History**.
- _Avoid_: Watermark, Cursor, Offset
- _points at_: exactly one **Commit**

**Catch Up**: To read the **Commit**s made since the **Checkpoint** and add their **Model Change**s to the **History Store**.
- _Avoid_: Sync, Refresh, Index
- _Kind_: action
- _works on_: exactly one **History Store**

**Rebuild**: To empty a **History Store** and read the whole **History** again from its **Commit**s. It is needed when the **Checkpoint** is no longer on the **Mainline**, because commits were rewritten, and when a newer Clarity would read the same Commits differently.
- _Avoid_: Reindex, Replay, Reset
- _Kind_: action
- _works on_: exactly one **History Store**

## Open questions

- **Model Change** -> **Lineage**: whether one can belong to several. A **Question Asked** is told in the Lineage of every **Term** its **Open Question** mentions, and the model says at most one.

## From other contexts

### Domain Modelling

- **Domain Model**
- **Bounded Context**
- **Term**
- **Definition**
- **Avoided Word**
- **Former Name**
- **Group**
- **Kind**
- **Status**
- **Replacement**
- **Open Question**
- **Term Relationship**
- **Verb**
- **Quantity**
- **Context Relationship**
- **External System**

### Authoring

- **Repository**
- **Translator**
