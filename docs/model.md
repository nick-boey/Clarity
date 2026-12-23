# The Clarity Domain Model

A domain model is written in files, in an Authored Format.
A Translator reads those files into one in-memory form, the **Clarity Domain Model**, and everything a person or an agent looks at (findings, the command line, the local site) is drawn from that form and never from the files.
A new way of writing a model therefore needs only a new Translator.

```
 files on disk          Translator          Clarity Domain Model        Views
 (Glossary Format,  ->  load(dir)      ->   (this document)       ->   command line · JSON · site
  or another)           + its findings      + the Rules
```

The model is defined in [`packages/model`](../packages/model/src/model.ts), the Rules in [`packages/checking`](../packages/checking/src/rules.ts), and the Translator for [the Glossary Format](glossary-format.md) in [`packages/authoring`](../packages/authoring/src/glossary-format.ts).

## Shape

A nested context has a `parent` field holding the id of its immediate parent in the same model.
Top-level contexts omit the field. For example, Clarity exports Visibility with `"id": "visibility"` and `"parent": "viewing"`.
The [Glossary Format](glossary-format.md) reads this field from list indentation in the Glossary Map and falls back to the nearest enclosing Glossary directory. Other Translators can supply it directly.
An unknown parent, including an external system, produces an `unknown-context` Error. A context containing itself directly or indirectly produces a `context-cycle` Error.
Assembly drops the invalid parent link so the remaining model can be read.
Containment leaves Term ids, declared Outside Terms and Context Relationships unchanged.
A context written under a heading in a [shared Glossary](glossary-format.md) also has `"inline": true`. Its Source Locations point to the physical file and lines. Extracting it to a separate Glossary removes this flag and keeps the parent and ids.

The model is plain JSON.
`clarity export` prints it.

```jsonc
{
  "name": "Cargo Shipping",
  "summary": "One paragraph on what the domain is.",

  "contexts": [
    {
      "id": "booking",                 // slug, unique
      "name": "Booking",
      "summary": "What this Bounded Context holds.",
      "role": "core",                  // core | supporting | generic (the kind of subdomain)
      "groups": ["Cargo", "Customers"], // headings its terms are listed under, in reading order
      "underReview": true              // optional: still under Review, so its Design Warnings are held back
    }
  ],

  "externalSystems": [
    {
      "id": "port-terminal-system",
      "name": "Port Terminal System",
      "summary": "…",
      "groups": []                     // the headings its terms are listed under; empty when it has no terms
    }
  ],

  // The Context Map. Ends are ids of contexts or external systems.
  "contextRelationships": [
    {
      "upstream": "booking",           // the end that is needed
      "downstream": "tracking",        // the end that needs it, and states the relationship
      "mutual": true,                  // only when each end needs the other; left out otherwise
      "description": "Cargo and its Route Specification"   // the note of what crosses the boundary
    }
  ],

  // The Outside Terms each context declares, in the order written.
  "outsideTerms": [
    {
      "context": "tracking",           // the context that declares it
      "from": "booking",               // the context or external system it comes from
      "name": "Cargo",                 // as it was written
      "target": "booking/cargo",       // the id of the term, or null when there is no such term
      "note": "Here, only one that has been received."   // optional: what the context says of it
    }
  ],

  // What is not settled about the language, in the order the contexts are listed and then as written.
  "openQuestions": [
    {
      "id": "routing/7825bfeb",        // "<context id>/<hash of title>", assigned by the core; of the whole text where there is no title
      "context": "routing",            // the context that holds it
      "title": "Change of ship at a berth",   // optional: what is written before the first colon
      "text": "Change of ship at a berth: whether it starts a new **Leg**.",
      "askedOf": "voyage-scheduling",  // whose Domain Owner can answer; the same as "context" unless another is named
      "options": ["It does."],         // optional: the answers put forward
      "mentions": [{ "text": "Leg", "target": "routing/leg" }],   // as for a term, below
      "source": { "file": "routing/GLOSSARY.md", "line": 40 }
    }
  ],

  "terms": [
    {
      "id": "booking/cargo",           // "<context id>/<slug of name>", assigned by the core
      "context": "booking",            // the id of its context, or of its external system
      "name": "Cargo",
      "group": "Cargo",                // one of the context's groups, or null
      "kind": "entity",                // optional, see below
      "status": "accepted",            // accepted | proposed | deprecated | unreviewed
      "definition": "Markdown. Other terms are written in **bold**.",
      "avoid": ["Shipment", "Consignment"],   // words that must not be used for this term
      "replacedBy": null,              // for a deprecated term: the id of the term to use instead
      "renamedFrom": [],               // names it used to go by: { name, context }
      "relations": [
        {
          "type": "verb",                 // is-a | state-of | verb
          "target": "booking/route-specification",
          "label": "is booked against",   // the verb as it was written
          "verb": "is booked against",    // the verb in lower case, to group term relationships by
          "cardinality": "1"              // optional: 1 | 0..1 | 0..* | 1..*
        }
      ],
      // Each name in bold in the definition, and the term it points at.
      "mentions": [
        { "text": "Route Specification", "target": "booking/route-specification" }
        // "target" is null when the name is not a term. "undeclared" then lists the ids of the terms
        // of other contexts that go by the name and that this context does not declare.
      ],
      "source": { "file": "model/booking.yaml", "line": 12 }   // where it was read from
    }
  ]
}
```

