---
title: Across a boundary
description: Say which Bounded Context needs which, declare the terms a context takes from outside and read everything that crosses.
---

A Bounded Context should read on its own. Two things make that possible: the Context Map says which context needs which, and each glossary lists the terms it takes from outside.

## Say which context needs which

A relationship in the Context Map is written from the context that needs to the context that is needed. A note says what crosses the boundary.

```markdown title="GLOSSARY-MAP.md"
## Relationships

- **Routing -> Voyage Scheduling**: Voyages and their schedules.
- **Tracking -> Routing**: Itinerary and Leg, against which Tracking decides Misdirected.
- **Locations <-> Booking**: Location, which every Origin and Destination names.
```

The arrow points the way a relationship between two terms points: from the end that states it at what it needs.

Three questions tell you which end is needed.

- **Whose change forces the other to change?** If Voyage Scheduling redefines Voyage, Routing must follow. Routing needs Voyage Scheduling.
- **Which glossary reads complete on its own?** The needed one. The other uses its words.
- **Whose terms point across?** The terms of the context that needs.

Write `<->` when each context needs the other. It is one relationship, and the two names may come in either order. Use it sparingly: two contexts that need each other can't change alone, and that's often a sign that the boundary is in the wrong place.

A relationship has no pattern. What kind of relationship it is shows in its note and in what crosses.

## Declare what a context takes from outside

A term that a context uses and another context defines is an Outside Term. The glossary declares each one by name, at its end, under the context it comes from.

```markdown title="routing/GLOSSARY.md"
## From other contexts

### Voyage Scheduling

- **Voyage**: Here, only one that is still to sail.
- **Carrier Movement**

### Booking

- **Cargo**
```

The name is enough. The definition stays in the context that owns the term, and `clarity terms routing` prints it beside the name. Add a note after a colon only where the word means something narrower here.

A name in bold, or the target of a relationship, is looked for among the context's own terms and then among those it declares. It's looked for nowhere else, so a word that two contexts each define never has to be guessed at.

You don't have to keep the list by hand. State the relationship or write the mention, then run `clarity declare`. It adds what is missing, takes out what is no longer used and keeps every note.

| Finding | Reported when |
| --- | --- |
| [`undeclared-outside-term`](/Clarity/findings/#undeclared-outside-term) | A term uses a term of another context that the glossary doesn't declare. |
| [`unused-outside-term`](/Clarity/findings/#unused-outside-term) | A declared term is used by nothing in the context. |
| [`dangling-outside-term`](/Clarity/findings/#dangling-outside-term) | A declared term isn't a term of the context it's declared from. |
| [`ambiguous-outside-term`](/Clarity/findings/#ambiguous-outside-term) | The same name is declared from two contexts. |

## What crosses a nested boundary

A [nested context](/Clarity/format/#nest-a-bounded-context) has its own language. A child inherits no definitions from its parent. The parent and siblings also have to declare any terms they use from the child. Nesting alone adds no dependency to the Context Map.

For example, **Item** belongs to Visibility. Its definition mentions **Model Map**, which belongs to Viewing. Visibility declares Model Map under `## From other contexts` beneath `### Viewing`. In the other direction, Viewing declares **Level of Detail** from Visibility and uses it in a Term Relationship.

Run `clarity crossing viewing visibility` in the Clarity repository. The mention of Model Map appears under **Visibility to Viewing**. The relationship from Model Map to Level of Detail appears under **Viewing to Visibility**. Each counts once in its own direction. To inspect a sibling boundary, run `clarity crossing geography visibility`.

## Read what crosses

Two things cross a boundary. A relationship crosses when its target is a term of another context. A mention crosses when a definition names a term of another context in bold.

`clarity map` counts both under each relationship of the Context Map.

```text
- Routing needs Voyage Scheduling: Voyage, Carrier Movement and Schedule, offered in one form to whoever needs to plan against them.
    Routing to Voyage Scheduling: 1 relationship, 2 mentions
```

`clarity crossing routing voyages` lists them, each way.

```text
# Routing to Voyage Scheduling: 1 relationship, 2 mentions

## Relationships
- A Leg is sailed on exactly one Voyage (Voyage Scheduling).

## Mentions
- The definition of Leg mentions Carrier Movement.
- The definition of Transshipment mentions Voyage.

# Voyage Scheduling to Routing: 0 relationships, 0 mentions
```

Read the counts as a check on the note. Many crossings one way and none the other is one context that needs another. Crossings both ways mean each needs the other, or a boundary in the wrong place.

## Keep relationships pointing at what is needed

A relationship is stated by the term it starts from, so its context must know what the target means. A relationship that crosses a boundary therefore points at the needed context.

```markdown
**Leg**: One stretch of an Itinerary.
- _is sailed on_: exactly one **Voyage** (Voyage Scheduling)
```

`clarity lint` holds every such relationship to the Context Map.

| The Context Map says | A relationship between terms of the two contexts |
| --- | --- |
| Nothing | Is reported as [`unrelated-mention`](/Clarity/findings/#unrelated-mention). |
| One context needs the other | May point at the needed context. One that points the other way is reported as [`relationship-points-downstream`](/Clarity/findings/#relationship-points-downstream). |
| Each needs the other, with `<->` or in two lines | May point either way. |

When a relationship points the wrong way, one of three things is true.

1. **It is stated at the wrong end.** State it from the other term. "A Cargo is assigned an Itinerary" in Booking becomes "An Itinerary is assigned to a Cargo" in Routing. `clarity term Cargo` still shows it, under "Related from".
2. **Each context needs the other.** Say so in the Context Map, with `<->`.
3. **The boundary is in the wrong place.** The terms that reach both ways may belong in one context.

## Give an external system its words

An external system is something outside the model that the domain deals with: another company's service, a standard, a tool. Where the model uses its words, give it a glossary and list it in the map as a link.

```markdown title="GLOSSARY-MAP.md"
## External systems

- **Customs Authority** `customs` — Clears cargo for import and export.
- [Port Terminal System](port-terminal-system/GLOSSARY.md) `port-terminal-system`
```

Write only the words the model takes from it, each as the external system defines it. A context then declares and uses them as it does another context's terms. [`unused-external-term`](/Clarity/findings/#unused-external-term) reports a term of an external system that nothing uses.

## Upgrade from version 1 or 2

Versions 1 and 2 of the format wrote the needed context first and a pattern in brackets: `- **Voyage Scheduling → Routing** (customer-supplier): Voyages.` They had no `## From other contexts` section.

Run `clarity upgrade --dry-run` to see what would change, then `clarity upgrade`. It turns each relationship round, drops the patterns and declares each glossary's Outside Terms. `shared-kernel`, `partnership` and `unknown` become `<->`. `separate-ways` becomes no relationship. Read the result before you commit it.
