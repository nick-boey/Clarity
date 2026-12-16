# Voyage Scheduling

Which Vessels sail where and when.
It holds the Voyages that Carriers publish, port call by port call, and knows nothing about any particular customer's cargo.

## Language

### Voyages

**Voyage**: One sailing of a **Vessel** through a fixed sequence of **Port Call**s, known by its **Voyage Number**.
Between each pair of consecutive Port Calls lies one **Carrier Movement**.
_Avoid_: Trip, Sailing, Service

**Voyage Number**: The **Carrier**'s own reference for a **Voyage**.
It is used unchanged by everyone who needs to point at that Voyage.

**Carrier Movement**: One stage of a **Voyage** between two consecutive **Port Call**s: a **Departure** from the first followed by an **Arrival** at the next.
_Avoid_: Leg, Sector

**Schedule**: The plan a **Carrier** publishes for a **Voyage**: its **Stop**s in order, with the planned **Arrival** and **Departure** at each.
_Avoid_: Timetable, Rotation

**Capacity**: How much a **Voyage** can carry, counted in **TEU** and set by the **Vessel** that sails it.

**Delay**: A notice from the **Carrier** that an **Arrival** or a **Departure** will be later than the **Schedule** says.
Proposed: it is undecided whether a Delay rewrites the Schedule or is kept beside it.
_Status_: proposed

### Port Calls

**Port Call**: A visit of a **Voyage** to a **Port**, with a planned **Arrival** and a planned **Departure**.
The first Port Call of a Voyage has no Arrival and the last has no Departure.
_Avoid_: Call, Stopover

**Arrival**: The moment a **Vessel** reaches a **Port Call**.
It is first planned in the **Schedule** and later confirmed with the time it really happened.

**Departure**: The moment a **Vessel** leaves a **Port Call**, planned and then confirmed in the same way as an **Arrival**.

**Stop**: An earlier word for a **Port Call**.
Retired because people also said it for a hold-up of any kind, so nobody could tell a planned visit from a problem.
_Status_: deprecated
_Replaced by_: Port Call

### Carriers

**Carrier**: The company that operates **Vessel**s and publishes the **Schedule** of every **Voyage** they sail.

**Vessel**: A ship operated by a **Carrier** to sail **Voyage**s.
Its size sets the **Capacity** of each Voyage it sails.
_Avoid_: Ship, Boat