### Term kinds

`kind` is optional and says what sort of word the term is.
It is deliberately about language, not code.

| Kind | Meaning |
| --- | --- |
| `entity` | A thing with identity that persists and changes. |
| `value` | A description with no identity of its own. |
| `event` | Something that happened. |
| `action` | Something done, usually a verb. |
| `state` | A condition a thing can be in, usually an adjective. |
| `role` | A part a person or system plays. |
| `policy` | A rule that decides. |
| `concept` | Anything else. The default. |

### Term relationships

A term relationship runs from the term that states it to its `target`, and reads back as a sentence.
In the JSON it is one of a term's `relations`.
It says one of three things.

| Type | Read as | Example |
| --- | --- | --- |
| `is-a` | *A* is a kind of *B* | A Receive is a kind of Handling Event. |
| `state-of` | *A* is a state of *B* | Misdirected is a state of a Cargo. |
| `verb` | *A* is related to *B* in the way its verb says | A Leg is sailed on exactly one Voyage. |

The verb is the model's own, and a model may use any verb it needs.
Only `is-a` and `state-of` mean something to Clarity itself: the `is-a-cycle` rule follows the first, and both are drawn differently.
`verbs(model)` in `packages/model`, the `clarity verbs` command and the Verbs page of the site list the verbs in use, so that a team can merge them over time.

### Context relationships

A context relationship says that one context needs words of another, or of an external system.
It is stated by the end that needs, `downstream`, and points at the end that is needed, `upstream`: the same way a term relationship points.
`mutual` is present when each end needs the other, and the order of the two ends then carries no meaning.
`description` is the note of what crosses the boundary.

A context relationship has no pattern. What kind of relationship it is can be read from its note and from what crosses it.
`crossings(model)` in `packages/model` gives, for each pair of contexts and each direction, the term relationships that run from a term of one to a term of the other, and the mentions that do and are not already stated as a term relationship.
`clarity map` counts them, and `clarity crossing <context> <other>` lists them.

A relationship always has two ends, each one context or external system. A context that is related to every other in the same way has one relationship with each of them; an Authored Format may give a short way to write that (the Glossary Format has `every other context`), and the Translator writes it out.
Two contexts with no relationship are not connected, and the `unrelated-mention` rule applies between them.
A term relationship is stated by the context that needs the other's word, so one that crosses a boundary points at the needed context. The `relationship-points-downstream` rule reports one that points the other way, unless the relationship between the two contexts is `mutual` or each is said to need the other in a relationship of its own.

### Outside Terms

An Outside Term is a term of another context, or of an external system, that a context declares it uses.
Where the model has `outsideTerms`, a name is looked for among a context's own terms and then among the terms it declares, and nowhere else. A name that only another context defines, and that this context does not declare, points at nothing: its mention has a `target` of null and lists the terms it might have meant in `undeclared`.
`outsideTermsOf(model, context)` in `packages/model` gives each Outside Term of a context with the terms of the context that use it, and those it uses and has not declared.

