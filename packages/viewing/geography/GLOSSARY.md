# Map Geography

How the landscape locates each part of the model and shows what crosses its boundaries.

## Language

**Bounded Context Boundaries**: The fixed outer outlines of the **Bounded Context**s on a **Geographic Map View**. A **Nested Bounded Context** rises inside its parent with a boundary of its own. It stays in place when the context folds.
- _Status_: proposed

**Crossing**: The place on a **Bounded Context Boundaries** outline where a **Context Relationship** meets it. A parent and child share one Crossing on the child’s rim. A card there shows the **Context Relationship Metrics**. Other pairs have a path between their Crossings, with the card on the path. The wider the path, the more **Crossing Relationship**s it represents. Choosing the card or path shows the note of the Context Relationship and lists the Crossing Relationships and **Crossing Mention**s in each direction. When a term is chosen, the Crossing opens to show the **Outside Term**s that term uses, each with its definition in reach, so the reader need not leave the bounded context.
- _Status_: proposed
- _appears on the_: **Bounded Context Boundaries**
- _shows_: at most one **Context Relationship** (Domain Modelling)
- _shows_: any number of **Outside Term** (Domain Modelling)
- _shows the_: **Context Relationship Metrics** (Domain Modelling)

**Group Boundaries**: The fixed internal divisions between **Group**s in one **Bounded Context**. They separate related sets of terms that share the same context. Where a group reaches the edge of its context, it shares that outer boundary.
- _Status_: proposed

## From other contexts

### Domain Modelling

- **Bounded Context**
- **Nested Bounded Context**
- **Group**
- **Context Relationship**
- **Crossing Relationship**
- **Crossing Mention**
- **Context Relationship Metrics**
- **Outside Term**

### Viewing

- **Geographic Map View**
