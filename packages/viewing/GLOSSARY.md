# Viewing

How people and agents read, explore and question a domain model through its views.

## Language

**View**: A way of showing a **Domain Model** and its **Finding**s to a particular reader. It reads the model in the **Clarity Domain Model** format. A View only shows: a person who disagrees with what they see changes the files the model was written in.
- _Avoid_: Report, Rendering, Output
- _shows_: exactly one **Domain Model** (Domain Modelling)
- _shows_: any number of **Finding** (Checking)

**JSON View**: The whole **Domain Model** and its **Finding**s as JSON, printed by the command line. It is the **View** meant for agents and for other programs.
- _Avoid_: Export, Dump, API
- _Is a_: **View**

**Site**: A web application, run locally, that shows a **Domain Model** as pages and redraws them as the model's files change. It is the **View** meant for people.
- _Avoid_: Docs site, Dashboard, Viewer
- _Is a_: **View**
- _shows_: any number of **Sentence**
- _shows_: exactly one **Review Queue**
- _shows_: any number of **Neighbourhood**
- _shows_: any number of **Timeline**
- _shows_: exactly one **Verb List**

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

**Geographic Map View**: A **View** that draws the **Model Map** as a landscape. Contour lines form plateaus around bounded contexts, with each **Nested Bounded Context** on a higher plateau inside its parent. **Bounded Context Boundaries** and **Group Boundaries** stay fixed as the reader folds regions or follows a proposal from the **Review Queue**.
- _Status_: proposed
- _Renamed from_: Standard View
- _Is a_: **View**
- _shows_: exactly one **Model Map**
- _shows the_: **Bounded Context Boundaries** (Map Geography)
- _shows the_: **Group Boundaries** (Map Geography)
- _shows_: any number of **Crossing** (Map Geography)
- _shows_: exactly one **Review Queue**
- _shows_: any number of **Finding** (Checking)
- _shows_: any number of **Model Change** (History)

**Model Map**: A spatial representation of terms, the **Group**s and **Bounded Context**s they belong to, and the **Term Relationship**s between them. Following a path takes the reader to the other term.
- _Status_: proposed
- _shows_: any number of **Bounded Context** (Domain Modelling)
- _shows_: any number of **Group** (Domain Modelling)
- _shows_: any number of **Term** (Domain Modelling)
- _shows_: any number of **Term Relationship** (Domain Modelling)
- _has_: at most one **Selection**
- _has_: exactly one **Level of Detail** (Visibility)

**Selection**: The term, **Term Relationship**, group or bounded context a person is inspecting. Choosing a term brings its definition and **Neighbourhood** into reach, along with its **Timeline** when history is available. Choosing a Term Relationship brings its **Sentence** into reach.
- _Status_: proposed
- _shows_: at most one **Neighbourhood**
- _shows_: at most one **Timeline**
- _shows_: at most one **Sentence**

**Page View**: A **View** that presents the model as linked pages. Switching between the **Geographic Map View** and the Page View keeps the same **Selection**. A Group opens at its heading on the page for its Bounded Context.
- _Status_: proposed
- _Is a_: **View**
- _shows_: at most one **Selection**

**View Mode**: The way a person reads the **Site** and follows a **Selection** without changing the model’s files.
- _Status_: proposed
- _belongs to_: exactly one **Site**

**Edit Mode**: The way a person changes the model’s files directly in the **Page View** or the details of the **Geographic Map View**. They can change a **Term** in place and add or remove a **Bounded Context**, **Group**, Term or **Term Relationship**.
- _Status_: proposed
- _belongs to_: exactly one **Site**

**Findings Panel**: The part of the **Site** where a person can see each current **Finding** and follow it to the part of the model it concerns, in **View Mode** or **Edit Mode**.
- _Status_: proposed
- _shows_: any number of **Finding** (Checking)

**Module Matrix**: A **View** that sets every **Module** of a **Module Map** against every **Bounded Context**. Each place in it says whether the Module is meant for that context, and how many of the context's **Term**s its code declares. A context spread down a column, or a Module spread along a row, can be seen at a glance.
- _Kind_: concept
- _Is a_: **View**
- _shows_: exactly one **Module Map** (Architecture)
- _shows_: any number of **Finding** (Checking)

**Architecture View**: A **View** that draws one **Diagram** of an **Architecture Model**. It keeps the **Selection**: when a **Bounded Context** is chosen, the **Element**s built for it stand out from the rest.
- _Status_: proposed
- _Kind_: concept
- _Is a_: **View**
- _shows_: exactly one **Diagram** (Architecture)

## Design decision

The local Site and published examples currently open in the Geographic Map View. Other map views and tree views can present the same model. No one view has priority in the language of the model. Start with the whole model or follow a link straight to a proposal. Keep the definition and the map together so a reader can check the meaning of a change before deciding on it.

The Model Map traces actual term relationships. The Context Map records the declared context relationships and the external systems. A term relationship that crosses a boundary is not drawn across it: it is counted at the Crossing, and the term it points at is shown there. An external system that has terms is drawn as an island of its own, apart from the bounded contexts.

## From other contexts

### Domain Modelling

- **Domain Model**
- **Bounded Context**
- **Nested Bounded Context**
- **Term**
- **Group**
- **Unreviewed**
- **Proposed**
- **Deprecated**
- **Term Relationship**
- **Verb**

### Authoring

- **Clarity Domain Model**

### History

- **Model Change**
- **Lineage**

### Architecture

- **Module**
- **Module Map**
- **Architecture Model**
- **Element**
- **Diagram**

### Checking

- **Finding**
- **Error**
- **Warning**
- **Design Warning**

### Map Geography

- **Bounded Context Boundaries**
- **Crossing**
- **Group Boundaries**

### Visibility

- **Level of Detail**

### Stewardship

- **Review**
