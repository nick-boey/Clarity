# 02 — GLOSSARY.md extended with relations

The model is Markdown and nothing else.
`model/GLOSSARY-MAP.md` holds the domain's name and summary, the list of Bounded Contexts, the external systems and the Context Map.
`model/<context id>/GLOSSARY.md` holds one context: the standard glossary (a heading, a summary, `## Language`, `### Group` headings, `**Term**: definition` paragraphs, `_Avoid_` lines), plus a short list under each term that states its kind, its status and its relations.
A glossary written in the standard format is already a valid file here, so existing glossaries can be taken over unchanged and given relations one term at a time.

## The format

### A glossary

```markdown
# Routing

How each Cargo will travel: the planned chain of Legs over scheduled Voyages that meets its Route Specification, and whether a Cargo currently has such a plan.

## Language

### Itineraries

**Itinerary**: The planned journey of one **Cargo**: an ordered chain of **Leg**s that begins at its **Origin** and ends at its **Destination**. An Itinerary is only a plan; it says nothing about what has actually happened to the cargo.
_Avoid_: Route Plan, Journey, Trip
- _Kind_: value
- _Has_: one or more **Leg**
- _Has_: any number of **Transshipment**

**Leg**: One stretch of an **Itinerary** on which the **Cargo** stays aboard a single **Voyage**, from the **Location** where it is loaded to the Location where it is unloaded, each with a planned time. A Leg may span several **Carrier Movement**s of that Voyage.
_Avoid_: Segment, Hop, Stage
- _Kind_: value
- _Refers to_: is sailed on exactly one **Voyage** (Voyage Scheduling)
- _Refers to_: loads at exactly one **Location** (Locations)
- _Refers to_: unloads at exactly one **Location** (Locations)

**Minimum Connection Time**: The shortest gap allowed at a **Transshipment** between unloading from one **Leg** and loading onto the next. Proposed: a **Route Candidate** with a tighter gap would not be offered, but how long the gap must be has not been agreed.
- _Status_: proposed
- _Kind_: policy
- _Refers to_: limits **Transshipment**
```

The standard part, unchanged:

1. `# Name` is the context's name, exactly as the map has it. The paragraph under it is the context's summary.
2. Terms live under `## Language`, each under a `### Group` heading. Groups are read in the order they appear.
3. A term is a paragraph that starts `**Name**: ` and carries its definition on one line. Other terms are written in bold where the definition mentions them; a plural ending goes outside the bold (`**Leg**s`).
4. `_Avoid_: word, word` goes on the line straight under the definition, with no bullet. It lists words that must not be used for the term.

The extension: a list directly under the term (after `_Avoid_`, no blank line), one fact per item, `- _Key_: value`.
A term with nothing to add has no list: an accepted concept with no relations is just `**Term**: definition`.

| Item | Meaning | Rules |
| --- | --- | --- |
| `- _Status_: proposed` | The term is `proposed` or `deprecated`. | At most one. Leave it out for an accepted term. |
| `- _Replaced by_: **Term**` | The term to use instead of a deprecated one. | At most one. Only the target. |
| `- _Kind_: entity` | `entity`, `value`, `event`, `action`, `state`, `role`, `policy` or `concept`. | At most one. Leave it out for `concept`. |
| `- _Is a_: **Term**` | This term is a kind of the target (`is-a`). | |
| `- _Has_: … **Term**` | Whole and part (`has`). | |
| `- _Refers to_: … **Term**` | An association without ownership (`references`). | |
| `- _State of_: **Term**` | This term is a state of the target (`state-of`). | |
| `- _Produces_: … **Term**` | This term produces the target (`produces`). | |

A relation's value is the rest of a sentence whose subject is the term above it:

```
[verb] [number] **Target** [(Other Context)]
```

- **Target** is the target's name exactly as it is defined, in bold, singular, with nothing after it but the brackets. `**UN/LOCODE**` needs no escaping: the name is whatever is between the asterisks.
- **number** is one of four phrases: `exactly one`, `at most one`, `any number of`, `one or more`. Leave it out when the number is not known or not interesting.
- **verb** is the domain's own verb, in plain words, used in place of the key's: `is sailed on`, `is identified by`, `joins two`. Leave it out when "has", "refers to" or "produces" is what the domain says.
- **(Other Context)** is the name of the context that defines the target, as the map lists it. It is required when the target is not defined in this file, and not allowed when it is.
- One relation per line. Two relations to the same target under different verbs are two lines.

