# History

How a domain model has changed over time, and how that is kept quick to ask about.

## Language

### Reading the past

**History**: How a **Domain Model** has changed over time: its **Revision**s and the **Model Change**s between them. It is read from the commits in which the model's files changed, and those commits are the only source of truth for it.
- _Avoid_: Changelog, Audit trail
- _has_: any number of **Revision**
- _has_: any number of **Model Change**

**Revision**: The **Clarity Domain Model** as it stood at one commit, read by a **Translator** from the files of that commit.
- _Avoid_: Version, Snapshot
- _Is a_: **Clarity Domain Model** (Domain Modelling)

**Model Change**: One difference between a **Revision** and the one before it: a **Term** added, renamed, redefined, moved to another **Bounded Context** or given a new **Status**, or a **Relation** added or removed.
- _Avoid_: Diff, Commit, Delta
- _Kind_: event
- _follows_: exactly one **Revision**

### Keeping it to hand

**History Store**: A kept copy of the **Model Change**s of a **History**, in order, so that questions about the past can be answered without reading every commit again: how often a **Term** has changed, say, or when a **Relation** first appeared. It holds nothing that cannot be rebuilt from the commits, and can be thrown away at any time. Keeping one is one of Clarity's **Port**s.
- _Avoid_: Event store, History cache, Database
- _holds_: any number of **Model Change**

**Store Adapter**: The **Adapter** that keeps a **History Store** in one particular place, such as a file beside the repository or a database.
- _Avoid_: Repository, Persistence layer, Backend
- _Is a_: **Adapter** (Domain Modelling)
- _keeps_: exactly one **History Store**
