# The Glossary Format

The Glossary Format is the first Authored Format: the way a domain model is written in files that people and agents edit by hand.
It is Markdown that reads as a glossary on GitHub with no tooling, and that Clarity reads into the [Clarity Domain Model](model.md).

The Translator for it is [`packages/authoring`](../packages/authoring/src/glossary-format.ts).
Clarity's own model is written in it: start at [`GLOSSARY-MAP.md`](../GLOSSARY-MAP.md).

## Files

| File | Holds |
| --- | --- |
| `GLOSSARY-MAP.md` | The name of the domain, the list of glossaries and the Context Map. One per model. |
| `<somewhere>/GLOSSARY.md` | The language of one Bounded Context. It is kept beside the code of that context. |

`clarity init` writes a first map and a first glossary, and writes a map for glossaries that have none.

Every `GLOSSARY.md` below the map's directory must be listed in the map, with two exceptions.
A directory that has a `GLOSSARY-MAP.md` of its own holds another model and is left alone.
A path named under the map's `## Left out` heading is not part of the model.

## A glossary

```markdown
# Routing

One paragraph that says what this context is about.

## Language

### Routes

How a **Cargo** is to get where it is going.

**Itinerary**: The way a **Cargo** is to travel, as an ordered list of **Leg**s.
- _Avoid_: Route plan, Path
- _Kind_: value
- _has_: one or more **Leg**

**Leg**: One stretch of an **Itinerary** on which the cargo stays aboard a single voyage.
- _Avoid_: Segment, Hop
- _is sailed on_: exactly one **Voyage** (Voyage Scheduling)
```

- The `#` heading is the name of the context, and the paragraph under it is its summary.
- Terms live under `## Language`, in `### Group` sections.
- A group may open with a description: a paragraph under its heading, before its first term, that says what its terms are about. Other terms may be named in **bold** in it. It is read from version 2; in version 1 it is reported as text that belongs to no term.
- The groups, and the terms of each, are written in Narrative Order: what the context is about first, then what that is made of, then what is done with it. A term is written after a term it is tied to, or straight before the term that uses it.
- A term is one paragraph: `**Name**: definition`. Other terms are named in **bold** in the definition, in the singular or the plural.
- Everything else said about a term is a list directly under it, with no blank line between, one fact to an item: `- _Key_: value`.

A glossary with nothing but terms and definitions is a valid one.
Any other `##` section is prose for people and is not read, so it is the place for what was considered and left out.

## Keys

Seven keys are reserved.

| Key | Value | Meaning |
| --- | --- | --- |
| `_Avoid_` | Words, separated by commas | Words that must not be used in place of this term. |
| `_Status_` | `unreviewed`, `proposed`, `accepted` or `deprecated` | Where the term stands. A term with no status is accepted. A term brought in by Migrate is `unreviewed` until Review takes it out of that state. |
| `_Replaced by_` | `**Term**` | For a deprecated term, the term to use instead. The deprecated term stays in the model. |
| `_Renamed from_` | Old names, separated by commas | Names this term used to go by. An old name is plain words, with the context it was in after it in brackets if that was another one: `Stretch` or `Sailing (Voyage Scheduling)`. It is what lets a term's history be followed across a rename. |
| `_Kind_` | `entity`, `value`, `event`, `action`, `state`, `role`, `policy` or `concept` | What sort of word the term is. Optional; a term with no kind is a concept. |
| `_Is a_` | `**Term**` | This term is a kind of that one. |
| `_State of_` | `**Term**` | This term is a state of that one. |

`_Status_`, `_Replaced by_` and `_Kind_` may each be written once for a term.

**Any other key is a verb**, and the item is a relation told by that verb:

```markdown
- _<verb>_: [quantity] **Target** [(Other Context)]
```