So `- _Refers to_: is sailed on exactly one **Voyage** (Voyage Scheduling)` under **Leg** is read back by `clarity sentences` as "A Leg is sailed on exactly one Voyage (Voyage Scheduling)."
The order written by `generate.mjs` is Status, Replaced by, Kind, then the relations; the order is not checked.
Any other `## Section` in a glossary (example dialogues, notes) is left alone, with one exception described under Linting.

### The map

```markdown
# Cargo Shipping

A shipping line moves cargo between ports on behalf of its customers. …

## Contexts

- [Booking](booking/GLOSSARY.md) `booking` (core)
- [Voyage Scheduling](voyages/GLOSSARY.md) `voyages` (supporting)

## External systems

- **Port Terminal System** `port-terminal-system` — The operating systems run by terminal operators. …

## Relationships

- **Booking → Routing** (customer-supplier): Cargo and its Route Specification go to Routing. …
- **Locations ↔ Booking** (shared-kernel): Location, which every Origin and Destination names.
```

A context line is a link to its glossary, its id in backticks, and its role (`core`, `supporting`, `generic`) in brackets.
The context's summary is not repeated here: the paragraph that opens the glossary is the one read.
A relationship names the upstream end first, then `→` (or `↔` for `shared-kernel` and `partnership`), the downstream end, the pattern in brackets and what crosses the boundary.
Ends are named by the context's or external system's name.

## Using it

```sh
node clarity.mjs lint                 # generic rules and the format's own, each with file:line
node clarity.mjs term Leg             # one term: definition, relations in and out, mentions
node clarity.mjs sentences routing    # every relation as a sentence
node clarity.mjs fidelity             # compare with the canonical example
node clarity.mjs size                 # what the relations cost, file by file
node clarity.mjs migrate path/to/GLOSSARY.md   # try an existing standard-format glossary
node clarity.mjs serve --port 4602    # the local site
node generate.mjs                     # rewrite model/ from the canonical model
node --test                           # 37 tests
```

`migrate` takes one `GLOSSARY.md`, or a directory of them with or without a map, and changes nothing.
It reports three things: what must change for the file to be valid (for a standard-format file, nothing); what lint finds once the file is read as a model; and what the extension could now record.
On a ten-term sample written for this purpose (standard format, with a `## Relationships` section of sentences and an example dialogue):

```
library/GLOSSARY.md: 10 terms in 2 groups, 0 relations.

1. To be valid in the extended format
   Nothing has to change. The file is read as it stands.

2. What lint finds once it is read as a model
   warning orphan-term (4)
             "Shelf Mark" (Lending) takes part in no relation and no definition mentions it.  (GLOSSARY.md:15)
             …
   warning undefined-mention (2)
             The definition of "Member" mentions **Library Card**, which is not a term.  (GLOSSARY.md:19)
             …
   warning avoid-collides (1)
             "Hold" says to avoid "Loan", but "Loan" is a term in the same context.  (GLOSSARY.md:29)

3. What the extension could now record
   10 of 10 terms state no kind, so each reads as a "concept". …
   Definitions mention other terms 16 times. 16 of those pairs have no relation line: each is a relation waiting to be confirmed or dismissed.
     Loan mentions Copy, Member, Due Date
     …
   "## Relationships" holds 5 sentences that join two terms. As relation lines they might read (check each: the key is a guess):
     line 38: A **Title** has one or more **Copies**.
        under **Title**:  - _Has_: one or more **Copy**
     line 39: A **Loan** is for exactly one **Copy** and is made to exactly one **Member**.
        under **Loan**:  - _Refers to_: is for exactly one **Copy**
        under **Loan**:  - _Refers to_: is made to exactly one **Member**
     line 41: An **Overdue** Loan is a **Loan**.
        under **Overdue**:  - _Refers to_: loan is **Loan**
```

The last suggestion shows the limit: the lines are guesses from English, right for the plain sentences and wrong for the awkward ones.
A person or an agent has to confirm each.

The local site was checked: `node clarity.mjs serve --port 4602` loads the 86 terms and 109 relations, and with the adapter pointed at a scratch copy an edit to `routing/GLOSSARY.md` produced a `reload` event and the new `unknown-annotation` finding within about a second.

