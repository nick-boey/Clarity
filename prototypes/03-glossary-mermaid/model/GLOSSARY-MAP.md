# Cargo Shipping

A shipping line moves cargo between ports on behalf of its customers.
A customer books cargo with an origin, a destination and a deadline; the line plans the journey over scheduled voyages, records what is done to the cargo at each port, tells the customer how far it has got, and invoices for the carriage.
The model is split into seven Bounded Contexts because different parts of the business use the same words, such as Customer and Claim, for different things.

## Contexts

- [Booking](booking/GLOSSARY.md) `booking` (core)
- [Routing](routing/GLOSSARY.md) `routing` (core)
- [Voyage Scheduling](voyages/GLOSSARY.md) `voyages` (supporting)
- [Handling](handling/GLOSSARY.md) `handling` (core)
- [Tracking](tracking/GLOSSARY.md) `tracking` (core)
- [Billing](billing/GLOSSARY.md) `billing` (generic)
- [Locations](locations/GLOSSARY.md) `locations` (supporting)

## External systems

- **Port Terminal System** `port-terminal-system` — The operating systems run by terminal operators, each with its own message format and its own words. They report what was done to cargo on the quay.
- **Carrier Schedule Feed** `carrier-schedule-feed` — The sailing schedules that carriers publish for their vessels, with later corrections when a sailing runs early or late.
- **Customs Authority** `customs-authority` — The government body that decides whether cargo may enter or leave a country. It sends notices releasing cargo or ordering it held.
- **Accounting System** `accounting-system` — The company ledger in which invoices are posted and incoming payments are matched to them. It reports which invoices have been paid.

## Map

```mermaid
flowchart LR
  booking["Booking"]
  routing["Routing"]
  voyages["Voyage Scheduling"]
  handling["Handling"]
  tracking["Tracking"]
  billing["Billing"]
  locations["Locations"]
  port-terminal-system(["Port Terminal System"])
  carrier-schedule-feed(["Carrier Schedule Feed"])
  customs-authority(["Customs Authority"])
  accounting-system(["Accounting System"])
  locations <-->|shared-kernel| booking
  locations <-->|shared-kernel| routing
  booking -->|customer-supplier| routing
  voyages -->|open-host-service| routing
  locations <-->|shared-kernel| voyages
  carrier-schedule-feed -->|conformist| voyages
  locations <-->|shared-kernel| handling
  booking -->|customer-supplier| handling
  voyages -->|customer-supplier| handling
  port-terminal-system -->|anticorruption-layer| handling
  customs-authority -->|conformist| handling
  locations <-->|shared-kernel| tracking
  booking -->|customer-supplier| tracking
  routing -->|customer-supplier| tracking
  handling -->|published-language| tracking
  booking -->|customer-supplier| billing
  accounting-system -->|anticorruption-layer| billing
```

A box is a Bounded Context and a rounded box is an external system.
An arrow runs from the upstream end to the downstream end and names the pattern; what crosses each boundary is listed below.

## Relationships

- **Booking → Routing** (customer-supplier): Cargo and its Route Specification go to Routing, which hands back the Itinerary assigned to the Cargo. Change Destination in Booking can leave a Cargo Misrouted.
- **Voyage Scheduling → Routing** (open-host-service): Voyage, Carrier Movement and Schedule, offered in one form to whoever needs to plan against them. Routing builds every Leg on a Voyage.
- **Booking → Tracking** (customer-supplier): Cargo, Tracking ID and Route Specification, so that a Tracking Query can be answered and a Cargo recognised as Unloaded At Destination.
- **Routing → Tracking** (customer-supplier): Itinerary and Leg, against which Tracking decides Misdirected, Next Expected Activity and Estimated Time of Arrival. A Misdirected Cargo in turn calls for a Reroute.
- **Handling → Tracking** (published-language): Handling Event and its kinds, Handling History and Handling Activity, published in one fixed form from which Tracking derives each Delivery.
- **Booking → Handling** (customer-supplier): Cargo and Tracking ID, so that a Handling Report can be matched to booked Cargo; Customer, Origin and Destination, which give Receive and Claim their meaning.
- **Voyage Scheduling → Handling** (customer-supplier): Voyage, Voyage Number and Vessel, which every Load and Unload names.
- **Booking → Billing** (customer-supplier): Booking and Cargo with its Origin and Destination, to be priced and invoiced. Booking's Customer crosses too and is mapped to Billing's own, different Customer.
- **Port Terminal System → Handling** (anticorruption-layer): Terminal messages in each operator's own format, translated into Handling Reports so that no terminal's wording reaches a Handling Event.
- **Carrier Schedule Feed → Voyage Scheduling** (conformist): Voyage Number, Port Call, Arrival and Departure, taken over exactly as each Carrier publishes them.
- **Customs Authority → Handling** (conformist): Release and hold notices, recorded as Customs events in the authority's own terms.
- **Accounting System → Billing** (anticorruption-layer): Payments received and balances outstanding, translated into Billing's Invoice, Overdue and Credit Hold.
- **Locations ↔ Booking** (shared-kernel): Location, which every Origin and Destination names.
- **Locations ↔ Routing** (shared-kernel): Location, where each Leg loads and unloads and where a Transshipment takes place.
- **Locations ↔ Voyage Scheduling** (shared-kernel): Port, which every Port Call visits.
- **Locations ↔ Handling** (shared-kernel): Location, where each Handling Event happened; Port and Terminal, from which Handling Reports are sent.
- **Locations ↔ Tracking** (shared-kernel): Location, as the Last Known Location of a Cargo; Port, for a Cargo that is In Port.

## Reading the diagrams

Each context's glossary draws, under every group heading, the relations of the terms defined there.
One arrow is one relation, and it starts at the term that declares it.

- `A --|> B`, a solid line with a hollow triangle: A is a kind of B.
- `A *-- B`, a solid line with a filled diamond at A: A has B, as a whole has a part.
- `A --> B`, a solid line with an open arrow: A refers to B without owning it.
- `A ..|> B`, a dashed line with a hollow triangle: A is a state of B.
- `A ..> B`, a dashed line with an open arrow: A produces B.

A number at the arrow's head says how many (`1`, `0..1`, `0..*`, `1..*`), and words on the arrow replace the default verb.
A box named `context/Term` is a term of another context, defined in that context's glossary.

```mermaid
%% illustration
classDiagram
  direction LR
  Kind --|> General : is a kind of
  Whole *-- "1..*" Part : has
  Referrer --> "1" Referred : refers to
  State ..|> Thing : is a state of
  Action ..> Result : produces
```
