# Voyage Scheduling

Which Vessels sail where and when.
It holds the Voyages that Carriers publish, port call by port call, and knows nothing about any particular customer's cargo.

## Language

### Voyages

```mermaid
classDiagram
  direction LR
  Voyage *-- "1" `Voyage Number` : is identified by
  Voyage *-- "1..*" `Port Call`
  Voyage *-- "1..*" `Carrier Movement`
  Voyage *-- "1" Capacity
  Voyage --> "1" Vessel : is sailed by
  `Carrier Movement` *-- "1" Departure
  `Carrier Movement` *-- "1" Arrival
  Schedule --> "1" Voyage : is published for
  Delay --> Schedule : revises
```

**Voyage**: One sailing of a **Vessel** through a fixed sequence of **Port Call**s, known by its **Voyage Number**.
Between each pair of consecutive Port Calls lies one **Carrier Movement**.
_Avoid_: Trip, Sailing, Service
_Kind_: entity

**Voyage Number**: The **Carrier**'s own reference for a **Voyage**.
It is used unchanged by everyone who needs to point at that Voyage.
_Kind_: value

**Carrier Movement**: One stage of a **Voyage** between two consecutive **Port Call**s: a **Departure** from the first followed by an **Arrival** at the next.
_Avoid_: Leg, Sector
_Kind_: value

**Schedule**: The plan a **Carrier** publishes for a **Voyage**: its **Stop**s in order, with the planned **Arrival** and **Departure** at each.
_Avoid_: Timetable, Rotation

**Capacity**: How much a **Voyage** can carry, counted in **TEU** and set by the **Vessel** that sails it.
_Kind_: value

**Delay**: A notice from the **Carrier** that an **Arrival** or a **Departure** will be later than the **Schedule** says.
Proposed: it is undecided whether a Delay rewrites the Schedule or is kept beside it.
_Kind_: event
_Status_: proposed

### Port Calls

```mermaid
classDiagram
  direction LR
  `Port Call` --> "1" `locations/Port` : is at
  Arrival --> "1" `Port Call`
  Departure --> "1" `Port Call`
```

**Port Call**: A visit of a **Voyage** to a **Port**, with a planned **Arrival** and a planned **Departure**.
The first Port Call of a Voyage has no Arrival and the last has no Departure.
_Avoid_: Call, Stopover
_Kind_: entity

**Arrival**: The moment a **Vessel** reaches a **Port Call**.
It is first planned in the **Schedule** and later confirmed with the time it really happened.
_Kind_: event

**Departure**: The moment a **Vessel** leaves a **Port Call**, planned and then confirmed in the same way as an **Arrival**.
_Kind_: event

**Stop**: An earlier word for a **Port Call**.
Retired because people also said it for a hold-up of any kind, so nobody could tell a planned visit from a problem.
_Status_: deprecated
_Replaced by_: Port Call

### Carriers

```mermaid
classDiagram
  direction LR
  Carrier *-- "1..*" Vessel : operates
```

**Carrier**: The company that operates **Vessel**s and publishes the **Schedule** of every **Voyage** they sail.
_Kind_: role

**Vessel**: A ship operated by a **Carrier** to sail **Voyage**s.
Its size sets the **Capacity** of each Voyage it sails.
_Avoid_: Ship, Boat
_Kind_: entity

## Reading the diagrams

One arrow is one relation, starting at the term that declares it:
`--|>` is a kind of, `*--` has, `-->` refers to, `..|>` is a state of, `..>` produces.
A box named `context/Term` is a term of another context.
The full key is in [GLOSSARY-MAP.md](../GLOSSARY-MAP.md#reading-the-diagrams).