## Findings

### Fidelity

`node clarity.mjs fidelity` reports 100.0%: 846 of 846 fields match, no lint finding lost, none invented.
Nothing in the canonical model had to be left out or bent.

What the format cannot express, none of which the example needs:

- A definition or a summary of more than one paragraph. Both are read as one run of text.
- A verb that itself ends in one of the four number phrases, or contains Markdown.
- An avoid-word that contains a comma.
- A context summary that differs between the map and the glossary. There is one summary, and it lives in the glossary.

Two things had to be bolted on to the shared parser, both in `adapter.mjs`:

- The parser reads `_Key_: value` only at the start of a line. The adapter takes the bullet off each list item before handing the text over. The reason for the bullets is under the next heading.
- The parser strips the bold from `_Replaced by_` only at the two ends of the value, so `**Itinerary** (Routing)` comes back broken. The adapter reads that line itself.

### Reading it without tooling

In a plain editor a term is a few short lines and reads top to bottom: what it means, what not to call it, what it is, what it is related to.
The relation lines are close to what a domain expert would say, and each is one thing to agree with or dispute.
The awkward case is a relation that has both a type and a verb of its own: `- _Has_: is identified by exactly one **Tracking ID**` reads as "has: is identified by", which a reader has to learn to take as "a part of it, by which it is identified".

On GitHub this was rendered (GitHub-flavoured Markdown through pandoc, in Chromium) rather than assumed, and it changed the design.
Written the obvious way, as bare `_Key_: value` lines under the definition, the whole term renders as one paragraph: "…to the cargo. *Avoid*: Route Plan, Journey, Trip *Kind*: value *Has*: one or more **Leg** *Has*: any number of **Transshipment**".
One trailing `_Avoid_` survives that, which is why the standard format gets away with it; five or six facts do not.
The three ways out are two trailing spaces on every line (invisible, stripped by editors and commit hooks, easily dropped by an agent), a trailing backslash (ugly, and it breaks the shared parser), or a list.
The list was chosen: each fact renders as a bullet under the definition, the raw text stays clean, and a writer cannot get it subtly wrong.
The price is two bytes a line, a little vertical space, and the bullet-stripping mentioned above.

What a reader on GitHub does not get:

- No link from a relation to its target. `(Voyage Scheduling)` is text. Links were considered and left out: terms are paragraphs, not headings, so GitHub has no anchor to land on, and a link to the file alone costs about 30 bytes a relation for little.
- No outline of terms. GitHub's table of contents shows the groups, not the terms.
- No picture. The file says what is related to what; it does not show it. `clarity mermaid` and the local site draw it from the same lines.
- The map's context list is bare (name, id, role). Saying what each context holds there would repeat the glossary's opening paragraph, and the two would drift.

In a pull request the diff is line-based and clean: one relation is one line, and a definition is one line that GitHub highlights word by word.
The three edits below show what a reviewer would see.

### Writing and changing it

Each edit was made on a scratch copy of `model/`.
"Lines changed" is given twice.
The contract's formula (`grep -c '^[+-][^+-]'`) skips any changed line whose own text starts with `-` or `+`, which is every list item in this format, so the true count of removed and added lines is given beside it.

| Edit | Files | Lines changed (true: removed + added) | Contract formula | Caught when left half done |
| --- | --- | --- | --- | --- |
| Rename `Leg` to `Passage` | 3 | 30 (15 + 15) | 18 | Renaming only the defining line: 3 `dangling-relation` errors and 7 `undefined-mention` warnings, each at the line to fix. After replacing every `**Leg**`: nothing more is reported, though 7 lines still say "Leg" in plain prose. |
| Add `Hazardous Cargo` | 1 | 5 (0 + 5) | 1 | Brackets left off the Handling target: `unqualified-target`, with the corrected text. Keys written as `_Is-a_` and `_References_`: two `unknown-annotation` errors, each with "did you mean". A forgotten `_Status_` cannot be caught. |
| Move `Tracking ID` to Tracking | 2 | 12 (6 + 6) | 4 | Moving only the block: `dangling-relation` on the line in Tracking that still says `(Booking)`, and `unqualified-target` on the line in Booking that now needs `(Tracking)`. |

The rename is one search for `**Leg**` (11 hits in 2 files, relation lines and definitions alike, because both write the name the same way) and one for the bare word (8 hits, of which `_Avoid_: Leg, Sector` under Carrier Movement must be left alone).
The add is a four-line block typed in one place:

