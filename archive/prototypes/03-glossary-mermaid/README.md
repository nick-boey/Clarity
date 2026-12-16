# 03 — GLOSSARY.md + Mermaid

Terms and their definitions live in a standard `GLOSSARY.md`, one per Bounded Context.
The relations between terms live in Mermaid class diagrams, one under each group heading of that glossary, and the diagram source is the stored model: nothing generates it.
The contexts, the external systems and the Context Map live in `GLOSSARY-MAP.md` as Markdown lists, with a Mermaid flowchart beside them that is a checked picture and not a source.

## The format

```
model/
  GLOSSARY-MAP.md           contexts, external systems, the Context Map, the key to the arrows
  booking/GLOSSARY.md       one file per context, at the path the map gives
  routing/GLOSSARY.md
  …
```

### A context: `<context>/GLOSSARY.md`

````markdown
# Routing

How each Cargo will travel: the planned chain of Legs over scheduled Voyages …

## Language

### Itineraries

```mermaid
classDiagram
  direction LR
  Itinerary *-- "1..*" Leg
  Itinerary *-- "0..*" Transshipment
  Leg --> "1" `voyages/Voyage` : is sailed on
  Leg --> "1" `locations/Location` : loads at
  Leg --> "1" `locations/Location` : unloads at
  Transshipment --> Leg : joins two
  `Minimum Connection Time` --> Transshipment : limits
```

**Itinerary**: The planned journey of one **Cargo**: an ordered chain of **Leg**s that begins at its **Origin** and ends at its **Destination**.
An Itinerary is only a plan; it says nothing about what has actually happened to the cargo.
_Avoid_: Route Plan, Journey, Trip
_Kind_: value

**Minimum Connection Time**: The shortest gap allowed at a **Transshipment** between unloading from one **Leg** and loading onto the next.
_Kind_: policy
_Status_: proposed
````

The Markdown is the standard shape, read by `core/src/glossary-md.mjs`: a `# Title`, a summary paragraph, `## Language`, `### Group` headings, and `**Term**: definition` with other terms in bold.
Under a term, `_Avoid_`, `_Kind_` (default `concept`), `_Status_` (default `accepted`) and `_Replaced by_` (a term name, or `context/Name`) are the only annotation lines.
Kind, status and replacement are written here and nowhere else. A diagram shows none of them.

The diagram rules, which are all a linter needs:

1. **Where.** A model diagram is a ` ```mermaid ` block inside `## Language` whose first statement is `classDiagram`. There is at most one under each `###` heading (in a context without groups, one under `## Language`).
2. **What it holds.** Every relation whose *source* term is defined under that heading, and nothing else. A relation to a term of another group is drawn in the source's group; the target is named and needs no declaration.
3. **A class is a term, named by the term's own name.** One plain word is written bare (`Leg`); anything else goes in backticks (`` `Route Specification` ``, `` `UN/LOCODE` ``). There are no ids and no `class x["Label"]`.
4. **A term of another context** is written `` `context-id/Name` ``: `` `locations/Location` ``, `` `billing/Customer` ``, `` `locations/UN/LOCODE` ``. The context id is the one the map gives, so Booking's and Billing's `Customer` cannot be confused.
5. **One relation per line, source on the left:** `Source ARROW Target`, `Source ARROW "cardinality" Target`, and either with ` : label`. A space on both sides of the arrow.

   | Arrow | Mermaid calls it | Relation type | Read as |
   | --- | --- | --- | --- |
   | `A --\|> B` | inheritance | `is-a` | A is a kind of B |
   | `A *-- B` | composition | `has` | A has B |
   | `A --> B` | association | `references` | A refers to B |
   | `A ..\|> B` | realisation | `state-of` | A is a state of B |
   | `A ..> B` | dependency | `produces` | A produces B |

