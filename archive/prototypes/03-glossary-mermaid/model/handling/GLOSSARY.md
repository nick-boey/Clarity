# Handling

What has actually been done to each Cargo on the quay.
Handling turns the reports sent by Terminals into Handling Events, which are facts that are never altered afterwards.

## Language

### Handling Events

```mermaid
classDiagram
  direction LR
  `Handling Event` --> "1" `booking/Cargo` : happened to
  `Handling Event` --> "1" `locations/Location` : happened at
  `Handling Event` *-- "1" `Completion Time`
  `Handling Event` *-- "1" `Registration Time`
  `Handling History` *-- "0..*" `Handling Event`
  `Handling History` --> "1" `booking/Cargo` : is kept for
  `Handling Activity` --> `Handling Event` : describes a kind of
  `Handling Activity` --> "1" `locations/Location`
```

**Handling Event**: A record that something was done to a **Cargo** at a **Location**, with the moment it was done.
Handling Events are facts: once registered they are never altered, and a mistake is put right by a **Correction**.
_Avoid_: Scan, Movement, Milestone
_Kind_: event

**Completion Time**: The moment the work recorded by a **Handling Event** was actually finished on the quay.
_Kind_: value

**Registration Time**: The moment a **Handling Event** was recorded by **Register**, which may be hours or days after its **Completion Time**.
Events are always put in order by Completion Time, never by Registration Time.
_Kind_: value

**Handling History**: All the **Handling Event**s registered for one **Cargo**, in order of **Completion Time**.

**Handling Activity**: A description of something that could be done to a **Cargo**: a kind of **Handling Event** at a **Location** and, for a **Load** or an **Unload**, the **Voyage** concerned.
It carries no time and does not say that anything has happened, so it is used to state what is expected.
_Kind_: value

### Kinds of Handling Event

```mermaid
classDiagram
  direction BT
  Receive --|> `Handling Event`
  Load --|> `Handling Event`
  Load --> "1" `voyages/Voyage` : is onto
  Unload --|> `Handling Event`
  Unload --> "1" `voyages/Voyage` : is from
  Customs --|> `Handling Event`
  Claim --|> `Handling Event`
  Correction --|> `Handling Event`
  Correction --> "1" `Handling Event` : cancels out
  Inspect --|> `Handling Event`
```

**Receive**: The **Handling Event** in which a **Cargo** is handed over by the **Customer** at its **Origin** and comes into the line's care.
_Kind_: event

**Load**: The **Handling Event** in which a **Cargo** is put aboard the **Vessel** sailing a **Voyage**.
_Kind_: event

**Unload**: The **Handling Event** in which a **Cargo** is taken off a **Vessel** at a **Port**, whether to stay there or to wait for another **Voyage**.
_Avoid_: Discharge, Lift-off
_Kind_: event

**Customs**: The **Handling Event** in which the customs authority of a country releases a **Cargo** or orders it held at the **Port**.
_Kind_: event

**Claim**: The **Handling Event** in which a **Cargo** is collected at its **Destination** by the **Customer** or by someone they have named.
It is the last event in a **Handling History**.
_Avoid_: Pickup, Delivery, Collection
_Kind_: event

**Correction**: A **Handling Event** registered only to cancel out an earlier one that was recorded in error.
The mistaken event stays in the **Handling History**, so the record still shows what was once believed.
_Kind_: event

**Inspect**: An earlier name for **Customs**.
Retired because the word was also used for the line's own damage checks, which are not recorded as **Handling Event**s.
_Kind_: event
_Status_: deprecated
_Replaced by_: Customs

### Reporting

```mermaid
classDiagram
  direction LR
  `Handling Report` --> "1" `locations/Terminal` : is sent by
  Register --> "1" `Handling Report` : checks
  Register ..> `Handling Event`
```

**Handling Report**: A message from a **Terminal** stating what was done to which **Cargo**, where and when.
It is only an assertion until **Register** has checked it.
_Avoid_: Scan Message, Terminal Message, EDI

**Register**: To check a **Handling Report** and record what it states as a **Handling Event**.
A report is refused when its **Tracking ID**, **Location** or **Voyage Number** is not known.
_Kind_: action

## Reading the diagrams

One arrow is one relation, starting at the term that declares it:
`--|>` is a kind of, `*--` has, `-->` refers to, `..|>` is a state of, `..>` produces.
A box named `context/Term` is a term of another context.
The full key is in [GLOSSARY-MAP.md](../GLOSSARY-MAP.md#reading-the-diagrams).
