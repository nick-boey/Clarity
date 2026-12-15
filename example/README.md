# The example domain: Cargo Shipping

Every prototype in this repository stores the same domain model, so that the formats can be compared like for like.
The domain is cargo shipping, the sample domain DDD has used since its first book: a customer books cargo to be moved between ports, the line routes it over scheduled voyages, handles it at each port, reports how far it has got, and invoices for the carriage.
All definitions are written for this repository in our own words.

The source of truth is the YAML in [`prototypes/00-yaml/model`](../prototypes/00-yaml/model): `domain.yaml` holds the contexts, external systems and Context Map, and there is one file of terms per context.
The other prototypes are transcriptions of it.
The shape of the model and the lint rules named below are described in [`docs/model.md`](../docs/model.md).

## Bounded Contexts

| Context | Kind | Terms | What it holds |
| --- | --- | --- | --- |
| Booking (`booking`) | core | 15 | What a customer asked to have moved, from where, to where and by when. |
| Routing (`routing`) | core | 11 | The planned journey of each cargo and whether that plan still fits. |
| Voyage Scheduling (`voyages`) | supporting | 12 | Which vessels sail where and when. |
| Handling (`handling`) | core | 14 | What was actually done to each cargo on the quay, as unalterable facts. |
| Tracking (`tracking`) | core | 15 | How far each cargo has got, derived by comparing the plan with the facts. |
| Billing (`billing`) | generic | 13 | What is owed for the carriage and by whom. |
| Locations (`locations`) | supporting | 6 | Places and their codes, a shared kernel for the five contexts that name a place. |

That is 86 terms and 109 relations, 32 of which cross a context boundary.
Four external systems feed the model: the Port Terminal System, the Carrier Schedule Feed, the Customs Authority and the Accounting System.
The Context Map has 17 relationships covering customer-supplier, open-host-service, published-language, conformist, anticorruption-layer and shared-kernel.

## Things worth looking for

- **The same word, two meanings.** `Customer` is the party that books (Booking) and the party that pays (Billing). `Claim` is the collecting of cargo (Handling) and a demand for compensation (Billing). Lint lists both as `shared-name`.
- **Near neighbours.** `Misrouted` (Routing: the plan is wrong) and `Misdirected` (Tracking: the cargo strayed from a sound plan); `Leg` (Routing) and `Carrier Movement` (Voyage Scheduling); `Arrival Deadline` (a promise) and `Estimated Time of Arrival` (an expectation).
- **Open questions.** Six terms are `proposed`, each saying what is still undecided: `Consignee`, `Minimum Connection Time`, `Delay`, `Misdirection Alert`, `Overdue` and `Inland Depot`.
- **History.** `Planned Route`, `Stop` and `Inspect` are deprecated and name their replacements; the first is replaced by a term in another context.
- **Awkward names.** `UN/LOCODE` contains the slash that also separates a context from a term name, and a `Leg` refers to `Location` twice under two different labels.

## Deliberate flaws

The model is not clean on purpose.
Each warning below is planted so that every prototype has the same real findings to report; anything else lint reports is a mistake in the transcription.

| Rule | Where | Why it is there |
| --- | --- | --- |
| `uses-deprecated` | `voyages` / Schedule | Its definition still speaks of **Stop**s, the word that Port Call replaced. A leftover nobody cleaned up. |
| `undefined-mention` | `voyages` / Capacity | It is counted in **TEU**, a piece of jargon that no context defines. |
| `unrelated-mention` | `billing` / Demurrage | It "is counted from" `handling/Unload`, but the Context Map has no relationship between Billing and Handling. How does Billing learn of an Unload? |
| `deprecated-without-replacement` | `billing` / Surcharge | Retired with nothing named to use instead. |
| `orphan-term` | `tracking` / Dwell Time | Defined, but no relation touches it and no definition mentions it. |

Lint also reports eight expected `info` lines: two `shared-name` and six `proposed-term`.
There are no errors.
