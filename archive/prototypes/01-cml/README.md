# 01 — Context Mapper Language (CML)

The model is written in [CML](https://contextmapper.org), the language of the Context Mapper project, as files the real Context Mapper tooling parses, links and validates without errors.
`model/domain.cml` holds the `Domain` with one `Subdomain` per context, the `ContextMap` and the external systems; each other file holds one `BoundedContext`, in which every `Aggregate` is a group of terms and every domain object is a term.
A definition is the string before a domain object, a relation is a reference inside it.
What CML has no construct for is kept in its free-text `hint` slot and, for the Context Map, in comments.

## The format

Written from the two Xtext grammars of Context Mapper 6.12 (`ContextMappingDSL.xtext` and the Sculptor-derived `TacticDDDLanguage.xtext`), which are the authority; this section is the subset a Clarity Domain Model uses.

```
import "./domain.cml"
import "./booking.cml"
import "./voyages.cml"
import "./locations.cml"

BoundedContext Routing implements Routing {
	domainVisionStatement = "How each Cargo will travel: the planned chain of Legs over scheduled
		Voyages that meets its Route Specification, and whether a Cargo currently has such a plan."

	Aggregate Itineraries {
		"The planned journey of one **Cargo**: an ordered chain of **Leg**s that begins at its
		 **Origin** and ends at its **Destination**. An Itinerary is only a plan; it says nothing
		 about what has actually happened to the cargo."
		ValueObject Itinerary {
			hint = "avoid=Route Plan|Journey|Trip"
			- List<Leg> legs size="min=1" hint="has"
			- List<Transshipment> transshipments hint="has"
		}

		"One stretch of an **Itinerary** on which the **Cargo** stays aboard a single **Voyage**, …"
		ValueObject Leg {
			hint = "avoid=Segment|Hop|Stage"
			- Voyage voyage required -- "is sailed on"
			- Location loadsAt required -- "loads at"
			- Location unloadsAt required -- "unloads at"
		}

		"The shortest gap allowed at a **Transshipment** between unloading from one **Leg** and …"
		ValueObject MinimumConnectionTime {
			hint = "kind=policy, status=proposed"
			- Transshipment transshipment -- "limits"
		}
	}

	Aggregate Routing {
		"An **Itinerary** put forward as one possible way to meet a **Route Specification**, …"
		ValueObject RouteCandidate extends @Itinerary
	}
}
```

**Names.** A CML name is an identifier (`[A-Za-z_][A-Za-z0-9_]*`), so "Route Specification" is written `RouteSpecification` and read back by splitting at capitals (`TrackingID` gives "Tracking ID").
A name that does not survive that (`UN/LOCODE`, `Estimated Time of Arrival`) is given in the hint: `name=UN/LOCODE`.
About 300 words are reserved by the grammar, among them `Service`, `Event`, `Value`, `Domain`, `Module`, `Flow`, `Key`, `state`, `type`, `event`, `description` and `owner`; a name spelt like one of them is written `^Service`.

**Files.** `domain.cml` imports every context file. A context file holds one `BoundedContext`, and its file name is the context's id (`voyages.cml` holds `BoundedContext VoyageScheduling`, id `voyages`).
It imports `./domain.cml` (for its Subdomain) and every other context file it refers into. Imports are not passed on: importing `domain.cml` does not bring in what `domain.cml` imports.

**`domain.cml`.**

```
Domain CargoShipping {
	domainVisionStatement = "One paragraph on the domain."
	Subdomain Booking { type = CORE_DOMAIN }          // CORE_DOMAIN | SUPPORTING_DOMAIN | GENERIC_SUBDOMAIN
}

ContextMap CargoShippingMap {
	contains Booking, Routing, VoyageScheduling        // every context and external system named below
	contains PortTerminalSystem

	// What crosses the boundary: the // lines directly above a relationship are its description.
	Booking [S]->[C] Routing                            // customer-supplier; upstream is on the left
	VoyageScheduling [U,OHS]->[D] Routing               // open-host-service
	Handling [U,PL]->[D] Tracking                       // published-language
	CarrierScheduleFeed [U]->[D,CF] VoyageScheduling    // conformist
	PortTerminalSystem [U]->[D,ACL] Handling            // anticorruption-layer
	Locations [SK]<->[SK] Booking                       // shared-kernel; [P]<->[P] is partnership
}

BoundedContext PortTerminalSystem {                     // type = SYSTEM marks an external system
	type = SYSTEM
	domainVisionStatement = "What it is."
}
```

The model's name is the Domain's name; a context's role is the type of the Subdomain it `implements` (the Subdomain may carry the context's own name).

