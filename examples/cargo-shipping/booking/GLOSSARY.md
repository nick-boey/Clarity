# Booking

What a customer has asked the line to move, from where, to where and by when. Booking owns the Cargo and the requirement placed on it, and says nothing about how the journey is made.

## Language

### Bookings

**Booking**: A **Customer**'s accepted request to have one or more pieces of **Cargo** moved. A Booking stays open until every Cargo in it has been collected or the Booking is **Cancelled**.
- _Avoid_: Order, Reservation
- _Kind_: entity
- _is placed by_: exactly one **Customer**
- _has_: one or more **Cargo**

**Book**: To accept a **Customer**'s request and open a **Booking**. Each **Cargo** in it is given a **Tracking ID** and a **Route Specification**, and the Customer is sent a **Booking Confirmation**.
- _Kind_: action
- _produces_: **Booking**
- _produces_: **Booking Confirmation**

**Booking Confirmation**: The notice sent to the **Customer** when a **Booking** has been accepted. It quotes the **Tracking ID** of every **Cargo** in the Booking.
- _confirms_: exactly one **Booking**

**Cancel**: To withdraw a **Booking** at the **Customer**'s request. This is possible only while no **Receive** has been registered for any **Cargo** in it; after that the cargo has to go somewhere, so the Customer must **Change Destination** instead.
- _Kind_: action
- _withdraws_: **Booking**

**Cancelled**: A **Booking** that has been withdrawn by **Cancel**. Its **Tracking ID**s are kept so that later questions can still be answered, but nothing more will happen to its **Cargo**.
- _Kind_: state
- _State of_: **Booking**

**Planned Route**: The list of sailings a clerk used to write on a **Booking** by hand. Retired when working out the journey became the job of Routing, where it is now the **Itinerary**.
- _Status_: deprecated
- _Replaced by_: **Itinerary** (Routing)

### Cargo

**Cargo**: The goods a **Customer** has booked to be moved as one unit, known to everyone by its **Tracking ID**. Its **Route Specification** says where it must go and by when; the **Itinerary** assigned to it says how it will get there.
- _Avoid_: Shipment, Consignment, Freight
- _Kind_: entity
- _is identified by_: exactly one **Tracking ID**
- _has_: exactly one **Route Specification**
- _is assigned_: at most one **Itinerary** (Routing)

**Tracking ID**: The reference given to a **Cargo** when it is booked, which the **Customer** quotes whenever they ask about it. It never changes and is never given to another Cargo.
- _Avoid_: Tracking Number, Cargo ID, Reference
- _Kind_: value

**Route Specification**: What the **Customer** requires of a **Cargo**'s journey: its **Origin**, its **Destination** and its **Arrival Deadline**. It states the need only and says nothing about how the journey is to be made.
- _Kind_: value
- _has_: exactly one **Origin**
- _has_: exactly one **Destination**
- _has_: exactly one **Arrival Deadline**

**Origin**: The **Location** where the **Customer** hands the **Cargo** over at the start of its journey.
- _Kind_: role
- _refers to_: exactly one **Location** (Locations)

**Destination**: The **Location** where the **Cargo** is to be handed back at the end of its journey. The **Customer** may alter it after booking with **Change Destination**.
- _Kind_: role
- _refers to_: exactly one **Location** (Locations)

**Arrival Deadline**: The latest moment by which the **Cargo** must have reached its **Destination**, agreed with the **Customer** when it is booked.
- _Avoid_: Due Date, Delivery Date, ETA
- _Kind_: value

**Change Destination**: To give a **Cargo** a new **Destination** after it has been booked, which replaces its **Route Specification**. If its **Itinerary** no longer leads to the right place the Cargo becomes **Misrouted** and needs a **Reroute**.
- _Kind_: action
- _issues a new_: **Route Specification**

### Customers

**Customer**: The party that asks for **Cargo** to be moved and answers for the **Booking**. A Customer here is whoever makes the request; who pays for it is a matter for Billing, which uses the same word for something else.
- _Avoid_: Shipper, Client
- _Kind_: role

**Consignee**: The party entitled to collect a **Cargo** at its **Destination** when that is not the **Customer**. Proposed: it is not yet settled whether a Consignee must be named when booking or may be named later.
- _Status_: proposed
- _Kind_: role
- _is entitled to collect_: **Cargo**

## From other contexts

### Routing

- **Itinerary**
- **Reroute**
- **Misrouted**

### Handling

- **Receive**

### Locations

- **Location**
