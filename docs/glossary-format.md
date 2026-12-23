# The Glossary Format

The Glossary Format is the first Authored Format: the way a domain model is written in files that people and agents edit by hand.
It is Markdown that reads as a glossary on GitHub with no tooling, and that Clarity reads into the [Clarity Domain Model](model.md).

The Translator for it is [`packages/authoring`](../packages/authoring/src/glossary-format.ts).
Clarity's own model is written in it: start at [`GLOSSARY-MAP.md`](../GLOSSARY-MAP.md).

## Files

| File | Holds |
| --- | --- |
| `GLOSSARY-MAP.md` | The name of the domain, the list of glossaries and the Context Map. One per model. |
| `<somewhere>/GLOSSARY.md` | The language of the Bounded Context beside its code. Nested Bounded Contexts can share this file while their folders are being planned. |

`clarity init` writes a first map and a first glossary, and writes a map for glossaries that have none.

Every `GLOSSARY.md` below the map's directory must be listed in the map, with two exceptions.
A directory that has a `GLOSSARY-MAP.md` of its own holds another model and is left alone.
A path named under the map's `## Left out` heading is not part of the model.

## Nested Bounded Contexts

List each context once in `GLOSSARY-MAP.md`, with its own id. Indent a child under its parent to state the hierarchy directly. The files can live in sibling directories.

```markdown
## Contexts

- [Viewing](viewing/GLOSSARY.md) `viewing`
  - [Map Geography](geography/GLOSSARY.md) `geography`
  - [Visibility](visibility/GLOSSARY.md) `visibility`
    - [Filters](filters/GLOSSARY.md) `filters`
- [Checking](checking/GLOSSARY.md) `checking`
```

Map Geography and Visibility are siblings inside Viewing. Filters belongs to Visibility. Checking has no parent in this example.

1. **Read the list.** Each entry takes the nearest preceding entry with less indentation as its parent. Use two spaces per level. Equal indentation starts a sibling. A heading resets the list, so `## Contexts` and `## To review` have independent hierarchies.
2. **Fill in missing parents from directories.** For an entry without an enclosing list item, Clarity walks up from its glossary to the nearest directory with a listed Bounded Context Glossary. For example, `viewing/GLOSSARY.md` supplies the parent of a flat entry for `viewing/map/visibility/GLOSSARY.md` when `map/` has no glossary. Moving a line to the left margin restores this fallback.
3. **Check disagreements.** An explicit parent wins when the folders suggest a different one. Clarity reports `context-parent-mismatch` on the child’s line. A flat directory layout gives no competing parent and no warning. A combination that would make a context contain itself produces a `context-cycle` Error. Clarity drops the inferred link that closes the loop.

A Glossary at the model root can be a parent. External systems never participate in nesting. A subdirectory with its own `GLOSSARY-MAP.md` starts a separate model.

Containment creates no Context Relationship and grants no access to another context’s Terms. Declare Outside Terms for references to a parent, child or sibling and state dependencies under `## Relationships`. Keep ids stable when moving entries or files. Run `clarity contexts` to check the result.

### Plan several contexts in one file

A Group under `## Language` organises Terms within one language. When a Group needs its own definitions, give it a Bounded Context id in the map. The link can point at a heading in the same file while the code still shares a directory.

```markdown
## Contexts

- [Viewing](viewing/GLOSSARY.md) `viewing` (core)
  - [Visibility](viewing/GLOSSARY.md#visibility) `visibility` (core)
  - [Map Geography](viewing/GLOSSARY.md#map-geography) `geography` (core)

## Relationships

- **Visibility -> Viewing**: The Map on which Items appear.
```

In `viewing/GLOSSARY.md`, keep the file owner's Terms under `## Language`. Give each child a third-level heading under `## Nested contexts`.

```markdown
# Viewing

## Language

### Views

**Map**: A picture of the model.

## Nested contexts

### Visibility

**Item**: Something that can be shown on a **Map**.
- _appears on_: **Map** (Viewing)

**Edge**: A line between two **Item**s.
- _connects_: **Item**

#### From other contexts

##### Viewing

- **Map**

### Map Geography

How the map is laid out.

#### Language

##### Paths

**Crossing**: A path across a **Boundary**.
- _crosses_: **Boundary**

**Boundary**: The outline around one context.
```

