# Exploration

How a person finds a proposed term, sees where it fits and follows its connections without losing their place.

## Language

### Reading the model

**Standard View**: Clarity’s map-first interface for people. The **Model Map** stays in place while a person reads a definition, works through the **Review Queue** or checks how a term has changed.
- _Status_: proposed
- _Is a_: **View** (Viewing)
- _shows_: exactly one **Model Map**
- _shows_: exactly one **Review Queue** (Viewing)
- _shows_: any number of **Finding** (Checking)
- _shows_: any number of **Model Change** (History)

**Model Map**: A spatial view of the model where each **Bounded Context** has a place, each **Group** divides that space and paths show **Relation**s between terms. Following a path takes the reader to the other term.
- _Status_: proposed
- _shows_: any number of **Bounded Context** (Domain Modelling)
- _shows_: any number of **Group** (Domain Modelling)
- _shows_: any number of **Term** (Domain Modelling)
- _shows_: any number of **Relation** (Domain Modelling)
- _shows_: any number of **Bundled Route**
- _has_: at most one **Selection**
- _has_: exactly one **Level of Detail**

**Selection**: The term, group or bounded context a person is inspecting. Choosing a term brings its definition and **Neighbourhood** into reach, along with its **Timeline** when history is available.
- _Status_: proposed
- _shows_: at most one **Neighbourhood** (Viewing)
- _shows_: at most one **Timeline** (Viewing)

### Managing detail

**Level of Detail**: How much of the **Model Map** is visible at a given scale, from bounded contexts through groups and terms to a selected term’s definition. A person can adjust individual regions with a **Fold**.
- _Status_: proposed
- _has_: any number of **Fold**

**Fold**: A choice to show a group or bounded context by its name in the space its terms occupy. Its connections meet at the centre until it opens again.
- _Status_: proposed

**Bundled Route**: A shared stretch of path for **Relation**s crossing between the same pair of bounded contexts. Each relation keeps its own endpoints and direction.
- _Status_: proposed
- _shows_: one or more **Relation** (Domain Modelling)

## Design decision

Use the Standard View for the local Site and published examples. Start with the whole model or follow a link straight to a proposal. Keep the definition and the map together so a reader can check the meaning of a change before deciding on it.

The Model Map traces actual term relations. The Context Map records declared dependencies, integration patterns and external systems. Inspect a bounded context to read those declarations even when no term relation crosses its boundary.