```diff
+**Hazardous Cargo**: A **Cargo** whose contents need special handling under dangerous-goods rules.
+- _Status_: proposed
+- _Is a_: **Cargo**
+- _Refers to_: restricts **Handling Activity** (Handling)
```

The move is a cut and paste of the term's block (four lines out, four in) and two one-line edits to the brackets, both pointed out by lint.

What was awkward:

- Plain-prose mentions. Definitions, summaries and the map's descriptions name terms without bold ("its last Leg must unload", "Itinerary and Leg"). No tool sees those, in this format or any other that keeps prose.
- The brackets are a second place that knows which context a term lives in. A move has to fix them. Lint finds every one, but they are still edits.
- After the move, the map still says that Tracking ID crosses from Booking to Tracking, and the definition still says "when it is booked". Nothing can catch that.

### Linting

The format's own rules, all reported by the adapter with a file and a line, each demonstrated on a scratch copy and covered by `test.mjs`:

| Code | Severity | Fires when |
| --- | --- | --- |
| `unknown-annotation` | error | A key is not one of the nine. Says "did you mean" for slips (`_Hass_`) and for the model's own words (`_References_`, `_Is-a_`, `_Contains_`). |
| `target-not-bold` | error | A relation or `_Replaced by_` names its target without bold, or as a link. |
| `malformed-relation` | error | Two targets on one line; a plural ending (`**Leg**s`); a number written as `1..*` or "zero or more"; words after the target. Each says what to write instead. |
| `unknown-context` | error | The brackets name a context the map does not list, with "did you mean". |
| `unqualified-target` | warning | The target is defined only in another context and the line does not say so. |
| `redundant-qualifier` | warning | The brackets name the file's own context. |
| `duplicate-annotation` | error / warning | `_Kind_`, `_Status_` or `_Replaced by_` twice (error); the same relation twice (warning). |
| `replacement-without-deprecation` | warning | `_Replaced by_` on a term that is not deprecated. |
| `annotation-layout` | warning | An extension line that is not a list item (it would run into the paragraph on GitHub); `_Avoid_` as a list item, or after the list. |
| `syntax` | error / warning | Text after a term's annotations; an annotation with no term above it; a malformed line in the map. |
| `ungrouped-term` | warning | A term under `## Language` but under no `### Group`. |
| `no-language-section` | error | A glossary with no `## Language` heading, whose terms would otherwise vanish silently. |
| `glossary-missing` | error | The map lists a glossary file that does not exist. |
| `glossary-unlisted` | warning | A `GLOSSARY.md` exists that the map does not list. |
| `title-mismatch` | warning | A glossary's `# heading` is not the name the map gives its context. |
| `summary-mismatch` | warning | The map describes a context in other words than its glossary does. |
| `duplicate-context`, `unknown-map-section`, `map-missing` | error | The map lists an id twice; a list sits under a heading the map does not know (`## Context relationships`); there is no map. |
| `prose-relationship` | warning / info | The old habit. A `## Relationships` section holds a sentence joining two terms that no relation line joins (warning, with a suggested line), or sentences that only repeat relation lines (info: they can go). |

The generic rules then do the rest: a misspelt target is a `dangling-relation` at the relation's line, an invalid kind or status is an `invalid-value`.

What cannot be checked: whether a verb is the right one, whether a missing `_Status_` was meant, and anything said in plain prose.
There is no schema or third-party validator for this format; everything it validates is in `adapter.mjs` (about 580 lines).

### For an agent

Size, from `node clarity.mjs size`.
"Standard only" is the same file with every line the extension adds taken out, so the difference is exactly the cost of kind, status and relations.

