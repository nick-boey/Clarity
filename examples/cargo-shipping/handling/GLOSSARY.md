# Handling

What has actually been done to each Cargo on the quay. Handling turns the reports sent by Terminals into Handling Events, which are facts that are never altered afterwards.

## Language

### Handling Events

**Handling Event**: A record that something was done to a **Cargo** at a **Location**, with the moment it was done. Handling Events are facts: once registered they are never altered, and a mistake is put right by a **Correction**.
- _Avoid_: Scan, Movement, Milestone
- _Kind_: event
- _happened to_: exactly one **Cargo** (Booking)
- _happened at_: exactly one **Location** (Locations)
- _has_: exactly one **Completion Time**
- _has_: exactly one **Registration Time**

**Completion Time**: The moment the work recorded by a **Handling Event** was actually finished on the quay.
- _Kind_: value

**Registration Time**: The moment a **Handling Event** was recorded by **Register**, which may be hours or days after its **Completion Time**. Events are always put in order by Completion Time, never by Registration Time.
- _Kind_: value

**Handling History**: All the **Handling Event**s registered for one **Cargo**, in order of **Completion Time**.
- _has_: any number of **Handling Event**
- _is kept for_: exactly one **Cargo** (Booking)

**Handling Activity**: A description of something that could be done to a **Cargo**: a kind of **Handling Event** at a **Location** and, for a **Load** or an **Unload**, the **Voyage** concerned. It carries no time and does not say that anything has happened, so it is used to state what is expected.
- _Kind_: value
- _describes a kind of_: **Handling Event**
- _refers to_: exactly one **Location** (Locations)

### Kinds of Handling Event

**Receive**: The **Handling Event** in which a **Cargo** is handed over by the **Customer** at its **Origin** and comes into the line's care.
- _Kind_: event
- _Is a_: **Handling Event**

**Load**: The **Handling Event** in which a **Cargo** is put aboard the **Vessel** sailing a **Voyage**.
- _Kind_: event
- _Is a_: **Handling Event**
- _is onto_: exactly one **Voyage** (Voyage Scheduling)

**Unload**: The **Handling Event** in which a **Cargo** is taken off a **Vessel** at a **Port**, whether to stay there or to wait for another **Voyage**.
- _Avoid_: Discharge, Lift-off
- _Kind_: event
- _Is a_: **Handling Event**
- _is from_: exactly one **Voyage** (Voyage Scheduling)

**Customs**: The **Handling Event** in which the customs authority of a country releases a **Cargo** or orders it held at the **Port**. It records a **Release Notice** or a **Hold Notice** as the authority sent it.
- _Kind_: event
- _Is a_: **Handling Event**
- _records_: at most one **Hold Notice** (Customs Authority)

**Claim**: The **Handling Event** in which a **Cargo** is collected at its **Destination** by the **Customer** or by someone they have named. It is the last event in a **Handling History**.
- _Avoid_: Pickup, Delivery, Collection
- _Kind_: event
- _Is a_: **Handling Event**

**Correction**: A **Handling Event** registered only to cancel out an earlier one that was recorded in error. The mistaken event stays in the **Handling History**, so the record still shows what was once believed.
- _Kind_: event
- _Is a_: **Handling Event**
- _cancels out_: exactly one **Handling Event**

**Inspect**: An earlier name for **Customs**. Retired because the word was also used for the line's own damage checks, which are not recorded as **Handling Event**s.
- _Status_: deprecated
- _Replaced by_: **Customs**
- _Kind_: event
- _Is a_: **Handling Event**

### Reporting

**Handling Report**: A message from a **Terminal** stating what was done to which **Cargo**, where and when. It is only an assertion until **Register** has checked it.
- _Avoid_: Scan Message, Terminal Message, EDI
- _is sent by_: exactly one **Terminal** (Locations)

**Register**: To check a **Handling Report** and record what it states as a **Handling Event**. A report is refused when its **Tracking ID**, **Location** or **Voyage Number** is not known.
- _Kind_: action
- _checks_: exactly one **Handling Report**
- _produces_: **Handling Event**

## From other contexts

### Booking

- **Cargo**
- **Tracking ID**
- **Origin**
- **Destination**
- **Customer**

### Voyage Scheduling

- **Voyage**
- **Voyage Number**
- **Vessel**

### Locations

- **Location**
- **Port**
- **Terminal**

### Customs Authority

- **Hold Notice**
- **Release Notice**
