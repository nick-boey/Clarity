# Exploration

How a person finds a proposed term, sees where it fits and follows its connections without losing their place.

## Language

### Reading the model

**Geographic Map View**: A **View** that draws the **Model Map** as a landscape. Contour lines form plateaus around bounded contexts. **Bounded Context Boundaries** and **Group Boundaries** stay fixed as the reader folds regions or follows a proposal from the **Review Queue**.
- _Status_: proposed
- _Renamed from_: Standard View
- _Is a_: **View** (Viewing)
- _shows_: exactly one **Model Map**
- _shows the_: **Bounded Context Boundaries**
- _shows the_: **Group Boundaries**
- _shows_: any number of **Crossing**
- _shows_: exactly one **Review Queue** (Viewing)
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
- _shows_: at most one **Neighbourhood** (Viewing)
- _shows_: at most one **Timeline** (Viewing)
- _shows_: at most one **Sentence** (Viewing)

**Page View**: A **View** that presents the model as linked pages. Switching between the **Geographic Map View** and the Page View keeps the same **Selection**. A Group opens at its heading on the page for its Bounded Context.
- _Status_: proposed
- _Is a_: **View** (Viewing)
- _shows_: at most one **Selection**

### Reading the landscape

**Bounded Context Boundaries**: The fixed outer outlines of the **Bounded Context**s on a **Geographic Map View**. Each outline encloses the space where that context’s terms have their meaning. It stays in place when the context folds.
- _Status_: proposed

**Crossing**: The place on a **Bounded Context Boundaries** outline where a **Context Relationship** meets it. One path joins the Crossings of two bounded contexts, and stands for every **Crossing Relationship** and **Crossing Mention** between them. The path carries the **Context Relationship Metrics**, with an arrow for each direction and the name of the bounded context at an end that is out of view, and is drawn wider the more Crossing Relationships there are between the two. Choosing that path brings the note of the Context Relationship into reach, with the Crossing Relationships and Crossing Mentions listed in each direction. When a term is chosen, the Crossing opens to show the **Outside Term**s that term uses, each with its definition in reach, so the reader need not leave the bounded context.
- _Status_: proposed
- _shows_: at most one **Context Relationship** (Domain Modelling)
- _shows_: any number of **Outside Term** (Domain Modelling)
- _shows_: **Context Relationship Metrics** (Domain Modelling)

**Group Boundaries**: The fixed internal divisions between **Group**s in one **Bounded Context**. They separate related sets of terms that share the same context. Where a group reaches the edge of its context, it shares that outer boundary.
- _Status_: proposed

### Managing detail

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

- **Bounded Context**
- **Term**
- **Group**
- **Term Relationship**
- **Context Relationship**
- **Crossing Relationship**
- **Crossing Mention**
- **Context Relationship Metrics**
- **Outside Term**

### History

- **Model Change**

### Checking

- **Finding**

### Viewing

- **View**
- **Sentence**
- **Review Queue**
- **Neighbourhood**
- **Timeline**
