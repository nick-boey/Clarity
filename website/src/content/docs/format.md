---
title: Files and terms
description: Organise glossaries, define a term and link two contexts.
---

A glossary belongs beside the code that uses its words. The map at the root of the repository lists the glossaries and explains how the contexts work together.

## Choose a boundary

In the [cargo example](/Clarity/examples/cargo/), Routing decides how cargo will travel. Voyage Scheduling decides when ships sail. The two groups share a schedule, but only Voyage Scheduling defines **Voyage**.

```markdown title="GLOSSARY-MAP.md"
---
glossary-format: 2
---

# Shipping

## Contexts

- [Routing](routing/GLOSSARY.md) `routing` (core)
- [Voyage Scheduling](voyages/GLOSSARY.md) `voyages` (supporting)

## Relationships

- **Voyage Scheduling → Routing** (customer-supplier): Voyages and their schedules.
```

Each link gives the name and file path. The short name in backticks is the ID you can pass to `clarity terms voyages`. Keep it stable when you move a file. The optional role tells readers which parts are central to the business.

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

Run `clarity map` to check the boundary and `clarity sentences routing` to check the wording. See [Relations](/Clarity/relations/) for quantities and [the specification](/Clarity/spec/glossary-format/) for every key and relationship pattern.
