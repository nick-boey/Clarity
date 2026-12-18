---
title: Context Map patterns
description: Say how two Bounded Contexts work together, and let Clarity hold the relations between their terms to it.
---

A relationship in the Context Map says that one Bounded Context depends on another. Its pattern says how the two work together. Clarity reads the pattern to know which way relations between the two contexts' terms may point.

```markdown
## Relationships

- **Voyage Scheduling → Routing** (open-host-service, conformist): Voyages and their schedules.
- **Booking → Routing** (customer-supplier): Cargo and its Route Specification.
- **Routing ↔ Tracking** (partnership): The Itinerary.
```

## Upstream and downstream

The upstream end is the one that is depended on. It is written first, before the `→`.

Three questions tell you which end that is.

- **Whose change forces the other to change?** If Voyage Scheduling redefines Voyage, Routing must follow. That makes Voyage Scheduling upstream.
- **Which glossary reads complete on its own?** The upstream's does. The downstream's needs the upstream's words.
- **Who sets the language at the boundary?** The upstream does, and the pattern says how much say the downstream has.

## The patterns

Each pattern speaks for one part of a relationship.

| Pattern | Speaks for | Meaning |
| --- | --- | --- |
| `open-host-service` | The upstream end | The upstream offers the same to every context that needs it. |
| `published-language` | The upstream end | The upstream publishes its terms in one fixed form for others to read. |
| `conformist` | The downstream end | The downstream takes the upstream's language as it is. |
| `anticorruption-layer` | The downstream end | The downstream translates the upstream's language into its own. |
| `customer-supplier` | How the two plan | The downstream has a say in what the upstream provides. |
| `partnership` | Both ends | The two contexts change together. Neither is upstream. |
| `shared-kernel` | Both ends | The two contexts share some terms, with one definition. Neither is upstream. |
| `separate-ways` | Both ends | A decision that the two contexts are not connected. |
| `unknown` | Both ends | The two are connected and nobody has yet decided how. |

Write a pattern that speaks for both ends with `↔`.

## One pattern for each end

A relationship may have several patterns, separated by commas. One says what the upstream end offers and another says how the downstream end receives it.

```markdown
- **Catalogue → Booking** (open-host-service, published-language, anticorruption-layer): Products and their prices.
```

One pattern is enough. Add a second only when it says something the first does not.

The patterns of one relationship must fit together. `clarity lint` reports [`patterns-disagree`](/Clarity/findings/#patterns-disagree) when they do not.

| Together | Finding | Why |
| --- | --- | --- |
| `conformist` and `anticorruption-layer` | Error | The downstream either takes the language as it is or translates it. |
| A pattern for both ends and any other | Error | `partnership`, `shared-kernel`, `separate-ways` and `unknown` stand alone. |
| `customer-supplier` and `conformist` | Error | A downstream with a say is not one that simply conforms. |
| `customer-supplier` and `open-host-service` | Warning | A host that serves everyone alike does not plan around one customer. |
| `customer-supplier` and `anticorruption-layer` | Warning | A customer with a say should not need to translate. |

## Patterns that must be allowed

`shared-kernel` and `partnership` tie two contexts so closely that neither can change alone. Each is sometimes right, and each is easy to reach for when a boundary is in the wrong place.

Clarity reports [`pattern-not-allowed`](/Clarity/findings/#pattern-not-allowed) as a Warning for every relationship that uses one, until the model allows that pattern. Allow it in the front matter of `GLOSSARY-MAP.md`.

```markdown
---
glossary-format: 1
allow-patterns: shared-kernel, partnership
---
```

Name only the patterns the Domain Owners have agreed to. A pattern that is allowed is allowed for every relationship in the model.

## Relations that cross a boundary

A relation is stated by the term it starts from, so its context must know what the target means. That makes the stating context the downstream one. A relation that crosses a boundary points upstream.

```markdown
**Leg**: One stretch of an Itinerary.
- _is sailed on_: exactly one **Voyage** (Voyage Scheduling)
```

`clarity lint` holds every such relation to the Context Map.

| The Context Map says | A relation between the two contexts |
| --- | --- |
| Nothing, or `separate-ways` | Is reported as [`unrelated-mention`](/Clarity/findings/#unrelated-mention). |
| One context is upstream | May point upstream. One that points downstream is reported as [`relation-points-downstream`](/Clarity/findings/#relation-points-downstream). |
| `partnership`, `shared-kernel` or `unknown` | May point either way. |
| Each is upstream of the other, in two relationships | May point either way. |

When a relation points downstream, one of three things is true.

1. **It is stated at the wrong end.** State it from the downstream term. "A Cargo is assigned an Itinerary" in Booking becomes "An Itinerary is assigned to a Cargo" in Routing. `clarity term Cargo` still shows it, under "Related from".
2. **Each context depends on the other.** Say so in the Context Map, with `partnership` or `shared-kernel`.
3. **The boundary is in the wrong place.** The terms that reach both ways may belong in one context.

## Patterns to be wary of

No pattern has been withdrawn since they were first described. Practice has grown warier of some.

- **Shared kernel** is the most cautioned. Keep the shared part very small.
- **Partnership** needs two teams that plan together. Without that, it becomes two contexts that block each other.
- **Conformist** is a concession. It is a good one when the upstream is a standard.
- **Customer–supplier** is not another way to say upstream and downstream. Use it only when the downstream has a say.
- **Anticorruption layer** costs work to keep. Use it when the upstream's language would harm your own.
