# Billing

What is owed for moving Cargo and by whom.
Billing prices each Booking from the Tariff, invoices the paying Customer and follows up what is not paid.

## Language

### Customers

**Customer**: The party that is sent the **Invoice** and must pay it.
It need not be the party that made the **Booking**: one paying Customer here may stand behind several of the customers known to Booking.
_Avoid_: Payer, Debtor, Account

**Payment Terms**: The agreement with a **Customer** on how many days after an **Invoice** is issued it must be paid.

**Credit Hold**: The condition of a **Customer** who has not paid within their **Payment Terms**.
While it lasts, no new **Booking** is accepted on their behalf.

### Invoices

**Invoice**: A demand for payment sent to a **Customer**, listing every **Charge** for one **Booking**.
It falls due according to the Customer's **Payment Terms**.
_Avoid_: Bill, Statement

**Issue Invoice**: To draw up the **Invoice** for a **Booking** from the **Tariff** and send it to the **Customer**.
It is done once all the **Cargo** in the Booking has been collected.

**Overdue**: An **Invoice** that has not been paid within its **Payment Terms**.
Proposed: it is still to be agreed whether a single Overdue Invoice is enough to put the **Customer** on **Credit Hold**.
_Status_: proposed

**Claim**: A **Customer**'s demand for compensation for **Cargo** that was lost, damaged or late.
A Claim that is upheld is settled with a **Credit Note**.
It has nothing to do with the collecting of cargo that Handling calls by the same name.

**Credit Note**: An amount taken off what a **Customer** owes on an **Invoice**, issued when a **Claim** is upheld or a **Charge** was made in error.

### Charges

**Charge**: One amount on an **Invoice**, owed for one stated reason and worked out from the **Tariff**.
_Avoid_: Fee, Cost, Line Item

**Tariff**: The published rules and prices from which every **Charge** is worked out, including how many free days pass before **Demurrage** begins.

**Freight Charge**: The **Charge** for carrying one **Cargo** from its **Origin** to its **Destination**.

**Demurrage**: The **Charge** for each day a **Cargo** waits to be collected at its **Destination** after the free days in the **Tariff** have run out.
_Avoid_: Storage Fee, Detention, Late Fee

**Surcharge**: An extra **Charge** added to an **Invoice** without saying what it was for.
Retired because every Charge must now state its reason; no single term takes its place.
_Status_: deprecated