An external system may have terms. They are among the model's `terms`, with the id of the external system as their `context`, and the external system's `groups` lists the headings they are written under.
For a name, an external system that has terms stands as a context does: a context declares its terms as Outside Terms, relates to them and mentions them.

## What a Translator hands over

A Translator reads one Authored Format. It is an object of four parts, and two more that it need not have:

```ts
export interface Translator {
  /** The name of the Authored Format. */
  format: string;
  /** Reads the model kept below a directory on disk. */
  load: (dir: string) => Promise<Translated>;
  /** Reads the model kept in any set of files: a directory, or the files of one commit. */
  read: (files: ModelFiles) => Promise<Translated>;
  /** Whether a path is one of the files this format keeps a model in. */
  holdsModel: (path: string) => boolean;
  /** The directories a model is kept in, among the paths of model files. Optional. */
  modelRoots?: (paths: string[]) => string[];
  /** Writes changes to a model back into its files. A Translator need not have one. */
  writer?: Writer;
}

interface Translated {
  model: RawModel;
  diagnostics: Finding[];
  files?: string[];
  /** For Checks: the directory each context's language applies to, the Checks asked for, and paths to leave alone. */
  scopes?: { context: string; dir: string }[];
  checks?: { check: string; options: Record<string, string>; source?: Source }[];
  leftOut?: string[];
}
```

`read` and `holdsModel` are what let [History](history.md) read the model as it stood at any commit, without checking the commit out.
`modelRoots` is what lets it follow a model whose directory has moved: for the Glossary Format, a model is kept in each directory that has a `GLOSSARY-MAP.md`. With a Translator that has none, History reads only the directory the model is in now.

The raw model is the shape above with three relaxations, so that a Translator stays small:

- `id` on a term is omitted. It is assigned when the model is normalised.
- A `target` of a term relationship, and `replacedBy`, may be written loosely: `"Itinerary"` (a term name) or `"routing/Itinerary"` (context id or name, a slash, then the term name). A bare name is resolved in the context of the term that states it first, and then among the Outside Terms that context declares.
- `outsideTerms` may be left out, by an Authored Format that has no way to declare them. A bare name is then looked for in any other context, and resolves if exactly one defines it. Versions 1 and 2 of the Glossary Format are read so.
- An Outside Term names its `context` and the context it comes `from` by id or by name, and has no `target`: that is worked out.
- `status` defaults to `accepted`, `kind` to `concept`, `avoid` and `relations` to empty.

### The Writer

A Writer is the part of a Translator that writes to the files. It does one thing, and may do two more:

```ts
export interface Writer {
  /** Gives a term a new name everywhere the model uses it. */
  rename: (files: ModelFiles, rename: { term: string; to: string }) => Promise<Written>;
  /** Rewrites files written in an older Format Version as the newest one. */
  upgrade?: (files: ModelFiles) => Promise<Written>;
  /** Writes into the files the Outside Terms each context uses, and takes out those it no longer uses. */
  declareOutsideTerms?: (files: ModelFiles) => Promise<Written>;
}

interface Written {
  files: Record<string, string>;   // the new text of each file that changed, by path
  changed: WrittenLine[];          // { file, line, what } for each line changed
  leftAlone: WrittenLine[];        // lines that still say the old name in plain words
  refused?: string;                // why nothing was changed, when the rename was refused
}
```

A Writer writes nothing to disk: it is given the files and gives back the new text of those that changed, and `clarity rename`, `clarity upgrade` and `clarity declare` write them.
A file it is not asked to change comes back as it was.
The Writer for the Glossary Format does not print a file from the model. It rewrites the lines that state what changed and leaves every other line, and every line ending, alone.
Writing a whole model out, which would move a model from one format to another, is not built.

A finding is `{ severity: "error" | "warning" | "info", code, message, file?, line?, term? }`.
The Translator reports what only it can know, such as a line it cannot read.
`check()` in `packages/checking` then normalises the model and applies the Rules below.
A [Check](checks.md) is not a Rule: it tests code against the model, runs only when the model's files ask for it, and has a command of its own.

## The Rules