- List the file once without a fragment. Only that context supplies the directory scope for code checks. Indent each heading link under its parent. The map sets the depth, so a grandchild also gets a `###` heading.
- Use the heading's slug as the fragment. For example, `### Map Geography` gives `#map-geography`. Its id can be shorter, as in `geography` above. Use unique headings. Clarity reports a missing or duplicate heading as an Error and warns about a heading left out of the map.
- Write a child's Terms directly under its title, or use `#### Language` with an optional summary above it and `#####` Groups below it. Write the child's Outside Terms under `#### From other contexts`, with one `#####` heading per source context. A new `##` heading returns to the file owner.
- Each context owns its Terms. Here `visibility/edge` relates to `visibility/item` locally. The reference to `viewing/map` crosses a boundary. `clarity terms viewing` lists only Map. Use `clarity crossing viewing visibility` to see what crosses.

In Edit Mode, **Promote…** on a Group moves its description and Terms into a nested context in the same file. The Group name supplies the new name and id. Term ids take the new context prefix. Clarity updates references and Outside Terms together. Add any Context Relationships explicitly.

When a folder is ready, use **Extract to Glossary…** on the nested context. Choose an existing folder in the model without a Glossary. Clarity writes a standalone `GLOSSARY.md` and replaces the fragment link while keeping the indentation and ids. To do this by hand, move the child's block into the new file, remove two `#` marks from each heading, and add `## Language` if it was implicit. Update the link and run `clarity lint`.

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

## From other contexts

### Voyage Scheduling

- **Voyage**: Here, only one that is still to sail.
```

- The `#` heading is the name of the context, and the paragraph under it is its summary.
- Terms live under `## Language`. A glossary can list them directly there or put all of them under `### Group` headings.
- A group may open with a description: a paragraph under its heading, before its first term, that says what its terms are about. Other terms may be named in **bold** in it. It is read from version 2; in version 1 it is reported as text that belongs to no term.
- The groups, and the terms of each, are written in Narrative Order: what the context is about first, then what that is made of, then what is done with it. A term is written after a term it is tied to, or straight before the term that uses it.
- A term is one paragraph: `**Name**: definition`. Other terms are named in **bold** in the definition, in the singular or the plural.
- Everything else said about a term is a list directly under it, with no blank line between, one fact to an item: `- _Key_: value`.

A glossary with nothing but terms and definitions is a valid one.
Any other `##` section is prose for people and is not read, so it is the place for what was considered and left out.
There are two exceptions: `## Open questions` and `## From other contexts`.

## Open questions

What is not settled about the language of a context is a list under `## Open questions`, after `## Language`.

```markdown
## Open questions

- Change of ship at a berth: whether it starts a new **Leg**.
- Swapped ship: whether a **Leg** is still one when another ship sails its **Voyage**.
  - _Asked of_: Voyage Scheduling
  - _Option_: It is one **Leg** on two **Voyage**s.
  - _Option_: It is two.
```

- Each list item is one question. It may run on over several lines, indented or not, until a blank line, a heading or the next item.
- Every term named in **bold** anywhere in it is a mention. The question is shown with each of those terms, in `clarity term`, on the Site and in the [History](history.md), so a question about how two terms stand to each other belongs to both.
- Each opens with a brief title and a colon. The title is what the question is known by: the question's id is the id of its context and a hash of the title, as `routing/4752d0ab`, whatever the bold, capitals and spacing. Reword the rest as you like and it is still the same question; write another title and it is another question. Choose a title that will last, and give no two questions of a context the same one. A title is at most 80 characters.
- The title may name terms in **bold**: `**Leg**: whether …` is a question whose title is Leg. Renaming a term keeps the question the same one, although its id changes with its title, as a term's own id does.
- A question with no title is still read, and reported as `untitled-question`. Two with one title are a `duplicate-question`. Both are Warnings.
- A question that names no term is about the context.
- A term of another context is declared under `## From other contexts`, as for a definition. `clarity declare` writes the line.
- `_Asked of_` names the context whose Domain Owner can answer, when it is not this one. Each `_Option_` is an answer put forward. Both may be left out, and both are indented under the question.
- A question is settled by taking it out. The History keeps the commit that asked it and the commit that settled it.
- Anything in the section that is not in the list is prose. Nothing written there is ever an Error, so a glossary that had such a section before Clarity read it is still read.
- A term may be Accepted and have an Open Question. The question changes nothing about its status.

A nested context in a shared file writes its own under `#### Open questions`.
The section is read in every version of the format.

## Outside Terms

A glossary declares every term it uses from another context, by name, under `## From other contexts` at its end.
That list is what lets one context be read on its own: it is everything the context takes from outside.

