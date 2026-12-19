# Viewing

Showing a domain model back to a person or an agent in a way that lets them question it.

## Language

### Views

**View**: A way of showing a **Clarity Domain Model** and its **Finding**s to a particular reader. A View only shows: a person who disagrees with what they see changes the files the model was written in.
- _Avoid_: Report, Rendering, Output
- _shows_: exactly one **Clarity Domain Model** (Domain Modelling)
- _shows_: any number of **Finding** (Checking)

**View Adapter**: The **Adapter** that produces one **View**. Two are built into Clarity, and others can be added.
- _Avoid_: Renderer, Exporter, Frontend
- _Is a_: **Adapter** (Domain Modelling)
- _produces_: **View**

**JSON View**: The whole **Clarity Domain Model** and its **Finding**s as JSON, printed by the command line. It is the **View** meant for agents and for other programs.
- _Avoid_: Export, Dump, API
- _Is a_: **View**

**Site**: A web application, run locally, that shows the **Clarity Domain Model** as pages and redraws them as the model's files change. It is the **View** meant for people.
- _Avoid_: Docs site, Dashboard, Viewer
- _Is a_: **View**
- _shows_: any number of **Sentence**
- _shows_: exactly one **Review Queue**
- _shows_: any number of **Neighbourhood**
- _shows_: any number of **Timeline**
- _shows_: exactly one **Verb List**

### What a view shows

**Sentence**: A **Term Relationship** read back in plain words, such as "An Itinerary has one or more Legs", so that a person can say whether it is true.
- _Avoid_: Statement, Claim, Fact
- _shows_: exactly one **Term Relationship** (Domain Modelling)

**Review Queue**: Everything in a **Domain Model** that is waiting for a person's decision: each **Unreviewed**, each **Proposed** and each **Deprecated** **Term**, each **Error** and **Warning**, the **Design Warning**s held back while a **Bounded Context** is under **Review**, and each name that more than one **Bounded Context** defines.
- _Avoid_: Backlog, Inbox, To-do list

**Neighbourhood**: One **Term** together with only the Terms it is directly related to. It is the most that a diagram should show at once.
- _Avoid_: Subgraph, Cluster
- _is centred on_: exactly one **Term** (Domain Modelling)

**Verb List**: Every **Verb** a **Domain Model** uses, with the **Term Relationship**s that use each and the Verbs that look alike, so that a team can settle on fewer of them over time.
- _Avoid_: Verb index, Predicate list
- _shows_: any number of **Verb** (Domain Modelling)

**Timeline**: The **Model Change**s of one **Lineage**, in order, each with who made it and when. It is where a person sees how often a **Term** has changed, when it was accepted, and when each of its **Term Relationship**s was introduced.
- _Avoid_: Changelog, Activity feed
- _shows_: exactly one **Lineage** (History)

## From other contexts

### Domain Modelling

- **Domain Model**
- **Clarity Domain Model**
- **Bounded Context**
- **Term**
- **Unreviewed**
- **Proposed**
- **Deprecated**
- **Term Relationship**
- **Verb**
- **Adapter**

### History

- **Model Change**
- **Lineage**

### Checking

- **Finding**
- **Error**
- **Warning**
- **Design Warning**

### Stewardship

- **Review**
