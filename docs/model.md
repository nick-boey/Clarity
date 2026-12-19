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
    { "id": "port-terminal-system", "name": "Port Terminal System", "summary": "…" }
  ],

  // The Context Map. Ends are ids of contexts or external systems.
  "contextRelationships": [
    {
      "upstream": "booking",
      "downstream": "tracking",
      "patterns": ["customer-supplier"],                   // one or more, see below
      "description": "Cargo and its Route Specification"   // what crosses the boundary
    }
  ],

  // The patterns the model allows, of those that must be: shared-kernel, partnership.
  "allowedPatterns": [],

  "terms": [
    {
      "id": "booking/cargo",           // "<context id>/<slug of name>", assigned by the core
      "context": "booking",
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
          "verb": "is booked against",    // the verb in lower case, to group relations by
          "cardinality": "1"              // optional: 1 | 0..1 | 0..* | 1..*
        }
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

### Relations

A relation runs from the term that declares it to its `target`, and reads back as a sentence.
It says one of three things.

| Type | Read as | Example |
| --- | --- | --- |
| `is-a` | *A* is a kind of *B* | A Receive is a kind of Handling Event. |
| `state-of` | *A* is a state of *B* | Misdirected is a state of a Cargo. |
| `verb` | *A* is related to *B* in the way its verb says | A Leg is sailed on exactly one Voyage. |

The verb is the model's own, and a model may use any verb it needs.
Only `is-a` and `state-of` mean something to Clarity itself: the `is-a-cycle` rule follows the first, and both are drawn differently.
`verbs(model)` in `packages/model`, the `clarity verbs` command and the Verbs page of the site list the verbs in use, so that a team can merge them over time.

### Context relationship patterns

`customer-supplier`, `conformist`, `anticorruption-layer`, `open-host-service`, `published-language`, `shared-kernel`, `partnership`, `separate-ways`, `unknown`.
For the symmetric patterns (`shared-kernel`, `partnership`, `separate-ways`, `unknown`) the order of `upstream` and `downstream` carries no meaning.
A relationship always has two ends, each one context or external system. A context that is related to every other in the same way has one relationship with each of them; an Authored Format may give a short way to write that (the Glossary Format has `every other context`), and the Translator writes it out.
`separate-ways` records a decision that two contexts are not connected, and relates nothing: the `unrelated-mention` rule still applies between them.
`unknown` says that two contexts are connected and that the pattern has not been decided. It relates them, and the `unknown-pattern` rule reports it until one is chosen.
A relationship has one or more patterns, in `patterns`. Each speaks for one part of it: `open-host-service` and `published-language` for what the upstream end offers, `conformist` and `anticorruption-layer` for how the downstream end receives it, `customer-supplier` for how the two plan, and the symmetric patterns for both ends. The `patterns-disagree` rule reports patterns that do not fit together.
`shared-kernel` and `partnership` tie two contexts so closely that neither can change alone. The `pattern-not-allowed` rule reports each until the model names it in `allowedPatterns`; an Authored Format gives a way to write that (the Glossary Format has `allow-patterns` in the front matter of its map).
A relation is stated by the context that needs the other's word, so one that crosses a boundary points upstream. The `relation-points-downstream` rule reports one that points the other way, unless a symmetric pattern joins the two contexts or each is upstream of the other in a relationship of its own.
Each pattern is spelt one way.
For any other spelling ("Customer–Supplier", "shared kernel", "ACL") the `invalid-value` Error names the spelling to write. A word that is no pattern ("translation") is kept as it was written, and the `unrecognised-pattern` Warning names the nearest pattern where there is one, until a Domain Owner chooses.
`patternMeant(written)` in `packages/model` is what works that out, for any Authored Format.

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
- A relation `target`, and `replacedBy`, may be written loosely: `"Itinerary"` (a term name, resolved in the declaring term's context first, then in any other context if exactly one defines it) or `"routing/Itinerary"` (context id or name, a slash, then the term name).
- `status` defaults to `accepted`, `kind` to `concept`, `avoid` and `relations` to empty.

### The Writer

A Writer is the part of a Translator that writes to the files. So far it does one thing:

```ts
export interface Writer {
  /** Gives a term a new name everywhere the model uses it. */
  rename: (files: ModelFiles, rename: { term: string; to: string }) => Promise<Written>;
}

interface Written {
  files: Record<string, string>;   // the new text of each file that changed, by path
  changed: WrittenLine[];          // { file, line, what } for each line changed
  leftAlone: WrittenLine[];        // lines that still say the old name in plain words
  refused?: string;                // why nothing was changed, when the rename was refused
}
```

A Writer writes nothing to disk: it is given the files and gives back the new text of those that changed, and `clarity rename` writes them.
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
| `unknown-context` | error | A term or a context relationship names a context that does not exist. |
| `dangling-relation` | error | A relation's target does not resolve to a term. |
| `ambiguous-target` | error | A loosely written target matches terms in several contexts. |
| `missing-definition` | error | A term has no definition. |
| `invalid-value` | error | A `kind`, `status`, relation `type`, `cardinality` or `pattern` is not one of the allowed values. |
| `deprecated-without-replacement` | warning | A deprecated term names no `replacedBy`. |
| `uses-deprecated` | warning | A relation targets, or a definition mentions, a deprecated term. |
| `undefined-mention` | warning | A definition puts a word in **bold** that is not a term anywhere in the model. |
| `unrelated-mention` | warning | A definition mentions, or a relation targets, a term of a context that the Context Map does not relate to this one. |
| `avoid-collides` | warning | A word listed under `avoid` is itself a term in the same context. |
| `renamed-from-current` | warning | A name listed under `renamedFrom` is still a term in that context. |
| `contradictory-relationship` | warning | Two contexts are said to go separate ways and another relationship joins them. |
| `unknown-pattern` | warning | A context relationship's pattern is `unknown`: nobody has yet decided how the two work together. |
| `unrecognised-pattern` | warning | A context relationship names a word that is no pattern, such as "translation". It is kept as written until a Domain Owner chooses the pattern it stands for. |
| `patterns-disagree` | error or warning | The patterns of one context relationship do not fit together. An Error for two downstream patterns, a symmetric pattern with any other, and `customer-supplier` with `conformist`. A Warning for `customer-supplier` with `open-host-service` or `anticorruption-layer`. |
| `pattern-not-allowed` | warning | A context relationship has `shared-kernel` or `partnership`, and the model's `allowedPatterns` does not name it. |
| `relation-points-downstream` | warning | A relation targets a term of a context that the Context Map has only downstream of this one. |
| `narrative-break` | warning | A term is written before every term of its context it is tied to, by a mention or a relation either way, and the term after it is not one of them. The first term of a group is not tested: the group is, in the same way, against the other groups. A term or a group tied to nothing in its context is not reported. |
| `orphan-term` | warning | A term takes part in no relation and no definition mentions it. In a context that states no relation yet, such terms are reported once for the context, with how many there are, and not one by one. |
| `is-a-cycle` | error | `is-a` relations form a loop. |
| `shared-name` | info | The same name is defined in more than one context (expected in DDD, listed so a person can check each is deliberate). |
| `unreviewed-term` | warning | A term is `unreviewed`, and its context is not under Review. |
| `proposed-term` | info | A term is still `proposed`. |

### A context under Review

Migrate brings every term in `unreviewed`, and leaves each context it brings in under Review (`underReview`).
While a context is under Review its Design Warnings are held back: the Warnings about how the model is designed, rather than how its files are written, which are settling for a Domain Owner in a Review.
They are `orphan-term`, `unrelated-mention`, `undefined-mention`, `avoid-collides`, `narrative-break`, `ungrouped-term`, `uses-deprecated`, `deprecated-without-replacement`, `relation-points-downstream` and `renamed-from-current`.
In their place `check` gives one Note for the context, and returns them apart from the other Findings, for `clarity review` to list:

| Code | Severity | Reported when |
| --- | --- | --- |
| `under-review` | info | A context under Review still has `unreviewed` terms or Design Warnings. It says how many of each. |
| `review-finished` | info | A context under Review has none of either left, and can stop being under Review. |

Errors, and the Warnings about the form of the files, are never held back.

### A model that has no relations yet

A glossary brought in from elsewhere usually has terms and definitions and no relations, so almost every term in it is an orphan.
`orphan-term` therefore reports a context that states no relation once, with the number of its terms that nothing mentions, and the Findings that matter more are not buried.
As soon as one term of the context states a relation, each remaining orphan of that context is reported on its own.
Nothing is switched off and nothing has to be switched back on.
