# Visibility

What the reader can see at each scale and how to reveal or fold parts of the map.

## Language

**Level of Detail**: How much of the **Model Map** is visible at a given scale, from bounded contexts through groups and terms to a selected term’s definition. A person can adjust individual regions with a **Fold**.
- _Status_: proposed
- _has_: any number of **Fold**

**Visibility Rule**: A choice about whether to hide, ghost, show or highlight an **Item** on the **Geographic Map View** at a given **Level of Detail**, for a **Selection** or while pointing at it. The part keeps its place on the map.
- _Status_: proposed
- _Kind_: policy
- _belongs to_: **Geographic Map View** (Viewing)
- _applies to_: **Item**
- _applies at_: **Level of Detail**

**Item**: A part of the **Model Map** that a **Visibility Rule** can hide, ghost, show or highlight independently.
- _Status_: proposed

**Edge**: An **Item** that connects two other Items on the map. A reader can hide an Edge while keeping both ends visible.
- _Status_: proposed
- _Is a_: **Item**

**Fold**: A choice to show a group or bounded context at a given **Level of Detail** by its name in the space its terms occupy. Folding a context folds its descendants in place and gathers their outward **Crossing**s at its boundary until it opens again.
- _Status_: proposed

**Term Fold**: A choice to show identifiers or other values on a term, or to summarise its types or states there. Each term keeps its own meaning and connections.
- _Status_: proposed
- _appears on_: exactly one **Model Map** (Viewing)

## From other contexts

### Viewing

- **Geographic Map View**
- **Model Map**
- **Selection**

### Map Geography

- **Crossing**