- The verb is the model's own, in plain words: `has`, `is sailed on`, `is charged to`. It is read without regard to case.
- The quantity is one of `exactly one`, `at most one`, `any number of`, `one or more`. It may be left out.
- The target is one term, in bold, spelled exactly as it is defined and in the singular.
- The name of another context, in brackets, follows the target when the target is defined there. It is required then and only then, so that a line never hides that it crosses a boundary.

A line that reads as a relation is a relation: an allowed quantity or none, and one target in bold. Its key is the verb, whatever the word. `- _extends_: exactly one **Loan**` under **Renewal** says "A Renewal extends exactly one Loan", and is not a slip for `_Is a_`.

Two things are reported as a slip in a reserved key, with the error `unknown-annotation` and the key that was probably meant:

- **Another spelling of a reserved key**, even when a target in bold follows it. These are `is-a`, `isa`, `is an`, `is a kind of`, `state-of`, `is a state of`, `replaced-by`, `replacedby`, `use instead`, `superseded by`, `renamed-from`, `formerly`, `formerly called`, `previously`, `was called`, `old name`, `synonyms`, `do not use`, `type`, `deprecated` and `state`. None is a verb of a domain, and `- _is a kind of_: **Copy**` means `_Is a_`. It is an error and not a warning because the line would otherwise be read as a relation by verb, which is not what its author meant: the model would lose the kind, state or replacement and say nothing about it.
- **A key on a line that cannot be read as a relation**, when the key is near a reserved key in spelling, or is a word people write for one: `extends`, `kind of`, `type of`, `status of`, `supersedes`, `aliases`. So `- _extends_: Loan`, with no target in bold, is asked whether it means `_Is a_`.

A model may use any verb it needs. `clarity verbs` lists the verbs in use, most used first, with the relations that use each one and the other verbs that turn on the same word, so that a team can settle on fewer of them over time. The local site has the same list as a page.

Every relation reads back as a sentence (`clarity sentences`): "An Itinerary has one or more Legs."

## The map

```markdown
---
glossary-format: 2
---

# Shipping

One paragraph that says what the domain is.

## Contexts

- [Routing](routing/GLOSSARY.md) `routing` (core)
- [Voyage Scheduling](voyages/GLOSSARY.md) `voyages` (supporting)

## To review

- [Booking](booking/GLOSSARY.md) `booking` (core)

## External systems

- **Customs** `customs` — The authority that clears cargo for import.

## Relationships

- **Voyage Scheduling → Routing** (customer-supplier): Voyages and their schedules.
- **Routing ↔ Booking** (partnership): The Route Specification.

## Left out

- `fixtures/` — Glossaries used as test data.
```