| File | Terms | Relations | Standard only (lines / bytes) | With relations (lines / bytes) | Grew by (lines / bytes) | YAML baseline (lines / bytes) |
| --- | --- | --- | --- | --- | --- | --- |
| `booking/GLOSSARY.md` | 15 | 17 | 46 / 3,396 | 79 / 4,426 | 72% / 30% | 148 / 5,708 |
| `routing/GLOSSARY.md` | 11 | 16 | 37 / 2,602 | 64 / 3,444 | 73% / 32% | 116 / 4,478 |
| `voyages/GLOSSARY.md` | 12 | 13 | 40 / 2,189 | 66 / 2,980 | 65% / 36% | 115 / 3,984 |
| `handling/GLOSSARY.md` | 14 | 21 | 43 / 2,865 | 78 / 4,067 | 81% / 42% | 140 / 5,492 |
| `tracking/GLOSSARY.md` | 15 | 20 | 46 / 3,558 | 80 / 4,713 | 74% / 32% | 150 / 6,153 |
| `billing/GLOSSARY.md` | 13 | 17 | 41 / 2,483 | 72 / 3,411 | 76% / 37% | 127 / 4,570 |
| `locations/GLOSSARY.md` | 6 | 5 | 24 / 1,306 | 36 / 1,594 | 50% / 22% | 57 / 1,923 |
| All glossaries | 86 | 109 | 277 / 18,399 | 475 / 24,635 | 71% / 34% | 853 / 32,308 |
| `GLOSSARY-MAP.md` | | | 40 / 4,456 | 40 / 4,456 | | 178 / 7,272 |

The whole model is 515 lines and 29,091 bytes, against 1,031 lines and 39,580 bytes of YAML.
(`clarity stats` says 523 lines because the core counts one more than `wc -l` for each file.)

Where the extra 6,236 bytes went: 109 relation lines, 4,685 bytes (43 bytes each); 76 `_Kind_` lines, 1,232 bytes; 13 `_Status_` and `_Replaced by_` lines, 319 bytes.
`_Kind_` is the poorest value for its space: it is on 76 of 86 terms, often as a list of its own with one item, and says the least.

So, per term: 214 bytes and 3.2 lines in the standard format, 286 bytes and 5.5 lines with relations.
Rendered on GitHub the page grows by 70% in height, from about 98 to about 166 pixels a term.
Extrapolating in a straight line, which assumes definitions as long as these (about 190 bytes) and 1.3 relations a term:

| One file of | Standard only | With relations | Rendered height |
| --- | --- | --- | --- |
| 50 terms (a real context) | 160 lines, 10 KB | 280 lines, 14 KB, about 3,600 tokens | about 9 screens |
| 150 terms | 480 lines, 31 KB | 830 lines, 42 KB, about 10,700 tokens | about 28 screens |
| 280 terms (a real single-file glossary) | 900 lines, 59 KB | 1,550 lines, 78 KB, about 20,000 tokens | about 52 screens |

A model with more relations a term costs 43 bytes for each; at 2.5 relations a term the growth in bytes is nearer 50% than 34%.
A glossary with shorter definitions than these will see a larger percentage for the same absolute cost.

The owner's worry, then, in numbers.
Relations add about a third to the bytes and about 70% to the line count and the scroll length.
That is real, and it is not what makes a file unwieldy: the 280-term file is already 900 lines and 59 KB before a single relation is written.
A 50-term context with relations is smaller than that file is today.
The extension makes a per-context split matter sooner; it does not create the need for one.

Splitting.
One file per context is what the map gives, and it is the only split the format has.
Up to about 150 terms (40 KB, 10,000 tokens) a file can still be read whole by an agent; for a person on GitHub anything past 50 terms is already a long scroll, helped only by the group headings.
A split by group inside one context is not supported and was not needed here.
A context that seems to need it has more than 150 terms, and is more likely two contexts than one that wants two files.
What the format cannot do is help with a 280-term glossary that has not yet been divided into contexts: that is a modelling job, and until it is done the file stays one 78 KB file.

How much must be read to answer "what is X and what is it related to?".

- What X is and what X points at: the term's own block, about 290 bytes, found with one search for `**X**:`. This is the format's best property. Everything the term says is in one place.
- What points at X: a search for `**X**` over `model/`. For `Leg` that is 11 lines and 2.5 KB; for `Cargo`, the busiest term, 66 lines and 12.8 KB, because every hit in a definition returns the whole one-line definition.
- A hit on a relation line does not say whose it is. `routing/GLOSSARY.md:12:- _Has_: one or more **Leg**` names the target and not the subject; the subject is some lines above. An agent has to ask for context lines or open the file. This is the cost of putting relations under the term rather than writing them as whole sentences.
- With the tool, `clarity term Cargo` answers the whole question in 2.1 KB, with incoming relations as sentences.

