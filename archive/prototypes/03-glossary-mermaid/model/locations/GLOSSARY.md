# Locations

The places the business talks about and how they are identified.
It is a small shared kernel: every context that names a Location means exactly the same thing by it.

## Language

### Places

```mermaid
classDiagram
  direction LR
  Location *-- "1" `UN/LOCODE` : is identified by
  Location *-- "1" `Time Zone`
  Port --|> Location
  Port *-- "1..*" Terminal
  `Inland Depot` --|> Location
```

**Location**: A place where **Cargo** can be handed over, moved from one **Vessel** to another or collected, known by its **UN/LOCODE**.
Every context that names a Location means exactly the same thing by it.
_Kind_: entity

**Port**: A **Location** on the coast or on a waterway where **Vessel**s call.
A Port is made up of one or more **Terminal**s.
_Avoid_: Harbour, Dock
_Kind_: entity

**Terminal**: A part of a **Port**, run by one operator, where **Cargo** is physically handled and from which **Handling Report**s are sent.
_Avoid_: Wharf, Quay, Yard
_Kind_: entity

**Inland Depot**: A **Location** away from the coast where **Cargo** could be handed over or collected.
Proposed for the day the line carries cargo beyond the **Port**; until then every Location is a Port.
_Kind_: entity
_Status_: proposed

### Identification

**UN/LOCODE**: The five-character United Nations code for a **Location**: two letters for the country and three for the place, as in NLRTM for Rotterdam.
_Avoid_: Port Code, Location Code, LOCODE
_Kind_: value

**Time Zone**: The local clock that applies at a **Location**.
Every time shown to a person is given in the Time Zone of the Location it concerns.
_Kind_: value

## Reading the diagrams

One arrow is one relation, starting at the term that declares it:
`--|>` is a kind of, `*--` has, `-->` refers to, `..|>` is a state of, `..>` produces.
A box named `context/Term` is a term of another context.
The full key is in [GLOSSARY-MAP.md](../GLOSSARY-MAP.md#reading-the-diagrams).