- `glossary-format` says which edition of this format the model's files are written in. It is written in the front matter: the lines between two lines of `---` at the very top of the map, above its title. It is stated there once, for the whole model, and never in a glossary. This document describes version 2. Version 2 added the map's `## To review` section and the status `unreviewed`; a map that states version 1 and uses either is told to state 2, and is otherwise read as before. `clarity --version` prints the versions the installed Clarity reads; the version of the Clarity package is counted apart from it. Where it is missing, the files are read as the newest version that reads them without an error.
- Only plain `key: value` lines of the front matter are read. Any line there that Clarity gives no meaning is left for other tools. A glossary may have front matter too; it is skipped.
- `checks` in the front matter names the [Checks](checks.md) to run against the code, separated by commas: `checks: avoided-words`. A key that begins with the name of a Check and a hyphen is an option of that Check: `avoided-words-skip: Path`. Without `checks`, no Check is run.
- A context is a link to its glossary, an id in backticks, and optionally a role in brackets: `core`, `supporting` or `generic`.
- A context under `## To review` is written as one under `## Contexts`, and is a context of the model like any other: its glossary is read, its terms are in the model, and relationships may name it. It is a context still under Review, as Migrate leaves every context it brings in. Its Design Warnings, the Warnings about how the model is designed rather than how its files are written, are held back: `clarity lint` shows one `under-review` Note for it instead, and `clarity review <context>` lists them. Its Errors, and the Warnings about the form of its files, are shown as usual. When it has no `unreviewed` term and no Design Warning left, lint says so with a `review-finished` Note, and its line moves to `## Contexts`. A term with `_Status_: unreviewed` in a context that is not under review is reported as an `unreviewed-term` Warning. The section is optional.
- The Design Warnings are `orphan-term`, `unrelated-mention`, `undefined-mention`, `avoid-collides`, `narrative-break`, `ungrouped-term`, `uses-deprecated`, `deprecated-without-replacement`, `relation-points-downstream` and `renamed-from-current`.
- An external system is a name in bold, an id in backticks, and a summary after a dash.
- A relationship names its upstream end, then its downstream end, then one or more patterns in brackets, then what crosses the boundary. `↔` joins the two ends of a symmetric pattern. The patterns are `customer-supplier`, `conformist`, `anticorruption-layer`, `open-host-service`, `published-language`, `shared-kernel`, `partnership`, `separate-ways` and `unknown`. Each is spelt one way, in lower case with hyphens. Any other spelling is an Error that names the one to write: "Customer–Supplier" is told `customer-supplier`, "shared kernel" `shared-kernel`, "ACL" `anticorruption-layer`. A word that is no pattern, such as "translation", is kept as written and reported as an `unrecognised-pattern` Warning that names the nearest one, until a Domain Owner chooses.
- Several patterns are separated by commas: `- **Catalogue → Booking** (open-host-service, anticorruption-layer): Products.` Each speaks for one part of the relationship: `open-host-service` and `published-language` for what the upstream end offers, `conformist` and `anticorruption-layer` for how the downstream end receives it, `customer-supplier` for how the two plan, and the patterns written with `↔` for both ends. Patterns that do not fit together are reported as `patterns-disagree`: two for the downstream end, a pattern for both ends with any other, and `customer-supplier` with `conformist` are each an Error.
- `allow-patterns` in the front matter names the patterns the model allows, of the two that must be allowed, separated by commas: `allow-patterns: shared-kernel, partnership`. Each ties two contexts so closely that neither can change alone, so a relationship that has one is reported as a `pattern-not-allowed` Warning until the pattern is named there. Any other word there is an Error.
- A relation that crosses a boundary points upstream: the context that states it is the one that needs the other's word. One that points at a term of a downstream context is reported as a `relation-points-downstream` Warning, unless a pattern written with `↔` joins the two contexts or each is upstream of the other in a relationship of its own.
- One end of a relationship may be the words `every other context`, in any case: `- **Money ↔ every other context** (shared-kernel): Amounts and currencies.` It is read as one relationship for each context the map lists, other than the one named at the other end. External systems are not counted. Only one end may be written so, and the other end must be a context. No other words are read for it: `all contexts` is an Error that names the words to write.
- `separate-ways`, written with `↔`, records a decision that two contexts are not connected. It relates nothing: a term of one that points at a term of the other is still reported. Two contexts with no relationship at all have not been decided either way.
- `unknown`, written with `↔`, says that two contexts are connected and nobody has yet decided how. It relates them like any other pattern, and is reported as a warning until a pattern is chosen.
- Something left out is a path in backticks, relative to the map, and a note of why after a dash. Glossaries at or below that path are not read and not reported as unlisted. The section is optional.

## What the Translator reports

Beyond the rules that hold for any format (listed in [model.md](model.md)), the Translator reports what only this format can get wrong.