6. **Cardinality** is `"1"`, `"0..1"`, `"0..*"` or `"1..*"`, on the target end only.
7. **A label** is words: no `:`, `;`, `#`, `<`, `>`, quotes or backticks.
8. **`class Name`** on a line of its own shows a term of this heading that has no relation. It is how a term is declared to have none.
9. `direction LR|RL|TB|BT`, `%%` comments and blank lines are allowed and carry no data. Everything else that Mermaid accepts (class bodies, `<<stereotypes>>`, `note`, `namespace`, `style`, other arrows, a cardinality on the source end) is an error.
10. **Other diagrams are left alone:** any diagram that is not a `classDiagram`, any block outside `## Language`, and a class diagram whose first line is `%% illustration`.

### The map: `GLOSSARY-MAP.md`

```markdown
## Contexts
- [Booking](booking/GLOSSARY.md) `booking` (core)

## External systems
- **Port Terminal System** `port-terminal-system` — The operating systems run by terminal operators, …

## Map
(a ```mermaid flowchart: `booking -->|customer-supplier| routing`, `locations <-->|shared-kernel| booking`)

## Relationships
- **Booking → Routing** (customer-supplier): Cargo and its Route Specification go to Routing, …
- **Locations ↔ Booking** (shared-kernel): Location, which every Origin and Destination names.
```

The lists are the source of truth. The flowchart must show exactly the same ends, directions and patterns, and lint fails when it does not.
A context's summary lives under the title of its own glossary, not in the map.

### Why these choices

- **`classDiagram`** is the only Mermaid diagram with several kinds of arrow, a label and a cardinality on the same edge. I checked the alternatives by parsing them with Mermaid 11.17.2. A `flowchart` has no cardinality and one arrow family, so the type would have to share the label with the domain's verb; its node ids cannot hold a space, even in backticks, so every term would need an id as well as a name. An `erDiagram` demands a cardinality on both ends and a label on every relationship, and has no inheritance, so it would force data the model does not have and could not say `is-a`.
- **Where the mapping is forced.** `is-a` and `references` are what UML means by those arrows. `has` uses composition, which in UML also claims that the part dies with the whole; the Clarity Domain Model does not say that. `state-of` and `produces` have no UML arrow at all: I gave them the two dashed arrows left over (realisation and dependency), which is a convention of this format and nothing a UML reader would guess. Mermaid allows a cardinality on both ends; the model has one, so the source end is refused.
- **Inline, not `.mmd` files.** GitHub renders a fenced block inside Markdown and does not render a `.mmd` file, and a block under the group heading sits within a screen of the definitions it relates.
- **One diagram per group.** The largest has 12 boxes. One per context would have up to 22 boxes (Tracking) or 21 arrows (Handling).
- **Foreign terms by prefixed name, not by `namespace`.** Mermaid's namespaces do not scope names: two namespaces each holding `class Customer` yield one class (checked). The prefix is also exactly the `context/Name` form the core already resolves.
- **Kind and status in the glossary only.** They could be drawn (`<<entity>>`, a style for proposed terms), but then each would be written twice, or a term with no relation would need a class just to carry its kind.
- **The Context Map stays a list.** Each relationship carries a sentence or two on what crosses the boundary. As an edge label that is unreadable (I rendered it: four edges fill the page with text boxes). Splitting a relationship between an edge and a list would mean two sources for one fact. So the list holds all of it, and the flowchart is a picture that lint compares with the list edge by edge. This also puts the "middle path" (below) into the same prototype, next to the stored diagrams, where the two can be compared.

## Using it

```sh
node clarity.mjs lint                  # the generic rules plus the format's own (below)
node clarity.mjs term Leg              # and every other shared command: contexts, map, terms, sentences, review, stats, export, fidelity, serve
node clarity.mjs map-diagram           # the flowchart the lists call for; --write puts it into GLOSSARY-MAP.md
node generate.mjs                      # rewrite model/ from the canonical YAML
node --test

