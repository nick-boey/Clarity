# Billing

What is owed for moving Cargo and by whom.
Billing prices each Booking from the Tariff, invoices the paying Customer and follows up what is not paid.

## Language

### Customers

```mermaid
classDiagram
  direction LR
  Customer *-- "1" `Payment Terms`
  Customer --> "1..*" `booking/Customer` : pays on behalf of
  `Credit Hold` ..|> Customer
```

**Customer**: The party that is sent the **Invoice** and must pay it.
It need not be the party that made the **Booking**: one paying Customer here may stand behind several of the customers known to Booking.
_Avoid_: Payer, Debtor, Account
_Kind_: role

**Payment Terms**: The agreement with a **Customer** on how many days after an **Invoice** is issued it must be paid.
_Kind_: value

**Credit Hold**: The condition of a **Customer** who has not paid within their **Payment Terms**.
While it lasts, no new **Booking** is accepted on their behalf.
_Kind_: state

### Invoices

```mermaid
classDiagram
  direction LR
  Invoice *-- "1..*" Charge
  Invoice --> "1" Customer : is addressed to
  Invoice --> "1" `booking/Booking`
  `Issue Invoice` ..> Invoice
  Overdue ..|> Invoice
  Claim --> "1" `booking/Cargo`
  Claim ..> "0..1" `Credit Note` : is settled with
  `Credit Note` --> "1" Invoice : reduces
```

**Invoice**: A demand for payment sent to a **Customer**, listing every **Charge** for one **Booking**.
It falls due according to the Customer's **Payment Terms**.
_Avoid_: Bill, Statement
_Kind_: entity

**Issue Invoice**: To draw up the **Invoice** for a **Booking** from the **Tariff** and send it to the **Customer**.
It is done once all the **Cargo** in the Booking has been collected.
_Kind_: action

**Overdue**: An **Invoice** that has not been paid within its **Payment Terms**.
Proposed: it is still to be agreed whether a single Overdue Invoice is enough to put the **Customer** on **Credit Hold**.
_Kind_: state
_Status_: proposed

**Claim**: A **Customer**'s demand for compensation for **Cargo** that was lost, damaged or late.
A Claim that is upheld is settled with a **Credit Note**.
It has nothing to do with the collecting of cargo that Handling calls by the same name.
_Kind_: entity

**Credit Note**: An amount taken off what a **Customer** owes on an **Invoice**, issued when a **Claim** is upheld or a **Charge** was made in error.

### Charges

```mermaid
classDiagram
  direction LR
  Charge --> "1" Tariff : is priced by
  `Freight Charge` --|> Charge
  `Freight Charge` --> "1" `booking/Cargo`
  Demurrage --|> Charge
  Demurrage --> `handling/Unload` : is counted from
  Surcharge --|> Charge
```

**Charge**: One amount on an **Invoice**, owed for one stated reason and worked out from the **Tariff**.
_Avoid_: Fee, Cost, Line Item
_Kind_: value

**Tariff**: The published rules and prices from which every **Charge** is worked out, including how many free days pass before **Demurrage** begins.
_Kind_: policy

**Freight Charge**: The **Charge** for carrying one **Cargo** from its **Origin** to its **Destination**.
_Kind_: value

**Demurrage**: The **Charge** for each day a **Cargo** waits to be collected at its **Destination** after the free days in the **Tariff** have run out.
_Avoid_: Storage Fee, Detention, Late Fee
_Kind_: value

**Surcharge**: An extra **Charge** added to an **Invoice** without saying what it was for.
Retired because every Charge must now state its reason; no single term takes its place.
_Kind_: value
_Status_: deprecated

## Reading the diagrams

One arrow is one relation, starting at the term that declares it:
`--|>` is a kind of, `*--` has, `-->` refers to, `..|>` is a state of, `..>` produces.
A box named `context/Term` is a term of another context.
The full key is in [GLOSSARY-MAP.md](../GLOSSARY-MAP.md#reading-the-diagrams).
