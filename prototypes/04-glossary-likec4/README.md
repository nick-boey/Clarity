# 04 — GLOSSARY.md + LikeC4

Each context has a `GLOSSARY.md` for what its words mean and a LikeC4 file for what kind of word each term is and how the terms relate. The Context Map is LikeC4 too. A reusable template (`template/_spec.c4`) declares the only element and relationship kinds a model may use, so LikeC4's own validator rejects anything outside the vocabulary. The adapter reads the `.c4` files with LikeC4's language services, joins them with the glossaries and reports every place where the two disagree. The question this prototype answers is whether LikeC4 is a good *store* for term relations, not only a good picture of the Context Map.

## The format

```
model/
  _spec.c4                 the template, copied unchanged (201 lines)
  context-map.c4           contexts, external systems, relationships between them, the index view
  views.c4                 two views per context (derivable, see Findings)
  <context>/GLOSSARY.md    name, summary, groups, and per term: definition, avoid, status, replaced by
  <context>/<context>.c4   one element per term, and the relations it declares
```

Each fact has one home:

| Fact | Home |
| --- | --- |
| Context name, summary, groups | `GLOSSARY.md`: `# Name`, first paragraph, `### Group` headings |
| Term name, definition, avoid, status, replaced by | `GLOSSARY.md`: `**Name**: …`, `_Avoid_:`, `_Status_:`, `_Replaced by_:` |
| Term kind | LikeC4: the element kind (`entity`, `value`, `event`, `action`, `state`, `role`, `policy`, `concept`) |
| Relation type | LikeC4: the relationship kind (`is-a`, `has`, `references`, `state-of`, `produces`) |
| Relation label | LikeC4: the relation's title. No title means no label; the kind supplies "has", "is a" and so on |
| Cardinality | LikeC4: the relation's `technology` (`'1'`, `'0..1'`, `'0..*'`, `'1..*'`) |
| Context role | LikeC4: exactly one tag, `#core`, `#supporting` or `#generic` |
| Context relationship | LikeC4: `upstream -[pattern]-> downstream { description '''…''' }`; `<->` for shared kernel and partnership |
| External system | LikeC4: `id = external 'Name' { description '''…''' }` |
| Domain name and summary | LikeC4: title and description of `view index` |

Rules:

1. The directory name is the context id. `context-map.c4` declares `<id> = context 'Name'`, and the name equals the `# Name` of the glossary.
2. Every glossary term has exactly one element, inside `extend <context> { … }`. Its identifier is the slug of the name (`Route Specification` → `route-specification`). Its title is the name, letter for letter. Terms do not nest.
3. If the slug is a LikeC4 keyword or starts with a digit, put an underscore in front (`Order` → `_order`). About fifty words are affected, among them `view`, `title`, `style`, `kind`, `tag`, `link`, `order`, `size`, `line`, `summary`, `notes`.
4. A relation is written inside the element that declares it. A target in the same context is a bare identifier; one in another context is `context.identifier`.
5. A term element has no description. Meaning is written once, in the glossary.

```
// routing/routing.c4
model {
  extend routing {
    itinerary = value 'Itinerary' {
      -[has]-> leg { technology '1..*' }
      -[has]-> transshipment { technology '0..*' }
    }

    leg = value 'Leg' {
      -[references]-> voyages.voyage 'is sailed on' { technology '1' }
      -[references]-> locations.location 'loads at' { technology '1' }
    }

    unrouted = state 'Unrouted' {
      -[state-of]-> booking.cargo
    }
  }
}
```

```markdown
<!-- routing/GLOSSARY.md -->
**Leg**: One stretch of an **Itinerary** on which the **Cargo** stays aboard a single **Voyage**, …
A Leg may span several **Carrier Movement**s of that Voyage.
_Avoid_: Segment, Hop, Stage
```

Template decisions, with the alternatives tried:

- **Kind as element kind.** LikeC4's shapes are pictures of infrastructure (queue, cylinder, browser, person), so kinds are told apart by colour, with a `notation` text for the legend.
- **Cardinality in `technology`.** LikeC4 has no multiplicity. `technology` is the only relation property drawn on the edge (as `[ 1..* ]` under the label). Metadata is honest but invisible on the diagram. Tags (`#one-or-more`) are checked by the validator but also invisible. Putting it in the title would spoil the label. The cost: LikeC4's own UI labels the value "technology", and the validator accepts any string, so the adapter checks it.
- **Label as title, with kind default titles.** Each relationship kind has `title 'has'` and so on, so an unlabelled relation still reads on the diagram, and the adapter treats a title equal to the default as "no label".
- **`multiple true` on every term relation kind.** Without it LikeC4 merges two relations between the same pair (Leg loads at Location, Leg unloads at Location) into one edge.
- **Status in the glossary, not as a tag.** One home for it. The consequence is that no LikeC4 view can show which terms are proposed or deprecated.
- **Groups only in the glossary.** A group as a nesting element would put the group into every identifier (`routing.itineraries.leg`), and moving a term between groups would then break references.

## Using it

```sh
npm install                         # LikeC4 1.61.1 and its dependencies: 205 MB
node clarity.mjs lint               # the shared linter plus the drift checks
node clarity.mjs term Leg           # any core command
node clarity.mjs where Leg          # every file:line that declares, relates to or writes a term
node clarity.mjs likec4 validate    # LikeC4's own CLI on model/: validate, start --port 4614, build -o …, gen mermaid -o …
node generate.mjs [dir]             # write model/ from the canonical example
node --test                         # 15 tests, 0.5 s
```

To start a model: copy `template/_spec.c4` into the model directory unchanged.

## Findings

### Fidelity

`node clarity.mjs fidelity`: **100.0 %** (846 of 846 fields; 0 lint findings lost, 0 invented). `node clarity.mjs lint` gives the same 0 errors, 5 warnings and 8 notes as the baseline.

That figure is for the hybrid. What LikeC4 itself expresses natively is narrower:

- Native: elements with a kind, typed and titled directed relations, symmetric relationships (`<->`), nesting of terms in contexts, tags, prose descriptions.
- Borrowed: cardinality sits in a property called `technology`. Domain name and summary sit in the title and description of a view.
- Not in LikeC4 at all in this prototype: definitions, avoid lists, status, replaced-by, groups. They stay in Markdown.

### Reading it without tooling

The glossary reads as a glossary on GitHub; nothing in it is syntax. The `.c4` file reads nearly as sentences: `leg … -[references]-> voyages.voyage 'is sailed on' { technology '1' }`. The word `technology` in front of every cardinality is the one thing a reader has to be told.

The price is that a term is split. To learn what Leg is and what it relates to, a reader opens `routing/GLOSSARY.md` for the meaning and `routing/routing.c4` for kind and outgoing relations. Incoming relations from other contexts are in those contexts' files (`tracking/tracking.c4:65`), found by searching for `routing.leg`.

LikeC4's own views (`likec4 start`):

- The Context Map (11 nodes, 17 edges) is legible, with coloured, pattern-labelled edges. ![Context Map](screenshots/1-context-map.png)
- A context with its neighbours works up to about 20 nodes. Routing (17 nodes) is clear and shows kind colours, labels and cardinalities. ![Routing](screenshots/2-routing-and-neighbours.png)
- LikeC4's built-in relationship browser gives every element an in-and-out neighbourhood grouped by context, with no view written for it. This is the most useful thing LikeC4 adds. ![Relationships of Cargo](screenshots/3-relationships-of-cargo.png)
- The hub does not work. Booking with its neighbours (37 nodes, 31 edges) lays out so wide that no label is readable at fit-to-screen, in either layout direction. ![Booking](screenshots/4-booking-and-neighbours.png)

Other things seen in the views:

- LikeC4 lifts every term-to-term relation to the parent contexts. Without an explicit exclusion the Context Map fills with "is a state of" edges between contexts, and a collapsed neighbour context reads as "Routing — is a state of → Cargo". The template's `predicateGroup`s exist to undo this.
- The details panel of a term says "No description", because the definition is in the glossary.
- A context's details panel renders its whole `GLOSSARY.md` (via `descriptionFile`), which is good; the map node then shows the name twice, which is not.
- Clicking an edge shows `kind has`, `technology 1`.

View lines are counted apart from model lines: 124 lines of views (111 in `views.c4`, 13 for the index view) against 537 lines of model in `.c4`. Every view follows from the model (one `include ctx.* <-> other.*` per context a context has relations with), and `generate.mjs` writes them all. Hand-kept, a new cross-context relation to a context not yet included needs a line in `views.c4` that nothing reminds you to add.

### Writing and changing it

Measured on scratch copies; every edit ended with LikeC4 valid and 0 errors. `views.c4` was not touched by any of them.

| Edit | Files | Lines | What tooling caught when half done |
| --- | --- | --- | --- |
| Rename `Leg` → `Passage` | 6 | 38 | Glossary only: `term-without-element` (routing/GLOSSARY.md:13) and `element-without-term` (routing/routing.c4:11). Element renamed but not its references: LikeC4 "Could not resolve reference" at routing.c4:7, :18 and tracking.c4:65. Definition and LikeC4 done, mentions not: 7 `undefined-mention` warnings. Not caught: the plain-prose "Leg" in summaries, later sentences, map descriptions and one `_Avoid_` list (`where Leg` lists them). |
| Add `Hazardous Cargo` | 2 | 6 | Glossary only: `term-without-element` (booking/GLOSSARY.md:31). LikeC4 only: `element-without-term` (booking/booking.c4:30). Written from memory as `-> Cargo` and `handling.Handling Activity`: one syntax error, further checks held back. |
| Move `Tracking ID` to Tracking | 4 | 12 | Definition moved only: `wrong-context` (booking/booking.c4:36). Element moved but not the references: LikeC4 unresolved at booking.c4:31 and tracking.c4:23. |

Of the 38 changed lines of the rename, 8 are LikeC4 structure (the element and three references, old and new); the other 30 are prose. The add is 2 glossary lines and 4 LikeC4 lines, and reads well in a diff:

```diff
+    hazardous-cargo = concept 'Hazardous Cargo' {
+      -[is-a]-> cargo
+      -[references]-> handling.handling-activity 'restricts'
+    }
```

What was awkward:

- Every change to a term is made twice, in two files with two syntaxes. The move touches four files where a single-file format touches two.
- A move changes how every reference is spelled: bare `tracking-id` becomes `tracking.tracking-id` in the old context and the reverse in the new one.
- Reserved words. `order = entity 'Order'` is a syntax error. LikeC4 answers one such word with a message listing about 7,700 token sequences it would have accepted: `likec4 validate --json` printed 388,845 bytes for it. The adapter cuts the message to one line and adds a hint.
- A missing brace is reported at the end of the file, about 45 lines from the cause, and LikeC4's recovery then misplaces every following element. The adapter reports the syntax error alone and holds back what follows from it.
- `likec4 format` is not safe to run over hand-aligned files: it removes column alignment and rewrites an apostrophe inside a `'''` block as `\'`. On the generated model it changes one file (`context-map.c4`, apostrophes in prose).
- I found no rename support to rely on. The CLI has `safe-delete`; the MCP server has no editing tool.

### Linting

The shared linter runs unchanged, and its findings point at the file that holds the thing: definitions at `<context>/GLOSSARY.md:line`, relations at `<context>/<context>.c4:line` (for example `unrelated-mention` at `billing/billing.c4:53`). LikeC4's API exposes source locations for elements, relations and views (`languageServices.locate`), so no line is guessed.

Format-specific rules, each demonstrated on a broken scratch copy and most of them in `test.mjs`:

| Code | Catches | Example location |
| --- | --- | --- |
| `likec4` | Anything LikeC4's validator reports: syntax, an unknown kind such as `-[owns]->`, an unresolved target | routing/routing.c4:26 |
| `term-without-element` | A term in a glossary with no element | booking/GLOSSARY.md:65 |
| `element-without-term` | An element with no term in its context's glossary | booking/booking.c4:30 |
| `title-mismatch` | Element title differs from the term name; context title differs from the glossary heading | booking/booking.c4:36 |
| `id-mismatch` | Element identifier is not the slug of the term name | booking/booking.c4:36 |
| `wrong-context` | The definition is in one context and the element in another | booking/booking.c4:30 |
| `unknown-relation-kind` | A bare `->` between terms, or a term kind used between contexts | booking/booking.c4:32 |
| `mixed-relation`, `bidirectional-relation` | A relation joining a term and a context; `<->` between terms | routing/routing.c4:26 |
| `misplaced-element` | A term outside a context, or nested in another term | routing/routing.c4:9 |
| `definition-in-likec4`, `kind-in-glossary` | Meaning written in LikeC4, or kind written in the glossary: the second home is flagged | routing/routing.c4:11 |
| `context-role` | A context with no role tag, or two | context-map.c4:6 |
| `context-without-glossary`, `glossary-without-context` | A context and a directory that do not match | context-map.c4:6, routeing/GLOSSARY.md:1 |
| `checks-skipped` | Says how many findings were held back behind a syntax error | routing/routing.c4:55 |
| core `invalid-value` | A cardinality such as `'many'`, which LikeC4 accepts | routing/routing.c4:7 |

Nine of these (the first five drift rules, the two second-home warnings and the two directory rules) exist only because the model is kept in two places. The others enforce what the template cannot say in LikeC4.

### For an agent

`node clarity.mjs stats`: 17 files, 1,219 lines, 44,267 bytes (baseline YAML: 8 files, 1,039 lines, 39,580 bytes). By part: glossaries 357 lines, term `.c4` files 391, Context Map 146, views 124, template 201.

To answer "what is Leg and what is it related to?" without tooling, an agent reads `routing/GLOSSARY.md` (47 lines, 2.6 KB) and `routing/routing.c4` (55 lines, 1.4 KB), then searches the other `.c4` files for `routing.leg`. With tooling, `node clarity.mjs term Leg` answers in 54 ms, or 0.7 s after any file changed.

Writing it validly without running anything is harder than for YAML or Markdown. An agent must hold the relation grammar, the scoping rule (bare or `context.id`), the slug rule and the reserved words. My own first attempt at the add, from memory, did not parse. The glossary half is easy. LikeC4 ships an agent skill for its DSL in the npm package (`node_modules/likec4/skills/likec4-dsl`) and an MCP server (`likec4 mcp`) with 22 tools; all of them read, query or render (`read-element`, `find-relationships`, `query-incomers-graph`, `removal-impact`, `render-view`), none edits. The VS Code extension and `likec4 lsp` exist; I did not run them here.

### Tooling and dependencies

- **Installed size:** 205 MB in `node_modules` (76 packages; the web UI, Vite and a bundled Playwright core make up most of it). The dev server adds an 18 MB cache.
- **Load, median of 5, whole CLI run:**

  | Approach | Time |
  | --- | --- |
  | LikeC4 API in process, no cache (what the adapter does after any edit) | 734 ms |
  | The same with the adapter's content-hash cache hit | 54 ms |
  | Warm, in a long-running process (the shared `serve`) | about 230 ms |
  | Subprocess `likec4 export json --skip-layout`, then read the JSON | 806 ms |
  | `likec4 validate --no-layout` / with layout | 825 ms / 1,488 ms |
  | Baseline YAML adapter | 118 ms |

  The adapter uses the API in process plus a cache keyed on the bytes of every model file and the LikeC4 version. The cache lives in the system temp directory (`clarity-likec4-cache`); `CLARITY_NO_CACHE=1` bypasses it. I did not write my own parser for the DSL subset: it would drop the 205 MB and the 0.7 s, but would no longer see what `likec4 validate` sees.