```markdown
## From other contexts

### Voyage Scheduling

- **Voyage**: Here, only one that is still to sail.
- **Port**

### Customs

- **Clearance**
```

- Each `###` heading is the name of the context the terms come from, or of an external system that has terms.
- Each item is the name of one term of that context, in bold, spelled as it is defined there.
- A note may follow the name after a colon. It says what the term means to this context, and it is not a second definition: the definition stays in the context that owns the term, and the Views show it beside the name.
- A name in bold in a definition, and the target of a relationship, is looked for among the context's own terms and then among the terms it declares, and nowhere else. So a word that two contexts each define never has to be guessed at: a context means its own, or the one it declares.

What the list gets wrong is reported:

| Code | Severity | Reported when |
| --- | --- | --- |
| `undeclared-outside-term` | warning | A term relates to, or a definition mentions, a term of another context that the glossary does not declare. |
| `unused-outside-term` | warning | A declared term is used by no relationship and no definition of the context. |
| `dangling-outside-term` | error | A declared term is not a term of the context it is declared from, or that context is not in the map. |
| `ambiguous-outside-term` | error | The same name is declared from two contexts. |
| `duplicate-outside-term` | warning | A term is declared twice from the same context. |
| `redundant-outside-term` | warning | A glossary declares a term from its own context. |

`clarity declare` writes the list from what the glossaries use, keeping every note already written, so it need not be kept by hand: state the relationship or write the mention, then run it.
`clarity terms <context>` prints the list with each definition, and `clarity crossing <context> <other>` prints everything that crosses between two contexts.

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

**Any other key is a verb**, and the item is a term relationship told by that verb:

```markdown
- _<verb>_: [quantity] **Target** [(Other Context)]
```

- The verb is the model's own, in plain words: `has`, `is sailed on`, `is charged to`. It is read without regard to case.
- The quantity is one of `exactly one`, `at most one`, `any number of`, `one or more`. It may be left out.
- The target is one term, in bold, spelled exactly as it is defined and in the singular.
- The name of another context, in brackets, follows the target when the target is defined there. It is required then and only then, so that a line never hides that it crosses a boundary. The target must also be declared under `## From other contexts`.

A line that reads as a term relationship is one: an allowed quantity or none, and one target in bold. Its key is the verb, whatever the word. `- _extends_: exactly one **Loan**` under **Renewal** says "A Renewal extends exactly one Loan", and is not a slip for `_Is a_`.

Two things are reported as a slip in a reserved key, with the error `unknown-annotation` and the key that was probably meant:

- **Another spelling of a reserved key**, even when a target in bold follows it. These are `is-a`, `isa`, `is an`, `is a kind of`, `state-of`, `is a state of`, `replaced-by`, `replacedby`, `use instead`, `superseded by`, `renamed-from`, `formerly`, `formerly called`, `previously`, `was called`, `old name`, `synonyms`, `do not use`, `type`, `deprecated` and `state`. None is a verb of a domain, and `- _is a kind of_: **Copy**` means `_Is a_`. It is an error and not a warning because the line would otherwise be read as a term relationship by verb, which is not what its author meant: the model would lose the kind, state or replacement and say nothing about it.
- **A key on a line that cannot be read as a term relationship**, when the key is near a reserved key in spelling, or is a word people write for one: `extends`, `kind of`, `type of`, `status of`, `supersedes`, `aliases`. So `- _extends_: Loan`, with no target in bold, is asked whether it means `_Is a_`.

A model may use any verb it needs. `clarity verbs` lists the verbs in use, most used first, with the term relationships that use each one and the other verbs that turn on the same word, so that a team can settle on fewer of them over time. The local site has the same list as a page.

Every term relationship reads back as a sentence (`clarity sentences`): "An Itinerary has one or more Legs."

## The map

```markdown
---
glossary-format: 3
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
- [Port Authority](port-authority/GLOSSARY.md) `port-authority`

## Relationships

- **Routing -> Voyage Scheduling**: Voyages and their schedules.
- **Routing <-> Booking**: The Route Specification.

## Left out

- `fixtures/` — Glossaries used as test data.
```