**Terms.** Inside an `Aggregate`, a term is an optional string (the definition, Markdown, other terms in `**bold**`, may run over several lines, `\"` and `\\` are the escapes), then a construct, a name, optionally `extends`, optionally a body:

| Kind | Written as |
| --- | --- |
| `entity` | `Entity Name` |
| `value` | `ValueObject Name` |
| `event` | `DomainEvent Name` |
| `action` | `Command Name` |
| `state`, `role`, `policy`, `concept` | `ValueObject Name { hint = "kind=state" … }` |

The body starts with at most one `hint = "key=value, key=value"` (the `=` after `hint` is required, and the hint must come before the references).
Keys: `kind` (the four kinds above only), `status` (`proposed` or `deprecated`), `replacedBy` (an identifier, or `Context.Identifier`; only with `status=deprecated`), `avoid` (words separated by `|`), `name`.
The group of a term is its Aggregate. Aggregate names must be unique across all contexts; where two contexts want the same heading, or a heading does not survive as an identifier, the heading is the string before the Aggregate: `"Customers" Aggregate BillingCustomers`.

**Relations.**

| Relation | Written as |
| --- | --- |
| `is-a` | `extends @Parent` when both are the same construct, `extends Parent` otherwise. One parent only. |
| `references` | `- Type name` |
| `has` | `- Type name hint="has"` |
| `state-of` | `- Type name hint="state-of"` |
| `produces` | `- Type name hint="produces"` |

| Cardinality | Written as |
| --- | --- |
| not stated | `- Type name` |
| `1` | `- Type name required` |
| `0..1` | `- Type name nullable` |
| `0..*` | `- List<Type> names` |
| `1..*` | `- List<Type> names size="min=1"` |

A label is the association label at the end of the line: `- Voyage voyage required -- "is sailed on"`.
Order on the line: type, name, cardinality, hint, label.
The reference's `name` is required by the grammar and means nothing to Clarity; two references in one term should differ in it.
`Type` is the bare identifier of a term in any context. When the term's own context, or two other contexts, declare that identifier, CML cannot say which is meant, and the context goes into the hint: `hint="references, context=Booking"`.

## Using it

```
node clarity.mjs lint | contexts | map | terms | term Cargo | sentences | review | mermaid | stats | export | fidelity | serve
node generate.mjs                 # rewrite model/ from the canonical YAML
node --test                       # 42 tests: fidelity, the planted findings, 33 format-specific lint cases, the cross-check

node tools/install.mjs            # once: fetch the Context Mapper CLI 6.12.0 (22 MB) into .tools/, compile the harness
node clarity.mjs cml-validate     # the real parser, linker and validators, and a comparison with the adapter's reader
node clarity.mjs cml-generate     # Context Mapper's own generators, written to .tools/out/
```

Loading the model needs Node only. `cml-validate` and `cml-generate` need Java 11 or later (run here on OpenJDK 21) and the tooling under `.tools/` (git-ignored); `cml-generate` also needs Graphviz for the context map picture.

## Findings

### Fidelity

`node clarity.mjs fidelity` reports **100.0%** (846 of 846 fields, no lint finding lost or invented), and `lint` reports the same 5 warnings and 8 notes as the baseline.
That figure is reached only with conventions bolted on. What CML holds natively and what it does not:

