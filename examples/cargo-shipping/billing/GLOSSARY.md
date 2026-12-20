# Billing

What is owed for moving Cargo and by whom. Billing prices each Booking from the Tariff, invoices the paying Customer and follows up what is not paid.

## Language

### Customers

**Customer**: The party that is sent the **Invoice** and must pay it. It need not be the party that made the **Booking**: one paying Customer here may stand behind several of the customers known to Booking.
- _Avoid_: Payer, Debtor, Account
- _Kind_: role
- _has_: exactly one **Payment Terms**
- _pays on behalf of_: one or more **Customer** (Booking)

**Payment Terms**: The agreement with a **Customer** on how many days after an **Invoice** is issued it must be paid.
- _Kind_: value

**Credit Hold**: The condition of a **Customer** who has not paid within their **Payment Terms**. While it lasts, no new **Booking** is accepted on their behalf.
- _Kind_: state
- _State of_: **Customer**

### Invoices

**Invoice**: A demand for payment sent to a **Customer**, listing every **Charge** for one **Booking**. It falls due according to the Customer's **Payment Terms**.
- _Avoid_: Bill, Statement
- _Kind_: entity
- _has_: one or more **Charge**
- _is addressed to_: exactly one **Customer**
- _refers to_: exactly one **Booking** (Booking)

**Issue Invoice**: To draw up the **Invoice** for a **Booking** from the **Tariff** and send it to the **Customer**. It is done once all the **Cargo** in the Booking has been collected.
- _Kind_: action
- _produces_: **Invoice**

**Overdue**: An **Invoice** that has not been paid within its **Payment Terms**. Proposed: it is still to be agreed whether a single Overdue Invoice is enough to put the **Customer** on **Credit Hold**.
- _Status_: proposed
- _Kind_: state
- _State of_: **Invoice**

**Claim**: A **Customer**'s demand for compensation for **Cargo** that was lost, damaged or late. A Claim that is upheld is settled with a **Credit Note**. It has nothing to do with the collecting of cargo that Handling calls by the same name.
- _Kind_: entity
- _refers to_: exactly one **Cargo** (Booking)
- _is settled with_: at most one **Credit Note**

**Credit Note**: An amount taken off what a **Customer** owes on an **Invoice**, issued when a **Claim** is upheld or a **Charge** was made in error.
- _reduces_: exactly one **Invoice**

### Charges

**Charge**: One amount on an **Invoice**, owed for one stated reason and worked out from the **Tariff**.
- _Avoid_: Fee, Cost, Line Item
- _Kind_: value
- _is priced by_: exactly one **Tariff**

**Tariff**: The published rules and prices from which every **Charge** is worked out, including how many free days pass before **Demurrage** begins.
- _Kind_: policy

**Freight Charge**: The **Charge** for carrying one **Cargo** from its **Origin** to its **Destination**.
- _Kind_: value
- _Is a_: **Charge**
- _refers to_: exactly one **Cargo** (Booking)

**Demurrage**: The **Charge** for each day a **Cargo** waits to be collected at its **Destination** after the free days in the **Tariff** have run out.
- _Avoid_: Storage Fee, Detention, Late Fee
- _Kind_: value
- _Is a_: **Charge**
- _is counted from_: **Unload** (Handling)

**Surcharge**: An extra **Charge** added to an **Invoice** without saying what it was for. Retired because every Charge must now state its reason; no single term takes its place.
- _Status_: deprecated
- _Kind_: value
- _Is a_: **Charge**

## From other contexts

### Booking

- **Booking**
- **Cargo**
- **Origin**
- **Destination**
- **Customer**

### Handling

- **Unload**
