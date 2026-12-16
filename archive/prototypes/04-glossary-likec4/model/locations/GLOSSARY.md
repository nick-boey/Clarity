# Locations

The places the business talks about and how they are identified.
It is a small shared kernel: every context that names a Location means exactly the same thing by it.

## Language

### Places

**Location**: A place where **Cargo** can be handed over, moved from one **Vessel** to another or collected, known by its **UN/LOCODE**.
Every context that names a Location means exactly the same thing by it.

**Port**: A **Location** on the coast or on a waterway where **Vessel**s call.
A Port is made up of one or more **Terminal**s.
_Avoid_: Harbour, Dock

**Terminal**: A part of a **Port**, run by one operator, where **Cargo** is physically handled and from which **Handling Report**s are sent.
_Avoid_: Wharf, Quay, Yard

**Inland Depot**: A **Location** away from the coast where **Cargo** could be handed over or collected.
Proposed for the day the line carries cargo beyond the **Port**; until then every Location is a Port.
_Status_: proposed

### Identification

**UN/LOCODE**: The five-character United Nations code for a **Location**: two letters for the country and three for the place, as in NLRTM for Rotterdam.
_Avoid_: Port Code, Location Code, LOCODE

**Time Zone**: The local clock that applies at a **Location**.
Every time shown to a person is given in the Time Zone of the Location it concerns.