| Part of the Clarity Domain Model | In CML | Native? |
| --- | --- | --- |
| Definition | The doc string before a domain object. | Yes. The bold mentions inside are opaque text to CML. |
| Kinds `entity`, `value`, `event`, `action` | `Entity`, `ValueObject`, `DomainEvent`, `Command` | Yes (54 of 86 terms). |
| Kinds `state`, `role`, `policy`, `concept` | `ValueObject` plus `hint kind=` | **No** (32 of 86 terms). CML's idiom for states, enum values with `aggregateLifecycle`, cannot hold relations or a status, and belongs to one Aggregate, whereas Routing's states are states of Booking's Cargo. A CML reader and CML's diagrams see 32 value objects that are not. |
| `status`, `replacedBy` | `hint` | **No** (10 terms). |
| `avoid` | `hint` | **No** (30 terms). |
| Names with spaces, lower-case words or a slash | CamelCase identifier; `hint name=` where that loses something | Partly. 2 terms and 1 group need the override. A context name has no override at all: CML could not hold a context called "Kinds of Thing". |
| `is-a` | `extends` | Yes, with limits: one parent, no label, and `@` is only linked within one construct (20 of 20 fit). |
| `references` | `- Type name` | Yes (46). |
| `has`, `state-of`, `produces` | `hint` on the reference | **No** (43 of 109 relations). CML has one kind of reference. |
| Label | `-- "label"` | Yes. |
| Cardinality | `required`, `nullable`, `List<>`, `size="min=1"` | Mostly. CML has no "not stated": its own diagrams read a plain reference as exactly one (24 relations). |
| Relation to a term of another context | The bare identifier, plus an import | Yes while the name is unique. **No** for a name two contexts share: `hint context=`, which CML's own linker does not know (see below). |
| Term group | `Aggregate` | Bent. An Aggregate is a consistency boundary, not a heading; its name must be unique in the whole model, so Billing's "Customers" is `BillingCustomers` with the heading in a string. A term outside any group cannot be written at all. |
| Context summary, model summary | `domainVisionStatement` | Yes. |
| Context role | `Subdomain { type = … }` and `implements` | Yes, in two places. |
| Context id next to a display name | The file name | **No**. CML has one name per context. |
| External system | `BoundedContext { type = SYSTEM }` | **No**; a convention. CML relates Bounded Contexts only. |
| Context relationship and its pattern | `[S]->[C]`, `[U,OHS]->[D]`, `[SK]<->[SK]` … | Yes, and richer than Clarity: CML can combine patterns. |
| Description of a relationship | The `//` comment above it | **No** (17 of 17). CML relationships have `implementationTechnology`, `exposedAggregates` and `downstreamRights`, and no description. The official parser throws the comment away. |

In numbers: 59 of 86 terms carry a hint, 44 of 89 references carry one, 17 descriptions live in comments, 89 reference names are there only because the grammar wants them, and 29 import lines are there only for the tooling.

**The same word in two contexts is where CML fits worst.** CML refers to a domain object by its bare name, with no way to name the context.
Billing's Customer "pays on behalf of" Booking's Customer cannot be said in CML; Clarity reads `context=Booking` from the hint, and `cml-validate` shows that Context Mapper links that reference to Billing's own Customer instead.
Put the whole model in one file (`node generate.mjs <dir> --single`) and it is worse: Context Mapper then links all three of Billing's references to `Customer` to *Booking's* Customer, two of which mean Billing's own, and warns for `Customer` and for `Claim` that "The name 'Customer' is used for multiple domain objects. We suggest to keep the names of domain objects distinct."
The tool's advice is the opposite of the reason the contexts exist.

**One file or many.** CML's `import` works, including the cycles between context files. I chose one file per context: small files, local diffs, and the file name gives the id.
The price is the import lists, and that Context Mapper's check that a reference only reaches a context the map relates looks for the map *in the same file*: split, it warns on all 30 cross-context references; in one file it warns on two, `Itinerary` from Booking (Booking is upstream of Routing, and CML only lets a downstream context refer upstream) and `Unload` from Billing, which is exactly the planted `unrelated-mention`.

