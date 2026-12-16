# Routing

How each Cargo will travel: the planned chain of Legs over scheduled Voyages that meets its Route Specification, and whether a Cargo currently has such a plan.

## Language

### Itineraries

```mermaid
classDiagram
  direction LR
  Itinerary *-- "1..*" Leg
  Itinerary *-- "0..*" Transshipment
  Leg --> "1" `voyages/Voyage` : is sailed on
  Leg --> "1" `locations/Location` : loads at
  Leg --> "1" `locations/Location` : unloads at
  Transshipment --> Leg : joins two
  `Minimum Connection Time` --> Transshipment : limits
```

**Itinerary**: The planned journey of one **Cargo**: an ordered chain of **Leg**s that begins at its **Origin** and ends at its **Destination**.
An Itinerary is only a plan; it says nothing about what has actually happened to the cargo.
_Avoid_: Route Plan, Journey, Trip
_Kind_: value

**Leg**: One stretch of an **Itinerary** on which the **Cargo** stays aboard a single **Voyage**, from the **Location** where it is loaded to the Location where it is unloaded, each with a planned time.
A Leg may span several **Carrier Movement**s of that Voyage.
_Avoid_: Segment, Hop, Stage
_Kind_: value

**Transshipment**: The moving of a **Cargo** from one **Voyage** to another at the **Location** where one **Leg** ends and the next begins.
An **Itinerary** with a single Leg has none.
_Avoid_: Transfer, Connection, Stopover

**Minimum Connection Time**: The shortest gap allowed at a **Transshipment** between unloading from one **Leg** and loading onto the next.
Proposed: a **Route Candidate** with a tighter gap would not be offered, but how long the gap must be has not been agreed.
_Kind_: policy
_Status_: proposed

### Routing

```mermaid
classDiagram
  direction LR
  `Route Candidate` --|> Itinerary
  Satisfies --> Itinerary : tests
  Satisfies --> `booking/Route Specification` : tests against
  Route --> "1" `Route Candidate`
  Route ..> Itinerary
  Reroute --|> Route
```

**Route Candidate**: An **Itinerary** put forward as one possible way to meet a **Route Specification**, before anyone has chosen it.
Several are usually offered for one **Cargo**, and only those that pass **Satisfies** are offered at all.
_Kind_: value

**Satisfies**: The rule that decides whether an **Itinerary** meets a **Route Specification**: its first **Leg** must load at the **Origin**, its last Leg must unload at the **Destination**, and that unloading must be planned no later than the **Arrival Deadline**.
_Kind_: policy

**Route**: To choose one **Route Candidate** and assign it to a **Cargo** as its **Itinerary**.
From then on the Cargo is **Routed**.
_Avoid_: Assign, Plan, Dispatch
_Kind_: action

**Reroute**: To **Route** a **Cargo** again, replacing the **Itinerary** it had.
It is called for when the Cargo is **Misrouted** or **Misdirected**.
_Kind_: action

### Routing States

```mermaid
classDiagram
  direction BT
  Unrouted ..|> `booking/Cargo`
  Routed ..|> `booking/Cargo`
  Misrouted ..|> `booking/Cargo`
```

**Unrouted**: A **Cargo** that has no **Itinerary**.
Every Cargo is Unrouted from the moment it is booked until someone performs **Route**.
_Kind_: state

**Routed**: A **Cargo** whose **Itinerary** passes **Satisfies** for its current **Route Specification**.
_Kind_: state

**Misrouted**: A **Cargo** whose **Itinerary** no longer passes **Satisfies**, usually because of **Change Destination**.
Here the plan itself is wrong; compare **Misdirected**, where the plan is sound but the cargo has strayed from it.
_Kind_: state

## Reading the diagrams

One arrow is one relation, starting at the term that declares it:
`--|>` is a kind of, `*--` has, `-->` refers to, `..|>` is a state of, `..>` produces.
A box named `context/Term` is a term of another context.
The full key is in [GLOSSARY-MAP.md](../GLOSSARY-MAP.md#reading-the-diagrams).
