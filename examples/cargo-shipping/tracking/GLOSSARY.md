# Tracking

How far each Cargo has got and what should happen to it next. Everything here is derived by comparing what was planned in Routing with what was recorded in Handling.

## Language

### Delivery

**Delivery**: The current picture of how far a **Cargo** has got, worked out afresh from its **Handling History** and its **Itinerary** whenever either changes. Despite its name it is not the handing over of the cargo, which is a **Claim**.
- _Avoid_: Status, Progress, Tracking Record
- _describes_: exactly one **Cargo** (Booking)
- _is derived from_: exactly one **Handling History** (Handling)
- _is compared with_: at most one **Itinerary** (Routing)
- _has_: exactly one **Transport Status**
- _has_: at most one **Last Known Location**
- _has_: at most one **Next Expected Activity**
- _has_: at most one **Estimated Time of Arrival**

**Last Known Location**: The **Location** of the latest **Handling Event** in a **Cargo**'s **Handling History**. It is empty until the Cargo is first received, and for a Cargo that is **Onboard Carrier** it is the place where it was loaded.
- _Avoid_: Current Location, Position
- _Kind_: value
- _refers to_: at most one **Location** (Locations)

**Tracking Query**: A request to see the **Delivery** of one **Cargo**, made by quoting its **Tracking ID**. Anyone who holds the Tracking ID may ask, though it is mostly the **Customer** who does.
- _Kind_: action
- _quotes_: exactly one **Tracking ID** (Booking)
- _is answered with_: exactly one **Delivery**

**Dwell Time**: How long a **Cargo** has been **In Port** since its latest **Handling Event**.
- _Kind_: value

### Transport Status

**Transport Status**: Where a **Cargo** is in the broadest terms, read from the latest **Handling Event** in its **Handling History**. It is always exactly one of **Not Received**, **In Port**, **Onboard Carrier**, **Claimed** and **Unknown**.

**Not Received**: The **Transport Status** of a **Cargo** that has been booked but not yet handed over: its **Handling History** holds no **Receive**.
- _Kind_: state
- _Is a_: **Transport Status**

**In Port**: The **Transport Status** of a **Cargo** that is ashore at a **Port**: its latest **Handling Event** is a **Receive**, an **Unload** or a **Customs**.
- _Kind_: state
- _Is a_: **Transport Status**

**Onboard Carrier**: The **Transport Status** of a **Cargo** that is at sea or about to sail: its latest **Handling Event** is a **Load**.
- _Kind_: state
- _Is a_: **Transport Status**

**Claimed**: The **Transport Status** of a **Cargo** that has been collected: its latest **Handling Event** is a **Claim**. Nothing more is expected to happen to it.
- _Avoid_: Delivered, Collected, Closed
- _Kind_: state
- _Is a_: **Transport Status**

**Unknown**: The **Transport Status** given when the latest **Handling Event** of a **Cargo** fits none of the other statuses. It is a sign that the **Handling History** needs a person to look at it.
- _Kind_: state
- _Is a_: **Transport Status**

### Expectations

**Misdirected**: A **Cargo** whose latest **Handling Event** is not one its **Itinerary** provides for, such as an **Unload** at a **Port** that is on no **Leg**. The plan is sound but the cargo has strayed from it, which calls for a **Reroute**; compare **Misrouted**.
- _Avoid_: Lost, Off Route, Astray
- _Kind_: state
- _State of_: **Cargo** (Booking)
- _produces_: **Misdirection Alert**

**Misdirection Alert**: A notice sent to the **Customer** as soon as their **Cargo** becomes **Misdirected**. Proposed: it is not yet agreed whether the Customer should be told at once or only after a **Reroute** has been arranged.
- _Status_: proposed
- _Kind_: event

**Unloaded At Destination**: A **Cargo** whose latest **Handling Event** is an **Unload** at the **Destination** named in its **Route Specification**. It has arrived and is waiting for its **Claim**.
- _Kind_: state
- _State of_: **Cargo** (Booking)

**Next Expected Activity**: The **Handling Activity** that should happen next if a **Cargo** keeps to its **Itinerary**: after a **Receive** at the **Origin**, for example, a **Load** onto the first **Leg**. There is none once the Cargo is **Claimed** or while it is **Misdirected**.
- _Kind_: value
- _Is a_: **Handling Activity** (Handling)

**Estimated Time of Arrival**: When a **Cargo** is expected to be unloaded at its **Destination**, read from the last **Leg** of its **Itinerary**. It is an expectation and not a promise; the promise is the **Arrival Deadline**. No estimate is given while the Cargo is **Misdirected**.
- _Avoid_: ETA, Arrival Date, Due Date
- _Kind_: value
- _is read from the last_: at most one **Leg** (Routing)

## From other contexts

### Booking

- **Cargo**
- **Tracking ID**
- **Route Specification**
- **Origin**
- **Destination**
- **Arrival Deadline**
- **Customer**

### Routing

- **Itinerary**
- **Leg**
- **Reroute**
- **Misrouted**

### Handling

- **Handling Event**
- **Handling History**
- **Handling Activity**
- **Receive**
- **Load**
- **Unload**
- **Customs**
- **Claim**

### Locations

- **Location**
- **Port**
