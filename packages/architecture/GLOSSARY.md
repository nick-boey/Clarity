# Architecture

What a team's software is made of, which part of the domain each piece of it is built for, how the pieces work together and where they run. The domain is settled first and the architecture follows it, so nothing in a glossary names anything written here.

## Language

### Modules

**Module**: A part of a codebase that a team builds and changes as one unit, such as a project, a package or a folder. A team means it for one or more **Bounded Context**s, or for some of their **Group**s, or for none when it only supports other Modules.
- _Kind_: concept
- _is built for_: any number of **Bounded Context** (Domain Modelling)
- _has_: exactly one **Module Role**

**Module Role**: What a **Module** does for the domain it is built for. One in the domain role decides what is true. The other roles are contract, adapter, client and host, and each may repeat a domain's words without deciding anything.
- _Kind_: value

**Module Map**: What a team means its code to be: each **Module**, where its code lies, its **Module Role** and the **Bounded Context**s it is built for. It is written after the **Domain Model** and follows it. A **Check** compares the code with it.
- _Kind_: concept
- _has_: any number of **Module**

### What the software is made of

**Architecture Model**: What a team's software is made of and where it runs: its **Element**s, the **Connection**s between them and the **Diagram**s drawn of them. It is written after the **Module Map** and follows it.
- _Status_: proposed
- _Kind_: concept
- _has_: any number of **Element**
- _has_: any number of **Connection**
- _has_: any number of **Diagram**

**Element**: A person, a piece of software or a store of data that an **Architecture Model** describes. It may hold other Elements. It names the **Module**s its code lies in, and through them it is for a **Bounded Context**.
- _Status_: proposed
- _Kind_: concept
- _has_: at most one **Level**
- _is built from_: any number of **Module**

**Level**: How closely an **Element** is looked at, as the C4 model has it: person, system, container or component. A system holds containers, and a container holds components.
- _Status_: proposed
- _Kind_: value

**Connection**: One **Element**'s use of another, such as a call, a read or a message.
- _Status_: proposed
- _Kind_: concept

### Diagrams

**Diagram**: A part of an **Architecture Model** that a team chose to draw, to answer one question.
- _Status_: proposed
- _Kind_: concept
- _shows_: any number of **Element**

**Structure Diagram**: A **Diagram** of how **Element**s fit together: which holds which, and the **Connection**s between them.
- _Status_: proposed
- _Kind_: concept
- _Is a_: **Diagram**

**Sequence Diagram**: A **Diagram** of what happens, in order, when the software does one thing.
- _Status_: proposed
- _Kind_: concept
- _Is a_: **Diagram**
- _has_: one or more **Step**

**Step**: One thing that passes from one **Element** to another, or that an Element does by itself, at its place in a **Sequence Diagram**.
- _Status_: proposed
- _Kind_: concept

**Deployment Diagram**: A **Diagram** of where **Element**s run: each **Deployment Node** and what is on it.
- _Status_: proposed
- _Kind_: concept
- _Is a_: **Diagram**
- _shows_: one or more **Deployment Node**

**Deployment Node**: A place where software runs or data is kept, such as a server, a container service or a database server. It may hold other Deployment Nodes.
- _Status_: proposed
- _Kind_: concept
- _runs_: any number of **Element**

### What is written about it

**Document**: Something a team wrote for people to read about a **Bounded Context** and the software built for it, such as why that software has its shape. One that lies beside a glossary is about the context of that glossary.
- _Status_: proposed
- _Kind_: concept
- _is about_: any number of **Bounded Context** (Domain Modelling)

**Decision Record**: A **Document** of one decision a team made: what was decided, why, and what else was considered. It keeps its place once a later one takes over from it, and says so.
- _Status_: proposed
- _Kind_: concept
- _Is a_: **Document**

## From other contexts

### Domain Modelling

- **Domain Model**
- **Bounded Context**
- **Group**

### Checking

- **Check**