### Reading it without tooling

In a plain editor the files read as code, not as a glossary: definitions are intact and readable, but a term's name is `EstimatedTimeOfArrival`, a relation is `- HandlingHistory handlingHistory required -- "is derived from"`, and every name is said twice.
A domain expert can read a definition; I would not expect one to check the relations in this form, and the `hint` strings need this README.
GitHub has no syntax highlighting for `.cml` and shows it as plain text with tabs eight wide. A pull-request diff is clean: one line per relation, a term is one block, nothing is positional.
The Context Map reads well, arguably better than YAML: `Booking [S]->[C] Routing` under two lines of prose.

### Writing and changing it

Each edit was made on a scratch copy and compared, field for field, with the same edit made to a copy of the YAML baseline.

| Edit | Files | Lines | Left half done, the adapter reports | Context Mapper (full validation) reports |
| --- | --- | --- | --- | --- |
| Rename `Leg` to `Passage` | 4 | 34 | Declaration only: 3 × `cml-unresolved` on the references to `Leg`, 7 × `undefined-mention` on the definitions that still say **Leg** | 3 × "Couldn't resolve reference"; nothing about the prose |
| Add `Hazardous Cargo` | 1 | 6 | Written as `extends @Cargo`, as every other `extends` in the model is: `cml-extends` (a ValueObject cannot `@`-extend an Entity). Import forgotten: `cml-import`, with the line to add | The same two, both as "Couldn't resolve reference" |
| Move `Tracking ID` to Tracking | 2 | 11 | Block moved, nothing else: `cml-import` (booking.cml must now import tracking.cml) | "Couldn't resolve reference to SimpleDomainObject 'TrackingID'" |

The same edits in the YAML baseline: 4 files and 34 lines, 1 file and 9 lines, 2 files and 16 lines.

What was awkward:

- **Rename.** 4 of the 17 changed lines are structure (the declaration and three references); the other 13 are prose, in definitions, summaries and map comments. Context Mapper's rename refactoring in an IDE would do the 4. The identifier `Leg` is at least one exact token, so `\bLeg\b` finds every use.
- **Add.** The new term is a `concept` that is a kind of an `entity`, so it is the one `extends` in the model that must be written without `@`, and it reaches into a context Booking had not imported. Forgetting `kind=concept` is not an error anywhere: the term silently becomes a `value`.
- **Move.** The best case for CML: nothing that refers to `TrackingID` changes, because references carry no context. The group follows from the Aggregate the block lands in. The only extra line is an import.

### Linting

The adapter reports, each with file and line (all demonstrated in `test.mjs`):

| Code | Fires when |
| --- | --- |
| `cml-syntax` | Anything the grammar does not allow: an open brace or quote, `hint:` for `hint =`, a hint after the references, a reference without a name, an unknown escape, a misspelt construct. Only the first three per file are shown. |
| `cml-keyword` | A reserved word is used as a name without `^`. |
| `cml-unresolved` | A reference, `extends`, `replacedBy`, `context=`, `implements` or a map entry names something that is not declared. |
| `cml-ambiguous` | A reference names an identifier that two other contexts declare. |
| `cml-import` | A file refers to something declared in a file it does not import, or imports a file that is not there. |
| `cml-extends` | `extends @X` across two constructs. |
| `cml-hint` | An unknown or repeated key, a stray comma, `avoid` separated by commas, `kind=` for a kind that has its own construct or on the wrong construct, `replacedBy` without `status=deprecated`. |
| `cml-cardinality` | `required` with `nullable`, `notEmpty`, `size` on a single reference or with another value, `required` on a list. |
| `cml-duplicate` | Two Aggregates, Bounded Contexts or Subdomains with one name (errors, as in Context Mapper); two references with one name in a term (warning). |
| `cml-map` | A relationship with a context that `contains` does not list, a role that does not exist, `S` without `C`, a relationship of a context with itself, no Context Map. |
| `cml-pattern` | A plain `[U]->[D]` relationship (error: no pattern), or several patterns on one relationship (warning: Clarity keeps the first). |
| `cml-ignored` | Valid CML the Clarity Domain Model has no place for: attributes, operations, services, modules, enums, traits. |