npm install                            # only for the next two: Mermaid and jsdom
node clarity.mjs mermaid-check         # every block through real Mermaid, compared with the adapter's reading
node clarity.mjs mermaid-check --render [dir]   # and rendered in headless Chromium; PNGs into dir
```

`lint`, and everything else that reads the model, needs no dependency and no `npm install`.

## Findings

### Fidelity

`node clarity.mjs fidelity`: **100.0%** (846 of 846 fields, 0 lint findings lost, 0 invented).
All 109 relations, with their types, labels and cardinalities, are stored in 19 diagrams; `lint` reports the same 5 warnings and 8 notes as the YAML baseline.

That figure needs these qualifications.

- Mermaid holds only the relations. Kind, status, replacement and avoided words are not in it by choice, and the description of a context relationship is not in it because an edge cannot hold it.
- Two of the five relation types are stored in arrows that mean something else to anyone who knows UML (see above).
- **Names Mermaid cannot hold.** Found by running names through Mermaid 11.17.2, not from its documentation. A name containing `<`, `>` or `~` is rewritten (`Type~T~` becomes `Type`, `<` becomes `&lt;`) or rejected. The lower-case words `note`, `link`, `class`, `click`, `style`, `namespace`, `callback`, `call`, `href`, `classDef`, `cssClass` and `o` are keywords; `note` and `link` fail even inside backticks. A term with such a name can be defined but cannot take part in a relation. The capitalised forms (`Note`, `Link`) are fine, so this bites rarely, but it is a data limit set by a drawing tool. The adapter reports it as `unsupported-name`.
- **Labels Mermaid cannot hold.** A label containing `:` or `;` is a parse error and `#35;` is rewritten as an entity. The adapter reports `unsupported-label`.
- `UN/LOCODE`, the two `Customer`s and the two `Leg → Location` relations with different labels all work.

Two things in `core/` had to be worked round, both in the adapter:

- `parseGlossary` does not expect a fenced block inside `## Language`: the closing fence is appended to the previous term's definition. `parseGlossaryMap` has no fence handling at all, so a block above the first `##` becomes part of the summary. The adapter blanks every fenced block, keeping line numbers, before it hands the text over. It also has to find the heading above each block itself, since the parser reports no positions for group headings.
- The core attaches a `shared-name` note to whichever of the sharing terms comes first, and `fidelity` compares notes by term id. An adapter that lists contexts in the map's order therefore sees "2 lost, 2 invented" for the same two findings. The YAML baseline lists contexts alphabetically by file name; this adapter sorts by context id to match.

### Reading it without tooling

**In a plain editor** the file reads top to bottom as heading, about ten lines of Mermaid, then the definitions. A relation line is close to a sentence: `` Leg --> "1" `voyages/Voyage` : is sailed on ``. The unlabelled ones are not: `` Unrouted ..|> `booking/Cargo` `` means nothing until the reader knows the five arrows, so each glossary ends with a four-line key and the map holds the full one.

**On GitHub** the block becomes a picture next to the definitions with no tooling at all. This is the format's one clear advantage, and for a small group it is a real one:

![The top of routing/GLOSSARY.md rendered as a GitHub page would show it](screenshots/routing-as-github-shows-it.png)

I could not look at GitHub itself from here. The screenshots are Mermaid 11.17.2 with its default settings in headless Chromium, in a page 880px wide laid out like GitHub's. GitHub pins its own Mermaid version; the format uses only backtick names, five arrows, quoted cardinalities, labels and `direction`, but that it renders there is untested.

What rendering all 21 blocks showed (`mermaid-check --render`):

- All 21 render. The 19 relation diagrams are legible: 2 to 12 boxes each, and the arrows can be followed.
- 7 of the 21 are wider than the page and are shrunk to fit: the largest group to 79%, the map to 75%. Text in those is small but readable.
- Every box has two empty compartments under its name, because Mermaid draws attributes and methods even when there are none. It wastes about half of each box. One extra line per diagram removes them under 11.17.2 (`%%{init: {"class": {"hideEmptyMembersBox": true}}}%%`); the adapter ignores such a line, but I left it out of `model/` because it is noise in every block and I cannot tell whether GitHub's version honours it.
- Labels sit on the middle of the arrow on an opaque patch and cover the bend they sit on. Where two arrows run to the same box (`loads at`, `unloads at`; `happened to`, `is kept for`) it takes a moment to see which label belongs to which. Cardinalities are in very small type.
- A foreign term looks like any other box; only its `context/` prefix marks it. With five of them (below) that is still clear enough.
- Direction matters and is a manual choice. Seven kinds of Handling Event drawn left to right gave a diagram 911px tall; `direction BT` gave 244px with the general term on top. The generator picks `BT` when most arrows are `is-a` or `state-of`. A person would have to notice and do the same.
- Layout is Mermaid's, and a change can move everything. Adding two relations to the Bookings diagram left it recognisable; that will not always be so.

