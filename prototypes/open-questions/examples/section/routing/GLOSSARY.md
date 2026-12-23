# Routing

How a cargo is to get where it is going.

## Language

**Itinerary**: The planned journey of one cargo, as an ordered chain of **Leg**s.
- _has_: one or more **Leg**

**Leg**: One stretch of an **Itinerary** on which the cargo stays aboard one **Voyage**.
- _is sailed on_: exactly one **Voyage** (Voyage Scheduling)

**Transshipment**: The moving of a cargo from one **Voyage** to another between two **Leg**s.
- _joins two_: **Leg**

**Minimum Connection Time**: The shortest gap allowed at a **Transshipment**.
- _limits_: **Transshipment**

## Open questions

- **Minimum Connection Time**: how long it is, and whether every port has the same one.
- **Leg** -> **Voyage**: whether a **Leg** goes on being one when its ship is swapped for another part of the way.
  - _Asked of_: Voyage Scheduling
- **Itinerary** -> **Transshipment**: whether an **Itinerary** has its **Transshipment**s, or they are only read off its **Leg**s.
- **Transshipment**: whether a change of ship at one berth counts as one.
  - _Option_: It does, whatever the distance.
  - _Option_: Only where the cargo is put ashore.

## From other contexts

### Voyage Scheduling

- **Voyage**
