# The example domain: Cargo Shipping

An example domain model in [the Glossary Format](../../docs/glossary-format.md): start at [`GLOSSARY-MAP.md`](GLOSSARY-MAP.md).
The domain is cargo shipping, the sample domain DDD has used since its first book: a customer books cargo to be moved between ports, the line routes it over scheduled voyages, handles it at each port, reports how far it has got, and invoices for the carriage.
All definitions are written for this repository in our own words.

```sh
npm run clarity -- lint --model examples/cargo-shipping
npm run serve -- --model examples/cargo-shipping
```

## Bounded Contexts

| Context | Kind | Terms | What it holds |
| --- | --- | --- | --- |
| Booking (`booking`) | core | 15 | What a customer asked to have moved, from where, to where and by when. |
| Routing (`routing`) | core | 11 | The planned journey of each cargo and whether that plan still fits. |
| Voyage Scheduling (`voyages`) | supporting | 12 | Which vessels sail where and when. |
| Handling (`handling`) | core | 14 | What was actually done to each cargo on the quay, as unalterable facts. |
| Tracking (`tracking`) | core | 15 | How far each cargo has got, derived by comparing the plan with the facts. |
| Billing (`billing`) | generic | 13 | What is owed for the carriage and by whom. |
| Locations (`locations`) | supporting | 6 | Places and their codes, which the five contexts that name a place all use. |

That is 86 terms and 109 relationships between them, 32 of which cross a context boundary.
Each glossary declares the terms it takes from other contexts under `## From other contexts`, 57 in all.
Four external systems feed the model: the Port Terminal System, the Carrier Schedule Feed, the Customs Authority and the Accounting System.
The Customs Authority has a glossary of its own, `customs-authority/GLOSSARY.md`, with the two words Handling takes from it: Hold Notice and Release Notice.
The Context Map has 17 relationships. In twelve, one context needs another or an external system. In five, Locations and another context need each other.
`npm run clarity -- map --model examples/cargo-shipping` counts what crosses each.

## Things worth looking for

- **The same word, two meanings.** `Customer` is the party that books (Booking) and the party that pays (Billing). `Claim` is the collecting of cargo (Handling) and a demand for compensation (Billing). Lint lists both as `shared-name`.
- **Near neighbours.** `Misrouted` (Routing: the plan is wrong) and `Misdirected` (Tracking: the cargo strayed from a sound plan); `Leg` (Routing) and `Carrier Movement` (Voyage Scheduling); `Arrival Deadline` (a promise) and `Estimated Time of Arrival` (an expectation).
- **Open questions.** Six terms are `proposed`, each saying what is still undecided: `Consignee`, `Minimum Connection Time`, `Delay`, `Misdirection Alert`, `Overdue` and `Inland Depot`.
- **History.** `Planned Route`, `Stop` and `Inspect` are deprecated and name their replacements; the first is replaced by a term in another context.
- **Awkward names.** `UN/LOCODE` contains the slash that also separates a context from a term name, and a `Leg` refers to `Location` twice under two different labels.

## Deliberate flaws

The model is not clean on purpose.
Each warning below is planted so that the Rules have real findings to report.

| Rule | Where | Why it is there |
| --- | --- | --- |
| `uses-deprecated` | `voyages` / Schedule | Its definition still speaks of **Stop**s, the word that Port Call replaced. A leftover nobody cleaned up. |
| `undefined-mention` | `voyages` / Capacity | It is counted in **TEU**, a piece of jargon that no context defines. |
| `unrelated-mention` | `billing` / Demurrage | It "is counted from" `handling/Unload`, but the Context Map has no relationship between Billing and Handling. How does Billing learn of an Unload? |
| `relationship-points-downstream` | `booking` / Cargo | It "is assigned" `routing/Itinerary`, but the Context Map says that Routing needs Booking and not the other way round. Is it stated at the wrong end, or does each context need the other? |
| `deprecated-without-replacement` | `billing` / Surcharge | Retired with nothing named to use instead. |
| `orphan-term` | `tracking` / Dwell Time | Defined, but no relationship touches it and no definition mentions it. |
| `narrative-break` | `tracking` / Dwell Time | Written before **In Port**, the only term of Tracking it leans on, so a reader meets it with nothing to attach it to. |

Lint also reports eight expected `info` lines: two `shared-name` and six `proposed-term`.
There are no errors.