Values (`kind`, `status`, relation type) and duplicate terms are left to the core's `invalid-value` and `duplicate-term`.

**What the official tooling validates.** It ran, and this is what happened:

- `cm validate -i file.cml`, the stock CLI command, reports **syntax errors only**. It loads the file and prints the parser's errors; it never resolves a reference and never runs the validators. A file with `- Nope nope` or a missing import "has been validated without errors".
- The full check (parser, linker, validators) is what the Eclipse and VS Code plug-ins run. `tools/CmlCheck.java`, 190 lines against the CLI's jars, runs it from the command line. On `model/` it reports 0 errors and the 30 "not reachable" warnings described above. On the broken copies it found the same seven problems as the adapter (reserved word, cross-construct `extends`, missing import, duplicate Aggregate, context not on the map, hint out of place, reference without a name), with harder messages: a reserved word gives `no viable alternative at input 'Service'` followed by seven errors that follow from it.
- `cml-validate` also compares what the official parser read with what the adapter's reader read, token for token where it matters (every definition, hint, reference, flag, label and line number, every relationship and its roles): **no differences** on `model/`. On 17 small probes for reserved words the two agreed as well.
- The generators (`cml-generate`): the stock `cm generate` of 6.12.0 **fails on any file that uses `import`** ("resolve against non-hierarchical or relative base"), so `tools/CmlGenerate.java` calls the same generators with an absolute URI. A person then gets a Context Map picture (PNG and SVG through Graphviz: contexts as ellipses, U/D, OHS, PL, ACL, CF and "Shared Kernel" on the edges), and 32 PlantUML files (class diagrams per context and per Aggregate; source text, rendering needs PlantUML, which was not installed).
  None of it shows a single definition, a status, an avoid word or a relationship description. The class diagrams call every state, role and policy a "Value Object" and draw no line for a reference that crosses a context.
  The "generic" generator with a 29-line Freemarker template (`tools/glossary.md.ftl`) does produce a Markdown glossary with definitions, hints and relations, so the text can be got out with official tooling, by writing the view oneself.

**What cannot be checked by anyone.** Context Mapper knows nothing of the hint conventions, the comments or the bold mentions, which is where 37% of the kinds, 39% of the relation types and all of the statuses live. Those are checked by this adapter only.

### For an agent

`node clarity.mjs stats`: 8 files, 822 lines, 32,478 bytes; the YAML baseline is 8 files, 1,031 lines, 39,580 bytes. The largest file is `booking.cml`, 125 lines.
Prose (definitions, summaries, descriptions) is 18,193 bytes in both, so CML is 56% language and 44% structure where YAML is 46% and 54%: 12.3 KB of structure against 19.4 KB.

To answer "what is X and what is it related to?": read the context file of X (1.8 to 5.2 KB) for the definition and the outgoing relations, and `grep -w X model/*.cml` for the incoming ones, which works because a term is one exact token wherever it is referred to.

**Is CML better for agents to read and write than Markdown?** No, on this evidence.

