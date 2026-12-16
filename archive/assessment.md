# Assessment: five ways to store a domain model

This compares five on-disk formats for a Domain-Driven Design model: its Bounded Contexts, the terms of each context's language, the relations between terms, and the Context Map.
Each format was prototyped against the same example and measured the same way.

## Recommendation

**Store the model as `GLOSSARY.md` files extended with relations ([prototype 02](prototypes/02-glossary-md/README.md)). Treat every diagram, and every other format, as something generated from it.**

1. **Source of truth: Markdown.** One `GLOSSARY.md` per Bounded Context plus a `GLOSSARY-MAP.md`, in the standard shape, with relations written as list items under each term. It was the smallest format, it lost nothing, it needs no dependencies, and a glossary in the existing standard format is already a valid file, so existing glossaries can be adopted as they are and given relations a term at a time.
2. **One model behind every view.** Adapters read files into the [Clarity Domain Model](../docs/model.md); lint, the CLI and the local site work only on that. This is the part of the prototypes most worth keeping: it is what made five formats comparable, and it means the on-disk format can change later without touching a view.
3. **Diagrams are generated, not stored.** Both diagram formats reached the same conclusion independently: a drawing language is a good renderer of a model and an awkward store for one. Where a picture on GitHub is wanted, commit a generated Mermaid block and have lint fail when it is stale (prototype 03 already does this for the Context Map). Offer LikeC4 as an optional generated view layer for teams that want its browser.
4. **Not CML.** It models software design, not language, and a third of the example had to be carried in strings and comments that no Context Mapper tool reads.

The reasoning is below, followed by what this assessment cannot tell you and the decisions that are still open.

## How the formats were compared