The largest diagram, Tracking's Delivery group (12 boxes, 5 from other contexts, shrunk to 79%):

![Tracking's Delivery group](screenshots/tracking-delivery-largest.png)

The Context Map (11 boxes, 17 arrows) is the worst picture. It can be read, but two pairs of labels touch, the five shared-kernel arrows wrap round everything else, and it took several attempts at direction and edge order to get this far (top-to-bottom shrank to 46%). The order the edges are written in changes the layout, which is why the generator lists them by downstream end.

![The Context Map](screenshots/context-map.png)

**The hairball risk is real but was held off here** by the size of the groups, not by anything in the format. A group of twenty terms would be unreadable and the only remedy would be to split the group, which means the limits of a layout engine would be shaping the glossary's structure.

**In a pull request** the diff of a relation is one line of text, which reviews well. The picture is not diffed: a reviewer who wants to see the new diagram has to open the file.

One thing the standard shape itself does badly on GitHub: `_Avoid_`, `_Kind_` and `_Status_` lines are joined into the definition's paragraph, as the first screenshot shows.

### Writing and changing it

| Edit | Files | Lines changed | Left half done, the tooling says |
| --- | --- | --- | --- |
| Rename `Leg` to `Passage` | 4 | 36 (18 lines rewritten: 6 in diagrams, 12 of prose) | Renaming only the definition: 6 `unknown-class` errors (5 lines of Routing's diagram, 1 stub in Tracking), 7 `undefined-mention`, 1 `term-not-drawn`, 1 `orphan-term`. Not caught: "Leg" in plain prose, summaries and the map's descriptions. |
| Add `Hazardous Cargo` | 1 | 4 (2 in the glossary, 2 in the diagram) | Glossary only: `term-not-drawn` and `orphan-term` warnings. Diagram only: 2 `unknown-class` errors. |
| Move `Tracking ID` to Tracking | 2 | 12 (8 to move the term, 4 to re-point two relations) | Term moved, relations not: 2 `unknown-class` errors, one saying to write `` `tracking/Tracking ID` ``, and 1 `term-not-drawn`. |

After each complete edit `lint` was clean and `mermaid-check` passed.
After each half-done edit `mermaid-check` also passed: real Mermaid is content with a diagram that names a term nobody defines.

What was awkward:

- Every new term is two edits in two places in the file, in two syntaxes. Nothing is harder than in YAML, but nothing is easier either.
- The rename was one `sed` over word boundaries, because a class is named by its term and there are no ids to keep in step. Had the format used `class leg["Leg"]`, the usual Mermaid style, every rename would have left ids behind.
- A term's relations are not under the term. They are lines among the lines of its neighbours, in the block above. To see what `Leg` relates to I read the block and pick out the lines that start with `Leg`.
- Moving a term changes how every relation to it is written (`` `Tracking ID` `` becomes `` `tracking/Tracking ID` `` and the reverse). The linter finds each one, but a format with stable ids would not need them touched.

### Linting

The adapter reports these, each with a file and line. All are demonstrated in `test.mjs` on a broken scratch copy.

| Code | Severity | Fires when |
| --- | --- | --- |
| `unknown-class` | error | A diagram names a term the glossary lacks; a stub names a term its context does not define; a term of another context is written without its prefix (the message says which prefix); wrong case (the message suggests the name). |
| `relation-in-wrong-diagram` | error | A relation is drawn under a heading that does not define its source term. |
| `duplicate-relation` | error | The same source, type, target and label is drawn twice, in one diagram or two. |
| `foreign-source` | error | A relation starts at another context's term. |
| `unknown-arrow` | error | An arrow outside the five, with what to write instead (`<\|--`: source on the left). |
| `source-cardinality` | error | A cardinality on the source end. |
| `syntax` | error | Valid Mermaid that is not data: a class body, a stereotype, `class id["Label"]`, `note`, `namespace`; or a line Mermaid would misread, such as a two-word name without backticks. |
| `unsupported-name`, `unsupported-label` | error | A name or label Mermaid rewrites or rejects (see Fidelity). |
| `stray-class` | error | `class X` under a heading that does not define X. |
| `duplicate-diagram` | error | A second class diagram under one heading that is not marked `%% illustration`. |
| `term-not-drawn` | warning | A live term is in no relation and no `class` line says so on purpose. |
| `redundant-prefix` | warning | An own term written with its context id. |
| `unknown-annotation` | warning | An `_Key_:` line the format does not read, such as relations written as text. |
| `map-diagram-stale` | error | The map flowchart and the lists disagree: an edge missing, extra, turned round or labelled with another pattern; a node missing or misnamed. |
| `map-diagram-missing`, `title-mismatch`, `summary-in-two-places`, `unlisted-glossary`, `missing-glossary` | warning or error | The map and the glossaries disagree about what exists. |

A glossary term that appears in no diagram is a term with no relations, which is allowed, so it is a warning and not an error; `class X` acknowledges it. Deprecated terms are exempt. Without this rule, adding a term and forgetting the diagram would be silently valid.

**What the format's own tooling validates: syntax, and nothing else.** I broke a copy of the model in the ways the table above lists. The adapter reported 12 errors and 3 warnings. `mermaid-check` reported none, and every one of those diagrams would render on GitHub looking plausible. One case is worse than silent: Mermaid reads `Route Specification *-- Origin` without complaint as a class called `RouteSpecification`. So all checking of meaning is the adapter's, and Mermaid's contribution is to confirm that the picture will draw.

What `mermaid-check` does add: it parses each block with Mermaid's own parser (under Node, with jsdom standing in for the browser Mermaid expects), reads Mermaid's class database, and compares classes, arrows, cardinalities and labels with what the adapter's parser read. On `model/` the two agree on all 21 blocks. It was this comparison that found the names and labels listed under Fidelity, which no reading of the documentation had suggested.

What cannot be checked: whether a label is the right verb, whether "Leg" in unbolded prose is the term, and whether the picture is legible.

### For an agent

`node clarity.mjs stats`: 8 files, 800 lines, 34,106 bytes; the largest file is `booking/GLOSSARY.md` at 117 lines. The YAML baseline is 1,039 lines and 39,580 bytes. Of the 800 lines, 186 are inside Mermaid blocks.

**"What is X and what is it related to?"** With the CLI, `term X` answers it whatever the format. Without it, for `Leg`:

- its definition and its outgoing relations are in one group section of `routing/GLOSSARY.md`, about 30 lines, but the relations are in the block above the definitions and mixed with those of three other terms;
- relations *to* it from the same context are in that file's three blocks (the whole file is 95 lines, about 950 tokens);
- relations to it from other contexts need `grep -rn 'routing/Leg' model/`, which finds exactly the one line in Tracking, because a foreign term is always written the same way.

So: one file of about a hundred lines and one grep. That is workable, and the fixed spelling of foreign terms makes the grep exact. It is still more than a format that lists a term's relations under the term, where the first read answers the outgoing half completely.

**Writing it without running anything.** The subset is small and an agent that has read the ten rules will usually get it right. The risk is that it has not, and writes the Mermaid it already knows. Mermaid's own documentation writes inheritance as `Parent <|-- Child`, declares `class id["Label"]`, puts cardinalities on both ends and uses class bodies and stereotypes. Every one of those is valid Mermaid, renders, and is refused here. In this format knowing Mermaid well is a source of errors. The adapter's messages are written to turn each of those habits round, and `lint` takes 70 ms, so the loop is short; but it is a loop.

**The pull-request diff** of the three edits is above: one line per relation, definitions as prose lines, nothing generated.

### Tooling and dependencies

- Reading the model: no dependency. `adapter.mjs` is about 540 lines, of which the class-diagram parser is about 90 and the drift checks most of the rest.
- `load`, median of 5 fresh processes: **22 ms** for the first call (range 15 to 28), 3.5 ms for a second call in the same process. The YAML baseline measured the same way: 48 ms and 31 ms. `node clarity.mjs lint` end to end: 70 ms (baseline 168 ms).
- `mermaid-check` needs `mermaid` 11.17.2 and `jsdom` 26.1.0: 106 packages, 170 MB in `node_modules` (Mermaid alone is 84 MB). It takes 0.84 s: about 0.45 s to load Mermaid and jsdom, about 0.3 s to parse 21 blocks (median 15 ms a block).
- `mermaid-check --render` also needs Playwright's Chromium: 3.1 s, of which 0.45 s is launching the browser and 1.3 s rendering (median 59 ms a block). Mermaid cannot lay out a diagram under jsdom, so rendering needs a real browser.
- Mermaid parses under plain Node only with a DOM supplied: without jsdom, `mermaid.parse()` fails with `DOMPurify.addHook is not a function`.
- `node clarity.mjs serve --port 4603` was started against this adapter: the site loaded 86 terms in 19 ms, and an edit to a diagram line produced a `reload` event and the new `unknown-class` error within a second.

### What storing the relations in Mermaid buys over generating it

The core can already draw any model: `node clarity.mjs mermaid routing`. So the question is what is gained by making the drawing the source.

Gained:

- **The model can be seen on GitHub with nothing installed and nothing run.** No other property of this format is unique to it.
- A person who thinks in diagrams can edit the picture's source directly.

Lost:

- **The layout engine sets limits on the data.** Groups must stay small or the picture fails. Names and labels are restricted to what Mermaid's lexer tolerates. A direction has to be chosen per diagram.
- **A drawing language is being used as a data format.** It needs a second parser, a strict subset, and a list of valid-but-refused constructs longer than the list of accepted ones. Mermaid's own validator checks none of the meaning.
- **Two sources that must agree.** This turned out to be manageable: about twenty rules catch each kind of drift with a file and line. But all of that machinery exists only because the facts about one term were put in two places.

**The middle path** is what this prototype does for the Context Map, and it worked better there than the stored diagrams did for the terms. The relationships are written once, as text. The diagram beside them is committed, so GitHub still shows it with no tooling. Lint compares the two and fails when they differ, and one command rewrites the picture. Applied to the terms, that would mean relations written as text under each term, a generated Mermaid block per group kept fresh by lint, the same picture on GitHub, and none of the name, label or arrow restrictions reaching the data, because a generator can escape or abbreviate what a source format cannot. The cost is a generated block in the diff of every relation change, and a picture that is stale until someone runs the command, which lint would catch.

### Verdict

The strongest reason to choose this format is that a domain expert can open a glossary on GitHub and see the model drawn beside the definitions, with no tool, and for groups of up to a dozen terms those drawings are legible.
The strongest reason not to is that Mermaid is a drawing language being asked to be a data format: the five relation types fit only by convention, its validator accepts every semantic mistake I planted, an agent's knowledge of ordinary Mermaid leads it to write lines the format refuses, and the layout engine ends up limiting group sizes, names and labels.
Drift between the two sources, the risk I expected to be decisive, was not: it is fully lintable, at the price of most of a 540-line adapter.
The same zero-tooling view can be had by storing relations as text under each term and committing a generated, lint-checked Mermaid block, as this prototype already does for the Context Map; that keeps the one thing Mermaid is good for and drops the rest.
I would not store relations in Mermaid, and I would keep Mermaid as the committed picture.