| Code | Severity | Fires when |
| --- | --- | --- |
| `duplicate-term` | error | A context defines the same term twice. |
| `unknown-context` | error | A term, context relationship or parent link names an unknown context. |
| `context-cycle` | error | A context contains itself directly or through other contexts. |
| `dangling-relation` | error | The target of a term relationship does not resolve to a term. |
| `ambiguous-target` | error | A loosely written target matches terms in several contexts. |
| `missing-definition` | error | A term has no definition. |
| `invalid-value` | error | A `kind`, a `status`, the `type` of a term relationship or a `cardinality` is not one of the allowed values. |
| `deprecated-without-replacement` | warning | A deprecated term names no `replacedBy`. |
| `uses-deprecated` | warning | A term relationship targets, or a definition mentions, a deprecated term. |
| `undefined-mention` | warning | A definition or an Open Question puts a word in **bold** that is not a term anywhere in the model. |
| `undeclared-outside-term` | warning | A term relationship targets, or a definition or an Open Question mentions, a term of another context that the context does not declare among its Outside Terms. Such a mention points at nothing. |
| `unused-outside-term` | warning | A context declares an Outside Term that none of its terms or Open Questions relates to or mentions. |
| `dangling-outside-term` | error | A context declares an Outside Term that the context it is said to come from does not have. |
| `ambiguous-outside-term` | error | A context declares the same name from two contexts. |
| `duplicate-outside-term` | warning | A context declares the same term from the same context twice. |
| `redundant-outside-term` | warning | A context declares one of its own terms as an Outside Term. |
| `unused-external-term` | warning | An external system has a term that no term of a context relates to or mentions. |
| `unrelated-mention` | warning | A definition mentions, or a term relationship targets, a term of a context that the Context Map does not relate to this one. |
| `avoid-collides` | warning | A word listed under `avoid` is itself a term in the same context. |
| `renamed-from-current` | warning | A name listed under `renamedFrom` is still a term in that context. |
| `relationship-points-downstream` | warning | A term relationship targets a term of a context that needs this one, and that this one is not said to need. |
| `narrative-break` | warning | A term is written before every term of its context it is tied to, by a mention or a term relationship either way, and the term after it is not one of them. The first term of a group is not tested: the group is, in the same way, against the other groups. A term or a group tied to nothing in its context is not reported. |
| `orphan-term` | warning | A term takes part in no term relationship and no definition mentions it. In a context that states no term relationship yet, such terms are reported once for the context, with how many there are, and not one by one. |
| `is-a-cycle` | error | `is-a` term relationships form a loop. |
| `shared-name` | info | The same name is defined in more than one context (expected in DDD, listed so a person can check each is deliberate). |
| `unreviewed-term` | warning | A term is `unreviewed`, and its context is not under Review. |
| `proposed-term` | info | A term is still `proposed`. |
| `open-question` | info | A context has an Open Question. |
| `untitled-question` | warning | An Open Question has no title before its first colon. |
| `duplicate-question` | warning | Two Open Questions of one context have the same title. |

### A context under Review

Migrate brings every term in `unreviewed`, and leaves each context it brings in under Review (`underReview`).
While a context is under Review its Design Warnings are held back: the Warnings about how the model is designed, rather than how its files are written, which are for a Domain Owner to settle in a Review.
They are `context-parent-mismatch`, `orphan-term`, `unrelated-mention`, `undefined-mention`, `avoid-collides`, `narrative-break`, `ungrouped-term`, `uses-deprecated`, `deprecated-without-replacement`, `relationship-points-downstream` and `renamed-from-current`.
In their place `check` gives one Note for the context, and returns them apart from the other Findings, for `clarity review` to list:

| Code | Severity | Reported when |
| --- | --- | --- |
| `under-review` | info | A context under Review still has `unreviewed` terms or Design Warnings. It says how many of each. |
| `review-finished` | info | A context under Review has none of either left, and can stop being under Review. |

Errors, and the Warnings about the form of the files, are never held back.

### A model that has no term relationships yet

A glossary brought in from elsewhere usually has terms and definitions and no term relationships, so almost every term in it is an orphan.
`orphan-term` therefore reports a context that states no term relationship once, with the number of its terms that nothing mentions, and the Findings that matter more are not buried.
As soon as one term of the context states a term relationship, each remaining orphan of that context is reported on its own.
Nothing is switched off and nothing has to be switched back on.
