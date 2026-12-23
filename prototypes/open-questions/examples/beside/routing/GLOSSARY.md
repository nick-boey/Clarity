# Routing

How a cargo is to get where it is going.

## Language

**Itinerary**: The planned journey of one cargo, as an ordered chain of **Leg**s.
- _has_: one or more **Leg**
- _Question_: whether it has its **Transshipment**s, or they are only read off its **Leg**s.

**Leg**: One stretch of an **Itinerary** on which the cargo stays aboard one **Voyage**.
- _is sailed on_: exactly one **Voyage** (Voyage Scheduling)
  - _Question_: whether a **Leg** goes on being one when its ship is swapped for another part of the way.
    - _Asked of_: Voyage Scheduling

**Transshipment**: The moving of a cargo from one **Voyage** to another between two **Leg**s.
- _joins two_: **Leg**
- _Question_: whether a change of ship at one berth counts as one.
  - _Option_: It does, whatever the distance.
  - _Option_: Only where the cargo is put ashore.

**Minimum Connection Time**: The shortest gap allowed at a **Transshipment**.
- _limits_: **Transshipment**
- _Question_: how long it is, and whether every port has the same one.

## From other contexts

### Voyage Scheduling

- **Voyage**
