# Handling

What has actually been done to each Cargo on the quay.
Handling turns the reports sent by Terminals into Handling Events, which are facts that are never altered afterwards.

## Language

### Handling Events

**Handling Event**: A record that something was done to a **Cargo** at a **Location**, with the moment it was done.
Handling Events are facts: once registered they are never altered, and a mistake is put right by a **Correction**.
_Avoid_: Scan, Movement, Milestone

**Completion Time**: The moment the work recorded by a **Handling Event** was actually finished on the quay.

**Registration Time**: The moment a **Handling Event** was recorded by **Register**, which may be hours or days after its **Completion Time**.
Events are always put in order by Completion Time, never by Registration Time.

**Handling History**: All the **Handling Event**s registered for one **Cargo**, in order of **Completion Time**.

**Handling Activity**: A description of something that could be done to a **Cargo**: a kind of **Handling Event** at a **Location** and, for a **Load** or an **Unload**, the **Voyage** concerned.
It carries no time and does not say that anything has happened, so it is used to state what is expected.

### Kinds of Handling Event

**Receive**: The **Handling Event** in which a **Cargo** is handed over by the **Customer** at its **Origin** and comes into the line's care.

**Load**: The **Handling Event** in which a **Cargo** is put aboard the **Vessel** sailing a **Voyage**.

**Unload**: The **Handling Event** in which a **Cargo** is taken off a **Vessel** at a **Port**, whether to stay there or to wait for another **Voyage**.
_Avoid_: Discharge, Lift-off

**Customs**: The **Handling Event** in which the customs authority of a country releases a **Cargo** or orders it held at the **Port**.

**Claim**: The **Handling Event** in which a **Cargo** is collected at its **Destination** by the **Customer** or by someone they have named.
It is the last event in a **Handling History**.
_Avoid_: Pickup, Delivery, Collection

**Correction**: A **Handling Event** registered only to cancel out an earlier one that was recorded in error.
The mistaken event stays in the **Handling History**, so the record still shows what was once believed.

**Inspect**: An earlier name for **Customs**.
Retired because the word was also used for the line's own damage checks, which are not recorded as **Handling Event**s.
_Status_: deprecated
_Replaced by_: Customs

### Reporting

**Handling Report**: A message from a **Terminal** stating what was done to which **Cargo**, where and when.
It is only an assertion until **Register** has checked it.
_Avoid_: Scan Message, Terminal Message, EDI

**Register**: To check a **Handling Report** and record what it states as a **Handling Event**.
A report is refused when its **Tracking ID**, **Location** or **Voyage Number** is not known.
