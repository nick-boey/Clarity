# Viewing

Showing a domain model back to a person or an agent in a way that lets them question it.

## Language

### Views

**View**: A way of showing a **Clarity Domain Model** and its **Finding**s to a particular reader. A View only shows: a person who disagrees with what they see changes the files the model was written in.
_Avoid_: Report, Rendering, Output
- _Refers to_: shows exactly one **Clarity Domain Model** (Domain Modelling)
- _Refers to_: shows any number of **Finding** (Checking)

**View Adapter**: The **Adapter** that produces one **View**. Two are built into Clarity, and others can be added.
_Avoid_: Renderer, Exporter, Frontend
- _Is a_: **Adapter** (Domain Modelling)
- _Refers to_: produces **View**

**JSON View**: The whole **Clarity Domain Model** and its **Finding**s as JSON, printed by the command line. It is the **View** meant for agents and for other programs.
_Avoid_: Export, Dump, API
- _Is a_: **View**

**Site**: A web application, run locally, that shows the **Clarity Domain Model** as pages and redraws them as the model's files change. It is the **View** meant for people.
_Avoid_: Docs site, Dashboard, Viewer
- _Is a_: **View**
- _Refers to_: shows any number of **Sentence**
- _Refers to_: has exactly one **Review Queue**
- _Refers to_: draws any number of **Neighbourhood**

### What a view shows

**Sentence**: A **Relation** read back in plain words, such as "An Itinerary has one or more Legs", so that a person can say whether it is true.
_Avoid_: Statement, Claim, Fact
- _Status_: proposed
- _Refers to_: reads back exactly one **Relation** (Domain Modelling)

**Review Queue**: Everything in a **Domain Model** that is waiting for a person's decision: each **Proposed** and each **Deprecated** **Term**, each **Error** and **Warning**, and each name that more than one **Bounded Context** defines.
_Avoid_: Backlog, Inbox, To-do list
- _Status_: proposed

**Neighbourhood**: One **Term** together with only the Terms it is directly related to. It is the most that a diagram should show at once.
_Avoid_: Subgraph, Cluster
- _Status_: proposed
- _Refers to_: is centred on exactly one **Term** (Domain Modelling)