- `glossary-format` says which edition of this format the model's files are written in. It is written in the front matter: the lines between two lines of `---` at the very top of the map, above its title. It is stated there once, for the whole model, and never in a glossary. This document describes version 3. Version 2 added the map's `## To review` section, the status `unreviewed` and a group's description; a map that states version 1 and uses any of them is told to state a later one. Version 3 turned the relationships of the map round, took their patterns away, and added `## From other contexts` and external systems that have terms: see [Versions 1 and 2](#versions-1-and-2). `clarity --version` prints the versions the installed Clarity reads; the version of the Clarity package is counted apart from it. Where it is missing, the files are read as the newest version that reads them without an error.
- Only plain `key: value` lines of the front matter are read. Any line there that Clarity gives no meaning is left for other tools. A glossary may have front matter too; it is skipped.
- `checks` in the front matter names the [Checks](checks.md) to run against the code, separated by commas: `checks: avoided-words`. A key that begins with the name of a Check and a hyphen is an option of that Check: `avoided-words-skip: Path`. Without `checks`, no Check is run.
- A context is a link to its glossary, an id in backticks, and optionally a role in brackets: `core`, `supporting` or `generic`.
- A context under `## To review` is written as one under `## Contexts`, and is a context of the model like any other: its glossary is read, its terms are in the model, and relationships may name it. It is a context still under Review, as Migrate leaves every context it brings in. Its Design Warnings, the Warnings about how the model is designed rather than how its files are written, are held back: `clarity lint` shows one `under-review` Note for it instead, and `clarity review <context>` lists them. Its Errors, and the Warnings about the form of its files, are shown as usual. When it has no `unreviewed` term and no Design Warning left, lint says so with a `review-finished` Note, and its line moves to `## Contexts`. A term with `_Status_: unreviewed` in a context that is not under review is reported as an `unreviewed-term` Warning. The section is optional.
- The Design Warnings are `context-parent-mismatch`, `orphan-term`, `unrelated-mention`, `undefined-mention`, `avoid-collides`, `narrative-break`, `ungrouped-term`, `uses-deprecated`, `deprecated-without-replacement`, `relationship-points-downstream` and `renamed-from-current`.
- An external system is a name in bold, an id in backticks, and a summary after a dash. One whose words the model uses is written as a context is, as a link to a glossary and an id: see [External systems that have terms](#external-systems-that-have-terms).
- A relationship names the context that needs, then `->`, then the context that is needed, then a note of what crosses the boundary: `- **Routing -> Voyage Scheduling**: Voyages and their schedules.` It points the way a term relationship does, from the end that states it at what it needs.
- `<->` joins two contexts that each need the other. It is one relationship, and its ends may be written in either order.
- The arrows may also be written `→` and `↔`. `clarity upgrade` and the examples write `->` and `<->`, which any keyboard has.
- A relationship has no pattern. What kind of relationship it is can be read from its note and from what crosses: the term relationships and the mentions that run from the terms of one context to the terms of the other, which `clarity map` counts and `clarity crossing` lists.
- A term relationship that crosses a boundary points at the needed context. One that points at a term of a context that needs this one, and that this one is not said to need, is reported as a `relationship-points-downstream` Warning. Write the relationship with `<->` if each context does need the other.
- One end of a relationship may be the words `every other context`, in any case: `- **every other context -> Money**: Amounts and currencies.` It is read as one relationship for each context the map lists, other than the one named at the other end. External systems are not counted. Only one end may be written so, and the other end must be a context. No other words are read for it: `all contexts` is an Error that names the words to write.
- Two contexts with no relationship are not connected. A term of one that points at a term of the other is reported as an `unrelated-mention`.
- Something left out is a path in backticks, relative to the map, and a note of why after a dash. Glossaries at or below that path are not read and not reported as unlisted. The section is optional.

## External systems that have terms

An external system is something outside the model that the domain deals with: another company's service, a standard, a tool.
Where the model uses its words, the external system has a glossary of its own, and the map lists it under `## External systems` as a link:

```markdown
## External systems

- [Port Authority](port-authority/GLOSSARY.md) `port-authority`
```

Its glossary is written as any other is, with a `## Language` section.
It holds only the words the model takes from the external system, each defined as the external system defines it.
A context that uses one of them declares it under `## From other contexts` and relates to the external system in the map, exactly as it would with another context.

An external system is not one of the model's Bounded Contexts: its directory holds none of the model's code, `every other context` does not count it, and a term of it that nothing in the model uses is reported as `unused-external-term`.
The Geographic Map View draws each one as an island of its own, apart from the contexts.

## Versions 1 and 2

Versions 1 and 2 of the format wrote a relationship with the needed end first and one or more patterns in brackets: `- **Voyage Scheduling → Routing** (customer-supplier): Voyages.`
They had no `## From other contexts` section, and found a name that the context did not define in any other context that defined it.
An external system had no terms.
Version 2 differs from version 1 only in what it added: the map's `## To review` section, the status `unreviewed` and a group's description, all of which version 3 keeps.

Clarity still reads both, so that the History reaches back past the change. It reads them as follows.

- The direction is turned round: the first context named is the needed one.
- The patterns are dropped. `shared-kernel`, `partnership` and `unknown` are read as `<->`. `separate-ways` is read as no relationship.
- A word in the brackets that names no pattern, such as "translation", is reported as an `unrecognised-pattern` Warning.
- Outside Terms are not asked for, and a name is looked for as it was.
- A model on disk in version 1 or 2 is reported as an `old-format-version` Warning.

`clarity upgrade` rewrites a version 1 or version 2 model as version 3: it changes the front matter, rewrites each relationship, and writes each glossary's Outside Terms from what it uses. `clarity upgrade --dry-run` shows what would change. Every other line comes back as it was.

## What the Translator reports

Beyond the rules that hold for any format (listed in [model.md](model.md)), the Translator reports what only this format can get wrong.

| Code | Severity | Reported when |
| --- | --- | --- |
| `map-missing` | error | There is no `GLOSSARY-MAP.md`. Each glossary found is read as a context of its own. |
| `glossary-missing` | error | The map lists a glossary that is not there. |
| `glossary-unlisted` | warning | A `GLOSSARY.md` is not listed in the map. |
| `duplicate-context` | error | The map lists the same context id twice. |
| `context-parent-mismatch` | warning | A nested list item and its folder imply different parents. The list takes precedence. |
| `context-cycle` | error | Nesting from the map and from folders would put a context inside itself. |
| `unknown-format-version` | error | The map states a format version this Clarity does not read. |
| `old-format-version` | warning | The map states version 1 or 2. Run `clarity upgrade`. |
| `pattern-written` | error | A relationship of a version 3 map has a pattern in brackets. The relationship is not read, because the line may have been written the other way round. It is a warning where the front matter has `allow-patterns`, which is not read. |
| `format-version-misplaced` | warning | The format version is written as a line of the map, or in a glossary, and not in the front matter of the map. |
| `unknown-map-section` | error | The map has a list under a heading that is not Contexts, To review, External systems, Relationships or Left out. |
| `title-mismatch`, `summary-mismatch` | warning | The map and a glossary disagree about a context's name or summary. |
| `no-language-section` | error | A glossary has no `## Language` heading. |
| `ungrouped-term` | warning | A glossary uses `### Group` headings and a term is outside them. |
| `annotation-layout` | warning | A key is on a plain line and not a list item. `_Avoid_` on a plain line, as older glossaries have it, is still read and is reported once for the file. |
| `unknown-annotation` | error | A key is a slip in a reserved key. Either it is another spelling of one, such as `_is a kind of_`, or it looks like one and the line cannot be read as a term relationship, such as `_Staus_: proposed` or `_extends_: Loan`. A word such as `extends` on a line that reads as a term relationship is a verb, and is not reported. |
| `duplicate-annotation` | error or warning | A key that may be written once is written twice, or the same term relationship is stated twice. |
| `target-not-bold` | error | A term relationship does not name its target in bold. |
| `malformed-relation` | error | A term relationship names more than one term, has words between the key and the quantity, or has anything but a context after the target. The message gives the line to write instead. |
| `unknown-context` | error | The context in brackets after a target is not in the map. |
| `unqualified-target`, `redundant-qualifier` | warning | A target in another context is not followed by that context's name, or a target in this context is. |
| `replacement-without-deprecation` | warning | A term names a replacement but is not deprecated. |
| `prose-relationship` | warning | A sentence in a `## Relationships` section of a glossary joins two terms that no term relationship joins. The message suggests the line. |

## Renaming a term

```sh
clarity rename Leg Passage                 # the term called Leg, wherever it is
clarity rename Leg Passage -c routing      # the Leg of one context, when two contexts have one
clarity rename "Route plan" Itinerary --dry-run
```

The Translator's Writer rewrites every line of the model that names the term:

- the term's own line, `**Leg**: …`;
- every term relationship that points at it, in its own glossary and in others, with a context in brackets kept as it is;
- every line that declares it as an Outside Term of another context;
- `_Is a_`, `_State of_` and `_Replaced by_` lines that name it;
- every mention of it in bold in a definition or an Open Question, with a plural or possessive ending kept as it was written: `**Leg**s`, `**Legs**` and `**Leg**'s` become `**Passage**s`, `**Passages**` and `**Passage**'s`;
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