- **`likec4 validate`:** passes on `model/` ("Valid (10 files)"). It enforces the template: unknown kinds, unknown tags and unresolved references are errors with file and line.
- **`likec4 start --port 4614`:** up in about 2 s. A saved edit reached the open page in 0.4 s. When I then broke a reference, the page kept drawing and showed no error, in the browser or the log. Regenerating the whole directory under it (`generate.mjs` deletes and rewrites) broke the server until restart. It wrote nothing into `model/`.
- **`likec4 build`:** a static site, 8 MB, 21 files, in 4.6 s.
- **`likec4 gen mermaid | d2 | dot`, `export drawio | json`:** all work, about 1 s each, one file per view. The Mermaid output drops the cardinality.
- **`likec4 export png`:** failed here. It needs the Chromium build its own Playwright version expects (revision 1248), which is a further download.
- **Shared site:** `node clarity.mjs serve --port 4604` loads the model and reloads on edits to either half (645 ms for the first reload, 259 ms after).
- **Gap in `core/`:** a format-specific command receives its arguments with every `--option` removed, so `clarity.mjs likec4 validate --no-layout` has to read `process.argv` again.

### LikeC4 alone

Tried for Routing in a scratch copy: no `GLOSSARY.md`, everything in the elements. It validates.

```
leg = value 'Leg' {
  description '''
    One stretch of an **Itinerary** on which the **Cargo** stays aboard a single **Voyage**, from the **Location** where it is loaded to the Location where it is unloaded, each with a planned time.
    A Leg may span several **Carrier Movement**s of that Voyage.
  '''
  metadata {
    group 'Itineraries'
    avoid ['Segment', 'Hop', 'Stage']
  }
  -[references]-> voyages.voyage 'is sailed on' { technology '1' }
}
```

Status is a declared tag (`#proposed` on Minimum Connection Time); replaced-by would be one more relationship kind.

- A multi-sentence definition with bold mentions is comfortable in a `'''` block. LikeC4 renders the Markdown, and the details panel becomes a fair term card: definition, avoid words as chips, kind, relationships.
- Gained: one home for a term, so the nine drift rules and the double edits go away; status becomes a tag that the validator checks and views can style.
- Lost: a glossary a domain expert can read on GitHub. A `.c4` file renders nowhere without LikeC4 running, and the definition sits six spaces deep between braces. Routing grows from 102 lines in two files to 134 in one.
- Still not native: groups, avoid and replaced-by are untyped metadata that only Clarity's linter would understand. Bold mentions are not links. Diagram nodes fill with truncated definitions.
- Existing `GLOSSARY.md` files would have to be converted, and could not be converted back by hand.

### LikeC4 as a generated view layer

`generate.mjs` already is this: it writes every `.c4` file from the Clarity Domain Model in 126 ms, in 163 lines. Generated, LikeC4 keeps all it is good at (dev server, relationship browser, static site, exports) and none of its costs fall on authoring: no reserved words to remember, no second home, no 0.7 s in the load path, and the 205 MB becomes an optional dependency of people who want the pictures. A generator could also emit what the hybrid cannot, such as status tags and definitions as descriptions, because duplication in generated output does not matter.

### Verdict

LikeC4 is a good renderer of a domain model and an awkward store for one. As a store it holds kinds and typed relations well and validates them strictly, but it has no place for cardinality, status, avoid words or groups, so the model ends up in two files per context with nine lint rules to keep them in step, and every edit is made twice. Its error messages and reserved words make it the hardest of the formats here to write blind. Its views are worth having for the Context Map, for small contexts and above all for the relationship browser, and fail on the hub context. The same views can be generated from any other store in a tenth of a second, so I would keep LikeC4 as an optional generated view layer and not as the source of truth.