- *Reading.* A little more exact than Markdown and about the same size (the Markdown prototype next door was 29 KB when this was written). Typed references and one token per term help. The conventions hidden in `hint` strings do not: an agent that knows CML still has to be told them.
- *Writing.* Worse. Everything I wrote by hand, and everything the generator wrote, parsed first time, so the syntax itself is not the problem. A second, small model (two contexts, nine terms, one external system) written from the rules above came out right first time in both the adapter and Context Mapper; I wrote those rules, so that says little about an agent meeting them cold. The problems are the rules that sit outside the visible pattern: 300 reserved words that include ordinary domain words (`Service`, `Event`, `Value`, `state`, `type`); the hint before the references and with `=`; `@` on `extends` only within one construct; imports that are not passed on; Aggregate names unique across the model; every context listed under `contains`. Each was either a mistake I made while building this or one the "add" edit walks into. An agent has to run a checker after every edit, and the one that comes with the language (`cm validate`) does not catch most of them.
- *The ecosystem.* Context Mapper is a research project with an Eclipse plug-in, a VS Code extension and a CLI. The newest release on Maven Central is 6.12.0 of August 2024, and the CLI repository's last commit is from June 2025. Its strengths (service decomposition, MDSL contracts, architectural refactorings, UML) are for designing software from a model, and none was of use for keeping a ubiquitous language. A team that already draws its design in Context Mapper would get this for little; a team adopting it to hold a glossary would be adopting a JVM tool whose own views leave the glossary out. The plug-ins were not tried here (no desktop).

### Tooling and dependencies

- **Loading: nothing but Node.** The adapter uses a hand-written reader for the CML subset (`cml.mjs`, 614 lines) and no JVM. Cold `load` in a fresh process: **19 ms** median of 5 (17.8 to 22.6); repeated in one process, as hot reload does, 3 ms. The YAML baseline: 39 ms and 15 ms. `serve` reported "86 terms loaded in 24.7 ms" and reloaded on a change with the right error and line.
- **Why not the official parser at load time.** The same model through the real parser, linker and validators takes **1.55 s** median of 5 (1.54 to 2.08), nearly all of it JVM and Xtext start-up; `cm validate` takes 1.3 s. That is 80 times slower per reload, and needs Java and 22 MB of jars. A second parser can drift, which is what `cml-validate` and the last test are for; the drift it has found so far is none.
- **Getting the official tooling.** The GitHub release download URLs I tried for `context-mapper-cli` returned 404, and the GitHub API was not reachable from this sandbox to list the release's files; the same distribution is on Maven Central: `context-mapper-cli-6.12.0.tar`, 22.6 MB, 39 jars, checked against its published SHA-256. It ran on OpenJDK 21 as it came (the jars are built for Java 11), with no Maven or Gradle project. Compiling the two harness files takes 1.4 s. `.tools/` is 44 MB with the archive kept.
  From the first download to a validated file took a few minutes; finding out that `cm validate` does not validate took reading its source.
- Graphviz came from `apt-get install graphviz` (after `apt-get update`). Each generator run is 1.5 to 2.5 s.

Two gaps in `core/` met on the way, both worked round here:

- `fidelity` compares lint findings by the term they are attached to, and `shared-name` is attached to whichever of the two terms the adapter lists first. An adapter that lists terms in Context Map order instead of file-name order gets "2 lint findings lost, 2 invented" for an identical model. The adapter therefore lists terms file by file in alphabetical order.
- The CLI cannot be pointed at another directory, so linting a scratch copy of the model (for the three edits) needs a script of one's own. A `--model <dir>` option would do.

### Verdict

CML holds the Context Map well, and it holds definitions and typed, labelled, counted references in a compact text that a 600-line reader and the official parser read identically; the files are 18% smaller than the YAML and load in 19 ms without any tooling.
That is the strongest reason to choose it, together with real validation of references for a team that already works in Context Mapper.
The strongest reason not to is that CML models software design, not language: four of eight kinds, three of five relation types, status, avoid words, external systems and every relationship description had to go into hint strings and comments that no Context Mapper tool reads, and the tool actively discourages the same word in two contexts and cannot refer to one of them.
The owner's concern is confirmed in a sharper form than stated: the files are readable without the tooling, but the tooling shows a person less than the files do, because its views leave out the definitions.
Nor is it better for agents: reading is on a par with Markdown, writing has more silent rules, and the checker an agent would need is this prototype's adapter, not Context Mapper.
I would not choose it as the standard; I would keep an exporter to CML in mind for teams that want Context Mapper's diagrams.