| Code | Severity | Reported when |
| --- | --- | --- |
| `map-missing` | error | There is no `GLOSSARY-MAP.md`. Each glossary found is read as a context of its own. |
| `glossary-missing` | error | The map lists a glossary that is not there. |
| `glossary-unlisted` | warning | A `GLOSSARY.md` is not listed in the map. |
| `duplicate-context` | error | The map lists the same context id twice. |
| `unknown-format-version` | error | The map states a format version this Clarity does not read. |
| `format-version-misplaced` | warning | The format version is written as a line of the map, or in a glossary, and not in the front matter of the map. |
| `unknown-map-section` | error | The map has a list under a heading that is not Contexts, To review, External systems, Relationships or Left out. |
| `title-mismatch`, `summary-mismatch` | warning | The map and a glossary disagree about a context's name or summary. |
| `no-language-section` | error | A glossary has no `## Language` heading. |
| `ungrouped-term` | warning | A term is under no `### Group` heading. |
| `annotation-layout` | warning | A key is on a plain line and not a list item. `_Avoid_` on a plain line, as older glossaries have it, is still read and is reported once for the file. |
| `unknown-annotation` | error | A key is a slip in a reserved key. Either it is another spelling of one, such as `_is a kind of_`, or it looks like one and the line cannot be read as a relation, such as `_Staus_: proposed` or `_extends_: Loan`. A word such as `extends` on a line that reads as a relation is a verb, and is not reported. |
| `duplicate-annotation` | error or warning | A key that may be written once is written twice, or the same relation is stated twice. |
| `target-not-bold` | error | A relation does not name its target in bold. |
| `malformed-relation` | error | A relation names more than one term, has words between the key and the quantity, or has anything but a context after the target. The message gives the line to write instead. |
| `unknown-context` | error | The context in brackets after a target is not in the map. |
| `unqualified-target`, `redundant-qualifier` | warning | A target in another context is not followed by that context's name, or a target in this context is. |
| `replacement-without-deprecation` | warning | A term names a replacement but is not deprecated. |
| `prose-relationship` | warning | A sentence in a `## Relationships` section of a glossary joins two terms that no relation line joins. The message suggests the line. |

## Renaming a term

```sh
clarity rename Leg Passage                 # the term called Leg, wherever it is
clarity rename Leg Passage -c routing      # the Leg of one context, when two contexts have one
clarity rename "Route plan" Itinerary --dry-run
```

The Translator's Writer rewrites every line of the model that names the term:

- the term's own line, `**Leg**: …`;
- every relation that points at it, in its own glossary and in others, with a context in brackets kept as it is;
- `_Is a_`, `_State of_` and `_Replaced by_` lines that name it;
- every mention of it in bold in a definition, with a plural or possessive ending kept as it was written: `**Leg**s`, `**Legs**` and `**Leg**'s` become `**Passage**s`, `**Passages**` and `**Passage**'s`;
- a `_Renamed from_` item under the term, after `_Avoid_`, `_Status_` and `_Replaced by_`, so that [History](history.md) reads one term renamed and not one removed and another added. A term that already has the item has the old name added to it.

A mention is rewritten only where the model reads it as this term, so a term of the same name in another context is left alone.
Nothing else in a file changes: every other line, the line endings and any front matter come back byte for byte.

Words that are not in bold are never rewritten, because the same word may be ordinary English there: the map's notes of what crosses a boundary, summaries, prose sections, other terms' `_Avoid_` lists, and plain uses inside definitions. The command lists each such line so that a person can finish by hand.

The rename is refused, and nothing is changed, when the old name is not a term, when it is a term in more than one context and `-c` does not say which, when the new name is already a term in that context, and when the new name is an Avoided Word or a former name of another term in that context. Where the new name was one of the term's own Avoided Words, it is taken off that list.

After writing, the command reads the model again and prints any Error or Warning that was not reported before.

## Changes from the prototype

The format grew out of [prototype 02](../archive/prototypes/02-glossary-md/README.md), which is archived as it was built. Two things changed.

- **The verb is the key.** The prototype had five relation keys (`_Is a_`, `_Has_`, `_Refers to_`, `_State of_`, `_Produces_`) with an optional verb inside the value. Now `_Is a_` and `_State of_` are the only relation keys Clarity gives a meaning to, and every other relation is keyed by its verb. `- _Refers to_: is sailed on exactly one **Voyage**` becomes `- _is sailed on_: exactly one **Voyage**`.
- **`_Avoid_` is a list item** like every other key. The prototype kept it on a plain line under the definition.
