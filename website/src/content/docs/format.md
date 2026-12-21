---
title: Files and terms
description: Organise glossaries, define a term and relate two contexts.
---

A glossary belongs beside the code that uses its words. The map at the root of the repository lists the glossaries and says which context needs which.

## Choose a boundary

In the [cargo example](/Clarity/examples/cargo/), Routing decides how cargo will travel. Voyage Scheduling decides when ships sail. The two groups share a schedule, but only Voyage Scheduling defines **Voyage**.

```markdown title="GLOSSARY-MAP.md"
---
glossary-format: 3
---

# Shipping

## Contexts

- [Routing](routing/GLOSSARY.md) `routing` (core)
- [Voyage Scheduling](voyages/GLOSSARY.md) `voyages` (supporting)

## Relationships

- **Routing -> Voyage Scheduling**: Voyages and their schedules.
```

Each link gives the name and file path. The short name in backticks is the ID you can pass to `clarity terms voyages`. Keep it stable when you move a file. The optional role tells readers which parts are central to the business.

A relationship is written from the context that needs to the one that is needed, with a note of what crosses. Here Routing needs Voyage Scheduling.

## Nest a bounded context

Use a **Group** when readers need a shorter list of terms that share the same meanings. Use a **Nested Bounded Context** when a part of the work needs its own vocabulary. In Clarity, someone changing what the map displays needs precise meanings for **Item** and **Edge**. Visibility owns those definitions. People working on Map Geography can describe a **Crossing** without taking on all the vocabulary of Visibility.

List the glossaries together in the same map. Here is an excerpt from Clarity’s own model.

```markdown title="GLOSSARY-MAP.md"
## Contexts

- [Viewing](packages/viewing/GLOSSARY.md) `viewing` (core)
- [Map Geography](packages/viewing/geography/GLOSSARY.md) `geography` (core)
- [Visibility](packages/viewing/visibility/GLOSSARY.md) `visibility` (core)
```

Clarity looks up the directory tree for the nearest enclosing context’s glossary. Map Geography and Visibility are siblings inside Viewing. Directories with no glossary add no boundary. A second `GLOSSARY-MAP.md` starts a separate model.

Run `clarity contexts` to check how Clarity read the paths. If two contexts should be peers, put their glossaries in sibling directories and update their links, keeping their IDs. See [what crosses a nested boundary](/Clarity/boundaries/#what-crosses-a-nested-boundary) and [try folding Viewing on the map](/Clarity/geographic-map-view/#explore-a-nested-context).

## Define a term

```markdown title="voyages/GLOSSARY.md"
# Voyage Scheduling

When ships sail and which ports they visit.

## Language

### Sailings

**Voyage**: A scheduled journey by one vessel.
- _Avoid_: Trip, Sailing
- _Kind_: entity
- _Status_: proposed
```

Match the file title to the name in the map. Group terms under third-level headings inside `## Language`. Use the singular name in bold, a colon and a definition that someone who schedules voyages would recognise.

`_Avoid_` records tempting synonyms. `_Kind_` tells readers what the term represents. A term with no status is accepted, so explicitly mark draft definitions `proposed`.

## Refer to another context

In Routing, add this line immediately below the definition of Leg, without a blank line.

```markdown
- _is sailed on_: exactly one **Voyage** (Voyage Scheduling)
```

Then declare Voyage at the end of Routing's glossary, under the context it comes from. `clarity declare` writes these lines for you.

```markdown title="routing/GLOSSARY.md"
## From other contexts

### Voyage Scheduling

- **Voyage**
```

Run `clarity map` to check the boundary and `clarity sentences routing` to check the wording. See [Relationships between terms](/Clarity/relations/) for quantities, [Across a boundary](/Clarity/boundaries/) for what crosses between contexts and [the specification](/Clarity/spec/glossary-format/) for every key.
