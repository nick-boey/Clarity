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

**Geographic Map View**: A **View** that draws the **Model Map** as a landscape. Contour lines form plateaus around bounded contexts. **Bounded Context Boundaries** and **Group Boundaries** stay fixed as the reader folds regions or follows a proposal from the **Review Queue**.
- _Status_: proposed
- _Renamed from_: Standard View
- _Is a_: **View**
- _shows_: exactly one **Model Map**
- _shows the_: **Bounded Context Boundaries**
- _shows the_: **Group Boundaries**
- _shows_: any number of **Crossing**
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
- _has_: exactly one **Level of Detail**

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

**Bounded Context Boundaries**: The fixed outer outlines of the **Bounded Context**s on a **Geographic Map View**. Each outline encloses the space where that context’s terms have their meaning. It stays in place when the context folds.
- _Status_: proposed

**Crossing**: The place on a **Bounded Context Boundaries** outline where a **Context Relationship** meets it. One path joins the Crossings of two bounded contexts, and stands for every **Crossing Relationship** and **Crossing Mention** between them. The path carries the **Context Relationship Metrics**, with an arrow for each direction and the names of both bounded contexts, and is drawn wider the more Crossing Relationships there are between the two. Choosing that path brings the note of the Context Relationship into reach, with the Crossing Relationships and Crossing Mentions listed in each direction. When a term is chosen, the Crossing opens to show the **Outside Term**s that term uses, each with its definition in reach, so the reader need not leave the bounded context.
- _Status_: proposed
- _shows_: at most one **Context Relationship** (Domain Modelling)
- _shows_: any number of **Outside Term** (Domain Modelling)
- _shows_: **Context Relationship Metrics** (Domain Modelling)

**Group Boundaries**: The fixed internal divisions between **Group**s in one **Bounded Context**. They separate related sets of terms that share the same context. Where a group reaches the edge of its context, it shares that outer boundary.
- _Status_: proposed

**Level of Detail**: How much of the **Model Map** is visible at a given scale, from bounded contexts through groups and terms to a selected term’s definition. A person can adjust individual regions with a **Fold**.
- _Status_: proposed
- _has_: any number of **Fold**

**Visibility Rule**: A choice about whether to hide, ghost, show or highlight part of the **Geographic Map View** at a given **Level of Detail**, for a **Selection** or while pointing at it. The part keeps its place on the map.
- _Status_: proposed
- _Kind_: policy
- _belongs to_: **Geographic Map View**

**Fold**: A choice to show a group or bounded context by its name in the space its terms occupy. Its connections meet at the centre until it opens again.
- _Status_: proposed

**Term Fold**: A choice to show identifiers or other values on a term, or to summarise its types or states there. Each term keeps its own meaning and connections.
- _Status_: proposed
- _appears on_: exactly one **Model Map**


## Design decision

The local Site and published examples currently open in the Geographic Map View. Other map views and tree views can present the same model. No one view has priority in the language of the model. Start with the whole model or follow a link straight to a proposal. Keep the definition and the map together so a reader can check the meaning of a change before deciding on it.

The Model Map traces actual term relationships. The Context Map records the declared context relationships and the external systems. A term relationship that crosses a boundary is not drawn across it: it is counted at the Crossing, and the term it points at is shown there. An external system that has terms is drawn as an island of its own, apart from the bounded contexts.

## From other contexts

### Domain Modelling

- **Domain Model**
- **Bounded Context**
- **Term**
- **Group**
- **Unreviewed**
- **Proposed**
- **Deprecated**
- **Term Relationship**
- **Verb**
- **Context Relationship**
- **Crossing Relationship**
- **Crossing Mention**
- **Context Relationship Metrics**
- **Outside Term**

### Authoring

- **Clarity Domain Model**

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
