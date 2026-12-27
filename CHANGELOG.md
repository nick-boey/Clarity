# Changelog

What changed in each release of Clarity, newest first.

Every entry states the versions of [the Glossary Format](docs/glossary-format.md) that release reads, on a line of its own: `Glossary Format: 2, 1`.
A repository that keeps its model in the format needs to know when that changes, so the release workflow refuses a release whose entry does not say, and the notes of each release open with whether it changed.

How a release is cut is in [`docs/ci.md`](docs/ci.md#cutting-a-release).

## Unreleased

Glossary Format: 3, 2, 1

## 0.11.0 (2026-12-27)

Glossary Format: 3, 2, 1

- Say which Modules of your code are built for which Bounded Contexts, in a `MODULE-MAP.md` beside the glossary map. Add `checks: module-map` to the front matter of the map, and `clarity check` reports a Module that holds two contexts, a context decided in several Modules, a term declared twice and a dependency the Context Map does not have. This is a trial, and its format may change.
- Open **Architecture** on the Site to see every Module against every Bounded Context. Choose a context or a number to see which types are named for its Terms. The selected context stays selected when you switch to the Geographic Map.
- See your architecture beside your domain. If the repository has a LikeC4 model, **Architecture** also draws its views as Structure, Sequence and Deployment Diagrams, laid out by Clarity. Choose a Bounded Context to light up the parts built for it, and it stays chosen from one Diagram to the next. Choose a part to see its Modules, contexts and connections.
- Tie the two together with `metadata { module "src/routing" }` on a LikeC4 element, and add `checks: architecture` to the front matter of the map. `clarity check` then reports an element at the wrong C4 level, a part that names no known Module, a dependency the drawing leaves out and any file LikeC4 could not read. LikeC4 stays your own dependency, and Clarity works without it. This is a trial too.
- Open a Bounded Context and choose **Architecture** to see the Modules built for it, what is wrong with them and every Diagram that shows it. The pages under **Architecture** in the sidebar still show the whole.
- Read what is written about a context where its Terms are. **Documents** on its page lists the Markdown files beside its `GLOSSARY.md`, such as `ARCHITECTURE.md`, and the Decision Records about it. **Documents** in the sidebar lists them all. Links between them, and mentions such as "ADR 0012", open on the Site, and Mermaid in them is drawn as pictures by [Pele](https://pele.run).
- Say which files count in a `clarity.toml` beside the glossary map, with patterns that can reach into subfolders and settings of its own for any context. It also says where Decision Records lie and how they are tied to contexts, and which Documents are about the whole. Without one, Clarity looks beside each glossary, in `docs/adr`, and for an `ARCHITECTURE.md` beside the glossary map. Add `checks: documents` to have `clarity check` report a Decision Record that names an unknown context.
- Share all of it in one file. A published copy of the Site, and the single offline HTML file made from it, now hold the Module Map, the Diagrams and the Documents as well as the model. They still hold none of your code.
- Ask your agent which modules are built for which context, or to draw the architecture. Two new Skills do the work: `clarity-modularise` keeps `MODULE-MAP.md`, and `clarity-draw` writes the LikeC4 model, chooses its Diagrams and keeps them in step with the code.
- Run `clarity format architecture` to print how all of this is written. Run `clarity skills install` again to get the new Skills and update the others.

## 0.10.0 (2026-12-23)

Glossary Format: 3, 2, 1

- Write what is not settled about a context as a list under `## Open questions`. Open each question with a brief title and a colon, and put the Terms it touches in bold. Indent `_Asked of_` under it to name another context whose Domain Owner can answer, and `_Option_` for each answer put forward.
- See an Open Question beside every Term it mentions, in `clarity term`, on the Site and on the Geographic Map. Run `clarity questions` to list them under the Bounded Context whose Domain Owner can answer. `clarity review` and the Review page list them too.
- Follow a question in the History. The Timeline of every Term it mentions shows when it was asked, amended and settled. A question is known by its title, so you can reword the rest. The History is read again once after upgrading.
- If a glossary already has an `## Open questions` section, its list is now read. Nothing in it can be an Error. `clarity lint` gives a Warning for a question with no title, for two with the same title in one context, and for a name in bold that is not a Term or that the glossary does not declare.
- Run `clarity skills install` again to update the Skills. They now write Open Questions in this form, and take one out only when a Domain Owner has answered it.

## 0.9.0 (2026-12-21)

Glossary Format: 3, 2, 1

- Nest a Bounded Context by indenting it under its parent in `GLOSSARY-MAP.md`. Flat entries use the nearest enclosing Glossary folder. The map takes precedence when the two disagree, and `clarity lint` reports `context-parent-mismatch`. Run `clarity contexts` to check the hierarchy after upgrading.
- Plan contexts before their folders exist. Use `## Nested contexts` in a Shared Glossary File and link to each child’s heading from the map. Each context keeps its own language and declares the Outside Terms it uses from its parent, children or siblings.
- In Edit Mode, choose **Promote…** on a Group to make it a Nested Bounded Context. When its folder is ready, choose **Extract to Glossary…** to move it into its own file while keeping its parent and ids. You can undo each step separately.
- The Geographic Map shows nested contexts as raised areas. Choose **−** to fold a context and gather its outward Crossings, then **+** to reopen it in place. A parent and child share a relationship card on the child’s boundary. It follows the same zoom and visibility settings as other Context Relationships.
- History records changes of parent. Deleting a parent in Edit Mode promotes its indented children one level. Extract any children that share the parent’s file before deleting it.

## 0.8.0 (2026-12-21)

Glossary Format: 3, 2, 1

- Switch between Page View and Geographic Map View with the same compact navigation panel. Choose how deep to browse, expand Groups and Terms, or fold the panel for more reading space. On a phone, the model name folds away as you scroll.
- Open Language or Neighbours beneath a Bounded Context’s summary. Expand Glossary diagrams and the History of a Sentence when you need them.
- Browse History on a timeline. Scroll through dates or enter a range, then narrow the changes by Bounded Context, Group or Term. A Term shows its five latest changes and links to its full History.
- Review proposals by category. Open several proposals together and see the same decision on the Term page.
- Search opens exact Term matches and puts definition matches behind a disclosure when stronger matches exist. Search Verbs, filter by the Bounded Context they come from and sort by name or usage.

## 0.7.0 (2026-12-20)

Glossary Format: 3, 2, 1

- Run `clarity serve` locally with a version 3 Glossary Map and press `E` to enter Edit Mode. Edit text in Page View or in Details on the Geographic Map. Press Escape or leave a field to save to the Working Copy. Published examples stay read-only.
- Press `C`, then `C`, `G`, `T` or `R` to create a Bounded Context, Group, Term or Relationship. Choose a folder for a new Glossary. On the Map, select two Terms to relate them.
- Type `@` in a Definition to find and mention a Term. Rename a Term and update its references together, move it between Groups or Bounded Contexts, or accept a Proposed Term.
- Open the Findings Panel beside History to see current Findings and follow them to the model.
- Expand Source to read or edit the displayed Markdown. The file icon opens the full Glossary or Glossary Map at the selected line. The Site checks changes before saving and refuses to overwrite a file that changed on disk.
- Press Delete or Backspace outside a text field to remove the selection after confirmation. Use Ctrl/⌘ Z to undo a saved change and Ctrl/⌘ Shift Z to redo it, including changes across files.

## 0.6.0 (2026-12-20)

Glossary Format: 3, 2, 1

- On the Geographic Map, select a Bounded Context or Group to see separate counts for Crossing Relationships and Crossing Mentions. Hover over a solid or dashed bubble to trace arcs over the Term cards. Select the bubble to see its Outside Terms, then choose one to highlight just its local connections.
- Select a Term to trace its connections to other contexts. Expand a Crossing to see additional Outside Terms. Hover over the path between contexts to see the totals for both directions as you move along it.
- Press `O` to toggle relationships to Outside Terms and `M` to toggle Mentions independently. The toolbar shows which settings are on.
- Group Boundaries start visible. Press `G` to hide them and lay out each Bounded Context as a whole. Use `Shift+G` to switch hidden contexts between Ghosts and Remove.
- Use the left and right arrow keys to step through Terms in Narrative Order on the map or a Term page. Deprecated Terms are hidden on the map by default.
- Folded neighbours stay interactive at low zoom and follow the visibility settings for the Neighbourhood.
- A glossary with no Groups can now pass `clarity lint` without an `ungrouped-term` Warning. If the glossary has Groups, the warning still applies to Terms outside them. `clarity terms` omits the ungrouped heading when there are no Groups.

## 0.5.0 (2026-12-20)

Glossary Format: 3, 2, 1

Versions 2 and 3 of the Glossary Format. Version 3 changes how a Context Relationship is written, so run `clarity upgrade` to rewrite a version 1 or version 2 model as version 3. It turns each relationship to point at what is needed, takes the patterns out, and writes the terms each glossary uses from other contexts under `## From other contexts`. Versions 1 and 2 are still read, so the History reaches back past the change, and each is reported as an `old-format-version` Warning. `clarity init` writes version 3.

This release changes what `clarity lint` reports. A model that passed gets the `old-format-version` Warning until it is upgraded. In a version 3 model, a pattern in brackets is a `pattern-written` Error, and an Outside Term that is declared but names no term is a `dangling-outside-term` Error. A check that names `relation-points-downstream` must name `relationship-points-downstream`.

- Version 2 of the Glossary Format adds the map's `## To review` section and the status `unreviewed`. A map that states `glossary-format: 1` and uses either is told to state 2 or later. Models in version 1 are read as before.
- A group may open with a description, from version 2: a paragraph under its `###` heading, before its first term. The local site shows it under the group's heading, with the terms it names in bold linked.
- In a version 1 or version 2 map, a word in place of a pattern that names none, such as `(translation)`, is reported as an `unrecognised-pattern` Warning.
- The Migrate Skill reviews the diff of every file it changed before it finishes, and accounts for every removed line. It may script the mechanical part, or hand each glossary to a subagent.
- A term may be `_Status_: unreviewed`: brought in by Migrate and not yet considered by a Domain Owner. A Review takes each out of that state. An Unreviewed term in a context that is not under review is an `unreviewed-term` Warning.
- The map has a `## To review` section, written like `## Contexts`, for the contexts still under Review after a migration. They are read like any other. Their Design Warnings (`orphan-term`, `narrative-break`, `unrelated-mention` and the rest about how the model is designed rather than how its files are written) are held back, and `clarity lint` gives one `under-review` Note for each context instead. When a context has no Unreviewed term and no Design Warning left, a `review-finished` Note says its line can move to `## Contexts`.
- `clarity review [context]` lists Unreviewed terms, counted by context or listed for the one named, and the Design Warnings held back for each context under review.
- The Migrate Skill brings every Legacy Glossary in at once and decides nothing about what the words mean: it keeps the owners' words, groups, order and split into contexts, marks every term `unreviewed` and lists every context under `## To review`. Applying the Admission Rule, relating terms and choosing the Narrative Order move to the Review Skill, which now moves a finished context out of `## To review`.
- A Context Relationship has no pattern. It is written from the context that needs to the context that is needed, with a note: `- **Routing -> Voyages**: Voyages and their schedules.` `<->` joins two contexts that each need the other. `→` and `↔` are read too.
- `shared-kernel`, `partnership` and `unknown` in a version 1 or version 2 map become `<->`, and `separate-ways` becomes no relationship. `allow-patterns` is gone. The findings `unknown-pattern`, `patterns-disagree`, `pattern-not-allowed` and `contradictory-relationship` are gone, and `pattern-written` reports a pattern in a version 3 map.
- A glossary declares the terms it uses from other contexts under `## From other contexts`, by name, under the context each comes from, with an optional note. A name is looked for among a context's own terms and the terms it declares, and nowhere else. `clarity declare` writes the list from what the glossaries use.
- `clarity lint` reports `dangling-outside-term` and `ambiguous-outside-term` as Errors, and `undeclared-outside-term`, `unused-outside-term`, `duplicate-outside-term` and `redundant-outside-term` as Warnings.
- An external system may have terms: list it in the map as a link to a glossary. Contexts declare and use its terms as they do another context's. `unused-external-term` reports a term of an external system that nothing uses.
- `clarity crossing <context> <other>` lists the relationships and the mentions that cross between two contexts, each way. `clarity map` counts them under each Context Relationship, and `clarity terms <context>` lists the context's Outside Terms with their definitions.
- `relation-points-downstream` is now `relationship-points-downstream`.
- In the JSON from `clarity export`, a context relationship has `mutual` in place of `patterns`, the model has `outsideTerms` in place of `allowedPatterns`, an external system has `groups`, and a mention that points at a term the context does not declare has `undeclared`.
- The Geographic Map View draws no term relationship across a boundary. One path joins each pair of contexts that have something between them. It carries the Context Relationship Metrics, which are the number of Crossing Relationships and of Crossing Mentions in each direction, each with an arrow that points that way, and it is wider the more Crossing Relationships cross between the two. The metrics show from 50% zoom, and come up at a readable size when the path is pointed at or chosen. They name the context at an end of the path while it is out of view. Choosing it shows the Context Relationship with the Crossing Relationships and Crossing Mentions of each direction. A Crossing opens for the chosen term, group or context and shows the terms of the other context as cards, each with its definition. Bundled Relations are gone, and a term folds only under a term of its own context.
- An external system that has terms is drawn as an island of its own in the Geographic Map View, and has a page in the Page View. A context's page lists its Outside Terms with their definitions.
- The cargo shipping example gives the Customs Authority a glossary.
- The Site and the command line say Term Relationship where they said Relation: in headings, labels, findings and the words for a Model Change. The names of findings, the kinds of Model Change and the keys of the JSON are unchanged.
- The Geographic Map View shows Bounded Contexts, Groups or Terms in detail according to the zoom. Select a Term to frame it with its neighbours, and double-click it to open Details. Outside Focus, the rest of the map stays in view, ghosted.
- Under Map preferences, Advanced visibility rules set what the map shows, ghosts, highlights or hides at each zoom and for each selection. Start from Default, Quiet overview or Early detail.
- A Term with a single Term Relationship gives up its space on the map by default, and comes back while it is selected. Turn Reclaim space off to keep such Terms in view.
- In Clarity's own model, a Relation is now a Term Relationship, and it and a Context Relationship are each a Relationship. Pattern and Bundled Relations are gone. Crossing Relationship, Crossing Mention, Outside Term, Crossing and Context Relationship Metrics are new.

## 0.4.1 (2026-12-19)

Glossary Format: 1

- In Focus mode, the Geographic Map View routes paths and places labels around the selected Term, Group or Bounded Context to reduce overlaps.
- Under Map preferences, open Term cards to show Kinds, identifiers and component Values. You can also preview single Values linked by “has”. Each option starts off.
- Choose Fold types or Fold states to collect related Terms under their parent. The Types row uses the existing `_Is a_` relation. Hover over a faint outline to highlight the parent or select the outline to reveal the Term.
- Choose Reclaim space for folded Terms to close gaps and hide empty Groups. Terms move to and from the parent row as you fold and unfold them. The map respects your motion preferences.

## 0.4.0 (2026-12-19)

Glossary Format: 1

- A context's terms can be read in two Orders. The Narrative Order is the order a glossary is written in. The Dependency Order is worked out from the model and runs from the most primitive term to the most advanced.
- `clarity terms <context> --order dependency` lists a context in Dependency Order, and `clarity term <name>` says where the term stands in each Order.
- The Site steps from a term to the previous and the next in the chosen Order, through its context, in the Page View and in the Geographic Map View. A button switches the Order, and `K` and `J` take the steps.
- `clarity lint` reports `narrative-break` as a Warning when a term, or a group, is written before everything in its context that it is tied to and what follows does not use it. A model that has such a term gets this Warning. Move the term after one it is tied to.
- The Skills say how to write a glossary in Narrative Order, and the Review Skill asks a Domain Owner to read it through.

## 0.3.0 (2026-12-18)

Glossary Format: 1

- A relationship in the Context Map may have several patterns, separated by commas: one for what the upstream end offers and one for how the downstream end receives it, as in `(open-host-service, conformist)`. Maps written with one pattern read as before. `clarity lint` reports `patterns-disagree` when the patterns do not fit together.
- `shared-kernel` and `partnership` are reported as a `pattern-not-allowed` Warning until the map allows them. A model that already uses either gets this Warning. Add `allow-patterns: shared-kernel` to the front matter of `GLOSSARY-MAP.md` to keep one.
- `clarity lint` reports `relation-points-downstream` as a Warning when a term of an upstream context states a relation to a term of a downstream context. State the relation from the other term, or change the pattern.
- In the JSON from `clarity export`, a context relationship has `patterns`, a list, in place of `pattern`. The model has `allowedPatterns`.
- The documentation has a page on [Context Map patterns](https://nick-boey.github.io/Clarity/patterns/).

## 0.2.1 (2026-12-18)

Glossary Format: 1

- Use keyboard shortcuts to pan and zoom the Geographic Map View, move through selection history, toggle panels, and switch to Page View. Press `?` to see all shortcuts or `Cmd/Ctrl+K` to find terms and map settings.
- Press `Shift+F` to centre the selection at the current zoom. Use `[` and `]` to move through enclosing levels without changing the selection.
- Focus keeps the selected term and its direct Neighbourhood prominent. Surrounding terms and Relations appear as non-interactive ghosts.
- Filter the Navigation tree in place and keep matching branches expanded. The Map/Page switch sits beside the map title, and Back and Forward sit at the top of the information panel.
- The Geographic Map View defaults to SVG when WebGL 2 uses software rendering or reports a major performance caveat. Map preferences let readers choose a renderer explicitly.

## 0.2.0 (2026-12-17)

Glossary Format: 1

- The Geographic Map View now uses WebGL 2 by default for smoother panning and zooming. It switches to SVG automatically if WebGL 2 is unavailable or loses its graphics context.
- Open Graphics settings in Map preferences (Map options on a phone) to switch between WebGL 2 and SVG or show a live FPS counter. The counter is off by default.
- Choose Fade in, Zoom in or Extend edges when unfolding the map. With Extend edges, terms appear first, then each line grows from its source to its destination.

## 0.1.1 (2026-12-17)

Glossary Format: 1

- The Skills run Clarity as `npx --no -- clarity` where it is installed in the repository and not on the `PATH`. Without `--no`, in a repository where Clarity is not installed, `npx clarity` would fetch an unrelated package called `clarity`.
- The README shows Clarity run with `npx clarity-ddd`, with nothing to install, and keeps the install in the repository for a team, its CI and its agents.

## 0.1.0 (2026-12-17)

Glossary Format: 1

- The Glossary Format, version 1: a model written in `GLOSSARY.md` files and a `GLOSSARY-MAP.md`.
- The `clarity` command, which checks a model, reads it back and tells its History.
- The Site, with the History of the model read from Git.
- `clarity lint --github` prints each Finding as an annotation on a pull request.
- Clarity is one package, `clarity-ddd`, with the `clarity` command. It is built so that it runs from `node_modules`.
- `clarity init` starts a model in a repository, or writes a map for glossaries that have none. It never overwrites a file.
- `clarity --version` prints the version of the package and the versions of the Glossary Format it reads.
- Options are read before the command as well as after it: `clarity --model docs lint`.
- The Skills an agent follows: Migrate, Maintain, Synchronise, Review and Set up. `clarity skills install` puts them in a repository.
- A Context Relationship may have the pattern `unknown`, reported as a Warning until one is chosen.
- `clarity format` prints the Glossary Format in full.
- A word such as `extends` is read as a Verb when its line reads as a Relation. It is reported as a slip in a Reserved Key only when the line cannot be read as one.
- A Definition, or a description in the Context Map, that differs only by the name of a renamed Term is no longer reported as changed.