All five prototypes store the same domain: cargo shipping, with 7 contexts, 86 terms, 109 relations (32 crossing a context boundary), 4 external systems and 17 Context Map relationships.
The example has [deliberate flaws](../examples/cargo-shipping/README.md#deliberate-flaws) so that the linter has real findings to report.

Each prototype is an adapter from its files to the Clarity Domain Model, and was held to the same tests:

- **Fidelity.** `clarity fidelity` compares the loaded model with the canonical one field by field (846 fields) and checks that lint reports the same findings.
- **Three edits**, each made on a scratch copy and left half done to see what the tooling catches: rename a term, add a term with two relations, move a term to another context.
- **The format's own tooling**, where it has any, run against the example: Context Mapper 6.12, Mermaid 11.17, LikeC4.
- **Size, speed and dependencies**, measured.

Every prototype reached 100% fidelity, so no format is ruled out for being unable to hold the model.
The differences are in what it costs to get there, what the files are like to read and change, and what each format's own tools add.

## Scorecard

| | 00 YAML | 01 CML | 02 Glossary + relations | 03 Glossary + Mermaid | 04 Glossary + LikeC4 |
| --- | --- | --- | --- | --- | --- |
| Fidelity | 100% | 100% | 100% | 100% | 100% |
| Held natively by the format | all of it | about two thirds; the rest in `hint` strings and comments | all of it | all, with two of five relation types by convention | relations and kinds; cardinality borrows `technology` |
| Files / lines / bytes | 8 / 1,031 / 39.6 kB | 8 / 822 / 32.5 kB | **8 / 515 / 29.1 kB** | 8 / 792 / 34.1 kB | 17 / 1,219 / 44.3 kB |
| Sources that must agree | one | one | one | two in one file | two files per context |
| Readable on GitHub with nothing installed | as plain text | as plain text, no highlighting | **yes, as a document** | **yes, with pictures** | glossary yes, relations as plain text |
| A non-developer could review the raw file | no | no | **yes** | definitions yes, arrows need a key | definitions yes, relations no |
| Existing standard glossaries are valid as they stand | no | no | **yes** | yes (no relations yet) | yes (no relations yet) |
| Rename a term: files / lines changed | 4 / 34 | 4 / 34 | **3 / 30** | 4 / 36 | 6 / 38 |
| Add a term: files / lines | 1 / 9 | 1 / 6 | **1 / 5** | 1 / 4 | 2 / 6 |
| Move a term: files / lines | 2 / 18 | 2 / 11 | 2 / 12 | 2 / 12 | 4 / 12 |
| Adapter code to read and lint the format | 50 lines | 1,156 lines | 767 lines | 790 lines | 339 lines + LikeC4 |
| Runtime dependencies | `yaml` | none | **none** | none | LikeC4, 205 MB |
| Load and check, cold | 39 ms | 19 ms | **14 ms** | 22 ms | 734 ms (54 ms cached) |
| Format's own validator catches model mistakes | n/a | syntax only by default | n/a | no: every broken copy still parsed | kinds and references yes; no rename, no cardinality |
| Format's own viewer | none | context map and UML, without definitions | GitHub's Markdown | GitHub's Mermaid | **dev server and relationship browser** |

Bold marks the best result in a row where one stands out.

## The same term in each format

`Leg`, from the Routing context: a definition, three words to avoid, and three relations to terms in two other contexts.

**00 YAML**

```yaml
  - name: Leg
    group: Itineraries
    kind: value
    definition: >-
      One stretch of an **Itinerary** on which the **Cargo** stays aboard a single **Voyage**, from
      the **Location** where it is loaded to the Location where it is unloaded, each with a planned
      time. A Leg may span several **Carrier Movement**s of that Voyage.
    avoid: [Segment, Hop, Stage]
    relations:
      - { type: references, target: voyages/Voyage, label: is sailed on, cardinality: "1" }
      - { type: references, target: locations/Location, label: loads at, cardinality: "1" }
      - { type: references, target: locations/Location, label: unloads at, cardinality: "1" }
```

**01 CML**

```
"One stretch of an **Itinerary** on which the **Cargo** stays aboard a single **Voyage**,
 from the **Location** where it is loaded to the Location where it is unloaded, each with a
 planned time. A Leg may span several **Carrier Movement**s of that Voyage."
ValueObject Leg {
	hint = "avoid=Segment|Hop|Stage"
	- Voyage voyage required -- "is sailed on"
	- Location loadsAt required -- "loads at"
	- Location unloadsAt required -- "unloads at"
}
```

**02 Glossary with relations**

```markdown
**Leg**: One stretch of an **Itinerary** on which the **Cargo** stays aboard a single **Voyage**, from the **Location** where it is loaded to the Location where it is unloaded, each with a planned time. A Leg may span several **Carrier Movement**s of that Voyage.
_Avoid_: Segment, Hop, Stage
- _Kind_: value
- _Refers to_: is sailed on exactly one **Voyage** (Voyage Scheduling)
- _Refers to_: loads at exactly one **Location** (Locations)
- _Refers to_: unloads at exactly one **Location** (Locations)
```

**03 Glossary + Mermaid** (the diagram sits under the group heading, above the definitions)

````markdown
```mermaid
classDiagram
  direction LR
  Itinerary *-- "1..*" Leg
  Leg --> "1" `voyages/Voyage` : is sailed on
  Leg --> "1" `locations/Location` : loads at
  Leg --> "1" `locations/Location` : unloads at
```

**Leg**: One stretch of an **Itinerary** on which the **Cargo** stays aboard a single **Voyage**, …
_Avoid_: Segment, Hop, Stage
_Kind_: value
````

**04 Glossary + LikeC4** (two files)

```markdown
**Leg**: One stretch of an **Itinerary** on which the **Cargo** stays aboard a single **Voyage**, …
_Avoid_: Segment, Hop, Stage
```

```
leg = value 'Leg' {
  -[references]-> voyages.voyage 'is sailed on' { technology '1' }
  -[references]-> locations.location 'loads at' { technology '1' }
  -[references]-> locations.location 'unloads at' { technology '1' }
}
```

## Format by format

Each prototype's README has the full findings; these are the points that decide.

### 00 — YAML ([findings](prototypes/00-yaml/README.md))

For: the cheapest to build tooling for (a 50-line adapter), loses nothing, agents write it reliably, clean line-per-relation diffs.

Against: it is a list of records. GitHub shows it as highlighted text with asterisks in it, and a relation has to be decoded in the reader's head. A person who owns the domain but does not write code will not review it, so the local site becomes the only human view. It is also the largest of the single-source formats.

Verdict: the right baseline, and a fair choice only if the site is accepted as the sole way people read the model.

### 01 — Context Mapper Language ([findings](prototypes/01-cml/README.md))

For: the Context Map is where CML is strongest, and `Booking [S]->[C] Routing` under two lines of prose reads better than any other format's map. Definitions, four of eight term kinds, `is-a` and plain references are native. A term is one exact token everywhere, so searching for uses is precise. The files are 18% smaller than the YAML.

Against:

- **It models design, not language.** 32 of 86 terms have a kind CML has no construct for, 43 of 109 relations a type it has no construct for, and every status, replacement, avoid-word and relationship description sits in a `hint` string or a comment. The official parser discards the comments.
- **Its own tools show less than the raw file.** Context Mapper's generated views (context map, PlantUML) leave the definitions out. Its stock `validate` checks syntax only; a full check needed a 190-line Java harness.
- **It works against a core DDD idea.** The tool warns when the same word is used in two contexts, and links a reference to the wrong one of two same-named terms.
- **Names are code.** `EstimatedTimeOfArrival`, every reference needs an invented attribute name, about 300 reserved words include `Service`, `Event` and `state`, and imports are kept by hand.
- **The ecosystem is a JVM research project** whose strengths (service decomposition, contracts, refactorings) are for generating software from a model.

On the question that prompted this option, whether CML is better for agents to read: no. Reading is on a par with Markdown at about the same size. Writing has more silent rules, and the checker an agent needs is the prototype's own reader, not Context Mapper.

Verdict: not a store. Worth at most an exporter, for a team that already uses Context Mapper.

### 02 — `GLOSSARY.md` with relations ([findings](prototypes/02-glossary-md/README.md))

For:

- **Smallest, complete, no dependencies.** Half the lines of the YAML, 100% fidelity, 14 ms to load.
- **A file in the standard format is already valid.** The extension is nine keys under a term, each a list item. Nothing has to be converted before the linter can be pointed at an existing glossary, and relations can be added one term at a time.
- **The stored text is close to the sentence a person would dispute.** `- _Has_: one or more **Leg**` is what `clarity sentences` prints, minus its subject.
- **Everything a term says is in one place**, found with one search, about 290 bytes.
- **Mistakes are loud.** The likely slips (`_References_`, `1..*`, a plural target, a missing context) each produce a diagnostic naming the text to write instead.

Against:

- **It says how words relate but does not show it.** There is no picture, and no link from a relation to its target. Incoming relations are found only by searching, and a search hit on a relation line does not name whose relation it is. The understanding of the model as a whole still comes from the tooling.
- **A relation with both a type and a verb reads oddly**: `- _Has_: is identified by exactly one **Tracking ID**`.
- **The `_Kind_` line is poor value**: it appears on 76 of 86 terms and accounts for a fifth of the added bytes.
- **Markdown's limits apply**: one-paragraph definitions, and the list-item layout was forced by how GitHub joins consecutive lines into a paragraph.

On the worry that relations would make glossaries very large: relations add about a third to the bytes and about 70% to the line count.
That is real, but it is not what makes a glossary unwieldy.
A single file of 280 terms is about 900 lines before any relation is written; a context of 50 terms with relations is about 280 lines.
What matters is splitting by context, which the format already does, and a context that seems to need a further split is probably two contexts.

Verdict: the recommended store.

### 03 — `GLOSSARY.md` + Mermaid ([findings](prototypes/03-glossary-mermaid/README.md))

For: one real advantage, and it is a good one. The model is visible on GitHub, as pictures beside the definitions, with nothing installed. For a group of up to a dozen terms the picture is legible ([example](prototypes/03-glossary-mermaid/screenshots/routing-as-github-shows-it.png)). Drift between glossary and diagram, the expected weakness, turned out to be fully lintable.

Against:

- **A drawing language is doing a data format's job.** Two of the five relation types fit only by reusing arrows that mean something else in UML. Names containing `<`, `>` or `~` and a dozen lower-case keywords cannot be term names.
- **Mermaid's validator accepts every semantic mistake.** Every deliberately broken copy, and every half-done edit, still parsed and would have rendered. All real checking is in the prototype's own 790-line adapter.
- **Knowing Mermaid is a source of errors.** The idioms in Mermaid's documentation (`Parent <|-- Child`, `class id["Label"]`) are valid Mermaid and are refused by the format.
- **The layout engine starts to shape the model.** Diagram direction is a manual choice per diagram, the order of lines changes the layout, and a group of twenty terms would be unreadable, so the only remedy is to split the group. The Context Map (11 boxes, 17 arrows) was the worst picture and took several attempts.
- **A term's definition and its relations are apart**, with the relations of several terms mixed in one block.

Verdict: store relations as text and commit a generated, lint-checked Mermaid block. The prototype's own author reached this conclusion and already does it for the Context Map.

### 04 — `GLOSSARY.md` + LikeC4 ([findings](prototypes/04-glossary-likec4/README.md))

For:

- **The best viewer of any format's own tooling.** A dev server that hot-reloads in under half a second, a static site build, and a relationship browser that shows the neighbourhood of any term, grouped by context, with no view written. That browser is close to the "consistent views" this project is after.
- **A real, reusable template.** [`template/_spec.c4`](prototypes/04-glossary-likec4/template/_spec.c4) defines element kinds for each term kind and relationship kinds for the five relation types and seven Context Map patterns, and LikeC4 checks kinds and references strictly.
- **Fully qualified names** (`booking.cargo`) make the same name in two contexts and cross-context relations natural.
- **The DSL itself is quite readable**, as the excerpt above shows.

Against:

- **Two files per context, and nine lint rules that exist only to keep them agreeing.** It is the largest format, and every edit touches more files: six for a rename, four for a move.
- **No place for cardinality, status, avoid-words or groups.** Cardinality borrows the `technology` property (the UI labels it "technology"); status stays in the glossary, so no LikeC4 view can show that a term is proposed or deprecated.
- **Heaviest by a wide margin.** 205 MB installed, and 734 ms to load without a cache, against 14 to 39 ms for the others. That matters for a CLI an agent calls dozens of times in a session.
- **Hardest to write blind.** About 50 reserved words affect ids, the first hand-written attempt at adding a term did not parse, one error message ran to 388 kB, and there is no rename support.
- **Big contexts are unreadable.** Routing with its neighbours (17 nodes) is clear; the hub context with its neighbours (37 nodes) is not ([Routing](prototypes/04-glossary-likec4/screenshots/2-routing-and-neighbours.png)).

The prototype also tried LikeC4 alone, with definitions in each element's description and no glossary. It validates and the drift rules vanish, but the glossary readable on GitHub is lost and avoid-words and groups become untyped metadata.

Verdict: do not make it the source of truth. The prototype's generator already writes every `.c4` file from the Clarity Domain Model in about 130 ms, so LikeC4 can be offered as an optional generated view layer, keeping its browser and removing every authoring cost.

## What held true for every format

These findings matter more than the choice of format.

**The views do the work, and they are format-independent.** The owner's hypothesis was that the key is consistent views a person can question. The prototypes support it. Once relations exist, every one of them can be read back as a sentence ("An Itinerary has one or more Legs"), and a list of such sentences is something a domain expert can go through saying yes or no. The local site builds its pages from that: what a term says, what is said about it, where the same name means something else in another context, and the exact source line behind each claim.

![A term page: sentences out and in, a neighbourhood diagram, and the source lines](../docs/screenshots/term.png)

**Small scoped diagrams beat a diagram of everything.** Every attempt at a whole-context or whole-domain picture was the worst picture of its prototype, whatever drew it. The neighbourhood of one term, or one group of about ten, is what stays legible.

**The linter needs relations to be useful, and it needs typed status.** Rules such as `orphan-term`, `unrelated-mention`, `uses-deprecated` and `undefined-mention` are what find legacy and unexplained terms, and they depend on the model knowing which terms are deprecated, which are proposed, and which contexts are supposed to talk to each other. A review queue falls out of the same data:

![The review queue: proposed and deprecated terms, findings by rule](../docs/screenshots/review.png)

**No format's own validator was enough.** Context Mapper's default check is syntax only, Mermaid accepts anything that parses, and LikeC4 checks references but knows nothing of the glossary. In every case the checker that an author or an agent actually needs had to be written. That work is the same whichever format is chosen, which removes "it comes with tooling" as an argument for the heavier formats.

**Plain-prose mentions escape every check.** In all five formats, renaming a term left seven or eight uses of the old word in running text that nothing reported, because only **bold** mentions are tracked. This needs its own rule: a term's name, or an avoid-word, appearing unbolded in a definition.

**A relation type plus a domain verb is one concept too many in places.** Three prototypes found the same awkwardness from different directions: "has: is identified by" in Markdown, composition arrows claiming more than the model means in Mermaid, borrowed properties in LikeC4. The five relation types should be reviewed before they are fixed in a specification.

## What this assessment cannot tell you

- **One domain, 86 terms.** Behaviour at 500 or 1,000 terms is extrapolated, apart from one synthetic load test.
- **Each prototype was built and assessed by its own author.** The verdicts are consistent with the measurements, and three of the four argued against their own format, but none is independent.
- **Agent writing reliability was not measured.** Each author reports how their own hand-written edits went. A proper test would give several models the format rules cold and count valid edits.
- **GitHub rendering was simulated**, in headless Chromium with a GitHub-like page, not viewed on GitHub. LikeC4's PNG export did not run in the build environment.
- **No domain expert has used any of it.** Whether the sentence and review views actually help a person correct a model is the central claim, and it is untested.
- **Editor support was not tried** for any format.

## Decisions

The questions this assessment raised have been answered by the owner. They are recorded here.
The prototypes are kept as they were built, for the comparison. The decisions are implemented in [the Glossary Format](../docs/glossary-format.md) and its Translator, and [Clarity's own domain model](../GLOSSARY-MAP.md) is written to them.

1. **`kind` is optional.** A term without one is a concept.
2. **The verb is the key.** A relation says that one term is a kind of another, is a state of another, or is related to another in the way a verb says. Only the first two have keys of their own; every other relation is keyed by its verb, and a model may use any verb it needs. The verbs in use are listed so that a team can merge them over time. This is close to the source: Evans prescribes no list of relation types, only associations made tractable by a direction, a multiplicity and a name, plus generalisation as UML draws it.
3. **`_Avoid_` is a list item** under the term, like every other key.
4. **One status per term, and nothing else.** There is no separate record of who confirmed a term or when. That is read from the Git history of the files, as is the evolution of the model as a whole. Git is the source of truth for that history; anything kept to make it quick to query must be rebuildable from Git.
5. **One glossary per Bounded Context, beside that context's code**, with a map that lists them, so that a codebase can be migrated one context at a time.
6. **No automated checks of code for now, but a port for them.** Clarity is built as ports and adapters: a Translator for each Authored Format on the way in, View Adapters on the way out, and Check Adapters for checks against code, of which none is built yet.

## Suggested next steps

1. Build the History: read each commit that touched the model as a Revision, compare consecutive Revisions into Model Changes, and settle how a rename is told from a removal and an addition.
2. Give the Translator a Writer, so that the old format can be migrated by tool, and add the plain-prose mention rule.
3. Add a generated, lint-checked Mermaid block per group as an opt-in, reusing prototype 03's freshness check.
4. Write the skills against the CLI: *migrate* (point the linter at an existing glossary, work through orphans and undefined mentions with the owner, add relations), *maintain* (add or change a term and leave lint clean), and *review* (walk a person through `clarity review` and `clarity sentences` for one context).
5. Run it on a real glossary with its owner, and measure agent writing reliability across models.
