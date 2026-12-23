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

Indent each child under its parent in the same Glossary Map. For example, these three glossaries could live in separate packages.

```markdown title="GLOSSARY-MAP.md"
## Contexts

- [Viewing](packages/viewing/GLOSSARY.md) `viewing` (core)
  - [Map Geography](packages/geography/GLOSSARY.md) `geography` (core)
  - [Visibility](packages/visibility/GLOSSARY.md) `visibility` (core)
```

Map Geography and Visibility are siblings inside Viewing. Use two more spaces to put another context inside Visibility. The same convention works within `## To review`.

You can also leave the entries flat. Clarity looks for the nearest enclosing directory with a listed glossary. In Clarity’s own repository, Visibility lives at `packages/viewing/visibility/GLOSSARY.md`, so both ways give the same parent. A directory without a glossary adds no boundary. A second `GLOSSARY-MAP.md` starts a separate model.

If the map and folders give different parents, Clarity follows the map and reports [context-parent-mismatch](/Clarity/findings/#context-parent-mismatch). Run `clarity contexts` to check the result. See [what crosses a nested boundary](/Clarity/boundaries/#what-crosses-a-nested-boundary) and [try folding Viewing on the map](/Clarity/geographic-map-view/#explore-a-nested-context).

## Plan before the folders exist

Start with a Group when you are sorting Terms. Once Visibility needs its own language, open the Viewing page or select the Group on the map. In a local `clarity serve` session, press **E** and choose **Promote…** beside Visibility. The Group description becomes the context summary. Its Terms move together, and Clarity updates references and Outside Terms. Describe any dependency separately on the Context Map.

You can write the same model by hand. Indent the child in the map and link to its heading in the shared file.

```markdown title="GLOSSARY-MAP.md"
## Contexts

- [Viewing](viewing/GLOSSARY.md) `viewing`
  - [Visibility](viewing/GLOSSARY.md#visibility) `visibility`
```

```markdown title="viewing/GLOSSARY.md"
# Viewing

## Language

**Map**: A picture of the model.

## Nested contexts

### Visibility

**Item**: Something that can be shown or hidden.

**Edge**: A line between two **Item**s.
- _connects_: **Item**
```

Run `clarity terms visibility` to see Item and Edge. Viewing still owns Map. The two contexts follow the same [boundary rules](/Clarity/boundaries/#what-crosses-a-nested-boundary) as contexts in separate folders. The [format reference](/Clarity/spec/glossary-format/#plan-several-contexts-in-one-file) shows how to give the child its own Groups and Outside Terms.

When you have a directory for Visibility, select **Extract to Glossary…** on the child in Edit Mode. Choose an existing folder without a Glossary. The link now points to the new file. Visibility keeps its id, parent and Term ids. You can undo promotion and extraction separately.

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

## Keep a question open

Some words aren’t settled yet. Write what you still need to ask under `## Open questions`, after the terms.

```markdown title="routing/GLOSSARY.md"
## Open questions

- Swapped ship: whether a **Leg** is still one when another ship sails its **Voyage**.
  - _Asked of_: Voyage Scheduling
```

Start with a brief title and a colon. History knows the question by its title, so you can reword the rest without starting a new question. The question appears with every term it names in bold. When it’s answered, update the terms and delete the question. [History](/Clarity/history/#follow-a-question) keeps when it was asked and when it was settled.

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