How easy it is to write validly without running anything.
The term block for `Hazardous Cargo` was written by hand from the rules above and was valid first time, which is one author's experience and not a measurement.
The slips most likely from an agent that knows the Clarity Domain Model are its own words for the keys (`_References_`), UML numbers (`1..*`), a plural on the target (`**Leg**s`, which is right in a definition and wrong in a relation), a forgotten `(Context)`, and a bare line instead of a list item.
None of them is silent: each is reported with the text to write instead.
The silent failures are the ones no format catches: the wrong verb, the wrong number, a relation not written at all.

### The alternative that was rejected

Some glossary skills already write relationships as a block of sentences, and that layout was considered as the format:

```markdown
## Relationships

- An **Itinerary** has one or more **Leg**s.
- A **Leg** is sailed on exactly one **Voyage** (Voyage Scheduling).
- A **Route Candidate** is a kind of **Itinerary**.
```

It reads better as a block, it gives a person the model of a context at a glance, and every search hit is a whole sentence with both ends named.
It was rejected for four reasons.

1. A sentence cannot say which type a relation is once it uses the domain's own verb. "A Cargo is identified by exactly one Tracking ID" may be `has` or `references`. Keeping the type needs a tag or a fixed list of verbs, at which point it is no longer plain English.
2. A term's facts end up in two places: kind and status with the term, relations at the bottom of the file. Adding or moving a term touches two hunks, and "what is X" needs two reads.
3. It has to be parsed as English: articles, plurals (`**Copies**`), which bold word is the subject. The `migrate` command does this for old files and guesses wrong on the awkward sentences.
4. It is larger: the subject is repeated on every line. The 109 relations take about 6.1 KB as sentences against 4.7 KB as lines under their terms.

Nothing is lost by the choice: `clarity sentences` prints that block from the relation lines.
The format has one way to state a relation, and a `## Relationships` section left in a file is flagged by `prose-relationship` until its sentences are lines.

### Tooling and dependencies

Nothing to install: Node 22 and the shared core.
No `package.json`, no dependencies, no build step, no third-party validator.
`load` takes 14 ms on a first call in a fresh process (median of 5 runs; the YAML baseline takes 39 ms) and 2.2 ms once warm.
A whole `node clarity.mjs lint` takes about 45 ms.
On a synthetic model of 1,032 terms in 84 files (310 KB) `load` takes 18 ms warm, and load with the core's checks 143 ms.

Gaps found in `core/`, each worked round in the adapter and left alone as the contract asks:

- `parseGlossary` does not take `- _Key_: value` as an annotation; it appends the line to the definition.
- `_Replaced by_` loses its target when anything follows the bold (`**Itinerary** (Routing)`).
- `_Kind_`, `_Status_` and `_Replaced by_` come back without a line number and the last one wins, so a duplicate cannot be seen and `invalid-value` points at the term's line, not the annotation's.
- Text after `_Avoid_`, `_Kind_` or `_Status_` is appended to the definition with no warning; the warning fires only after a key the parser does not know.
- A file with no `## Language` heading yields no terms and no diagnostic; in the map, a list under an unknown heading is ignored without one.
- `shared-name` is attached to whichever sharing term loads first, and `fidelity` compares findings by term, so loading contexts in the map's order "lost" two findings and "invented" two. The adapter hands terms over in path order to match the baseline.
- `relationSentence` puts an article after a verb that ends in a number word: "A Transshipment joins two a Leg."
- The CLI dies with an `EPIPE` stack trace when its output is piped to `head`.
- `stats` counts one line too many per file.
- The contract's line-count formula skips changed list items, as noted above.

### Verdict

The strongest reason to choose it: it is the format the owner already has, it reads on GitHub with nothing installed, and about 1,000 existing terms are valid in it today, so relations can be added one term at a time with `migrate` and lint showing what is missing.
It is also smaller than the YAML baseline (29 KB against 40 KB), keeps everything a term says in one place, and loses nothing from the canonical model.
The size worry is partly borne out: relations add a third to the bytes and 70% to the lines and the scroll, so a file that was comfortable at 80 terms is comfortable at about 50, and a single 280-term file becomes worse than it already is.
The strongest reason not to choose it: the file says how the words relate but does not show it.
A reader of the raw Markdown still has to hold the model in their head, incoming relations are found only by searching, and the picture the owner was missing exists only once the tooling draws it.
If the files must be understandable with no tooling at all, this format does not get there on its own.
