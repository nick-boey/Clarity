# 00 — YAML (the baseline)

The model is written as YAML in almost exactly the shape of the [Clarity Domain Model](../../docs/model.md).
`model/domain.yaml` holds the domain's name, the contexts, the external systems and the Context Map; each other file holds the terms of one context.
This is the canonical copy of the example domain, and the baseline the other formats are measured against: it is what you get if you store the data structure itself and design nothing.

## The format

`domain.yaml`:

```yaml
name: Cargo Shipping
summary: >-
  One paragraph.
contexts:
  - id: booking
    name: Booking
    role: core                 # core | supporting | generic
    summary: >-
      What the context holds.
    groups: [Bookings, Cargo, Customers]   # reading order of its terms
externalSystems:
  - id: port-terminal-system
    name: Port Terminal System
    summary: >-
      What it is.
contextRelationships:
  - upstream: booking
    downstream: routing
    pattern: customer-supplier
    description: >-
      What crosses the boundary.
```

`<context id>.yaml`:

```yaml
context: routing
terms:
  - name: Itinerary
    group: Itineraries
    kind: value                # optional, default concept
    status: proposed           # optional, default accepted
    replacedBy: Port Call      # only on a deprecated term
    definition: >-
      The planned journey of one **Cargo**: an ordered chain of **Leg**s …
    avoid: [Route Plan, Journey, Trip]
    relations:
      - { type: has, target: Leg, cardinality: "1..*" }
      - { type: references, target: voyages/Voyage, label: is sailed on, cardinality: "1" }
```

A target in the same context is the bare term name; in another context it is `<context id>/<Term Name>`.
The allowed values are listed in [`docs/model.md`](../../docs/model.md).

## Using it

```sh
node clarity.mjs lint
node clarity.mjs term Itinerary
node clarity.mjs serve
node --test
```

## Findings

### Fidelity

100% by construction: the file is the model.
Nothing had to be bolted on.

### Reading it without tooling

A plain editor shows a correct but flat list of records.
Definitions are readable, relations less so: `{ type: references, target: voyages/Voyage, label: is sailed on, cardinality: "1" }` has to be decoded into "a Leg is sailed on exactly one Voyage" in the reader's head.
GitHub renders YAML as highlighted text only: no headings, no links, no bold, so the `**bold**` mentions inside definitions show as asterisks.
A domain expert who is not a developer would not review this file; they would need the site.
A pull-request diff is clean and line-oriented, one relation per line.

### Writing and changing it

| Edit | Files touched | Lines changed | Left half done, what is caught |
| --- | --- | --- | --- |
| Rename `Leg` to `Passage` | 4 | 34 | Renaming only the `name:` line gives 3 `dangling-relation` errors and 9 `undefined-mention` warnings, each with file and line. Not caught: the 8 places where the word appears in prose without bold (the term's own definition, Context Map descriptions). |
| Add `Hazardous Cargo` | 1 | 9 | Nothing to catch. The new term's group must exist or the core adds it to the end of the context's groups silently. |
| Move `Tracking ID` to Tracking | 2 | 18 | Moving only the block gives 1 `dangling-relation` error for the relation that still says `booking/Tracking ID`. The bare `Tracking ID` target left behind in Booking still resolves (a bare name falls back to the one context that defines it), so the edit can be finished or left; both lint clean. |

What was awkward:

- Quoting. `cardinality: 1` is a number and `0..1` is a string; both must be quoted to be safe. A term called `No` or `On` would need quotes too.
- Folded scalars (`>-`) are the only comfortable way to write a multi-sentence definition, and indentation errors inside them are easy to make and hard to see.
- The order of terms in the file is the reading order, and nothing but the `group:` key on each term ties it to a heading, so a term can sit under the wrong neighbours unnoticed.

### Linting

The adapter reports YAML syntax errors with their line.
Everything else is the generic rules.
A JSON Schema would give editor completion and catch misspelt keys, which this prototype does not do: a misspelt key (`defintion:`) is reported only indirectly, as `missing-definition`.

### For an agent

8 files, 1,031 lines, 39.6 kB for 86 terms and 109 relations.
The largest term file is 150 lines.
Everything about a term's outgoing relations is in one block, so answering "what is X?" is one `grep -A` on `name: X`; incoming relations need a search across files or the CLI.
Agents write valid YAML reliably, and the shape is regular enough to be written correctly without running anything.

### Tooling and dependencies

One dependency (`yaml`).
Loading and checking the whole model takes about 23 ms in process; a CLI call takes under 0.1 s.

### Verdict

YAML is the cheapest format to build tooling for and the most reliable for an agent to write, and it loses nothing.
Its weakness is exactly the thing this project exists to fix: without the site it is not something a person who owns the domain will read and question, and on GitHub it is a wall of records.
It is the right baseline, and a reasonable choice only for a team that is content for the site to be the sole human view.
