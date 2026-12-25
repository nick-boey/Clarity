# Checking

Finding what is wrong or doubtful in a domain model, and in whatever is supposed to follow it.

## Language

**Finding**: One thing that is wrong, or that a person should look at, in a **Domain Model** or in something checked against it. It is an **Error**, a **Warning** or a **Note**, and it says where it applies.
- _Avoid_: Diagnostic, Issue, Violation

**Error**: A **Finding** that leaves the **Domain Model** untrustworthy until it is fixed, such as a **Term Relationship** that points at a **Term** which does not exist.
- _Avoid_: Failure, Fatal
- _Is a_: **Finding**

**Warning**: A **Finding** that is probably a mistake and needs a person's judgement, such as a **Term** that nothing else mentions.
- _Avoid_: Smell, Advisory
- _Is a_: **Finding**

**Design Warning**: A **Warning** about how the **Domain Model** is designed, rather than how its files are written, such as a **Term** that nothing else mentions. Settling one is a matter for **Review**, so it is held back while its **Bounded Context** is still being reviewed.
- _Status_: proposed
- _Kind_: concept
- _Is a_: **Warning**

**Note**: A **Finding** that reports nothing wrong, only something worth knowing, such as a name that two **Bounded Context**s both define.
- _Avoid_: Info, Hint
- _Is a_: **Finding**

**Rule**: A test of a **Domain Model** itself. It reads the model in the **Clarity Domain Model** format and reports **Finding**s about what the model says, such as a **Term Relationship** that points to a missing **Term**. The same Rule applies across **Authored Format**s.
- _Avoid_: Lint rule, Validation, Constraint
- _works on_: **Domain Model** (Domain Modelling)
- _produces_: any number of **Finding**

**Check**: An automated test of something outside a **Domain Model** that uses the model as its reference. It reports **Finding**s about what it examines, such as an **Avoided Word** or a **Deprecated** **Term** used in code.
- _Avoid_: Scan, Conformance test, Gate
- _produces_: any number of **Finding**
- _works on_: any number of **Context Scope**
- _uses_: exactly one **Domain Model** (Domain Modelling)

**Context Scope**: The code that the language of one **Bounded Context** applies to: the directory its **Glossary** sits in, and everything below it. It is what tells a **Check** which code to hold to which words.
- _Avoid_: Code owner, Path mapping
- _belongs to_: exactly one **Bounded Context** (Domain Modelling)

**Module**: A part of a codebase that a team builds and changes as one unit, such as a project, a package or a folder. A team means it for one or more **Bounded Context**s, or for some of their **Group**s, or for none when it only supports other Modules.
- _Status_: proposed
- _Kind_: concept
- _is built for_: any number of **Bounded Context** (Domain Modelling)
- _has_: exactly one **Module Role**

**Module Role**: What a **Module** does for the domain it is built for. One in the domain role decides what is true. The other roles are contract, adapter, client and host, and each may repeat a domain's words without deciding anything.
- _Status_: proposed
- _Kind_: value

**Module Map**: What a team means its code to be: each **Module**, where its code lies, its **Module Role** and the **Bounded Context**s it is built for. It is written after the **Domain Model** and follows it. A **Check** compares the code with it.
- _Status_: proposed
- _Kind_: concept
- _has_: any number of **Module**

## Open questions

- Architecture as a context: whether **Module**, **Module Role** and **Module Map** belong in Checking, or in a Bounded Context of their own once deployments and sequences are described too.
  - _Option_: Keep them in Checking while a Check is all that reads them.
  - _Option_: Add an Architecture context that needs Domain Modelling, and that Checking and Viewing need.

## From other contexts

### Domain Modelling

- **Domain Model**
- **Bounded Context**
- **Term**
- **Avoided Word**
- **Group**
- **Deprecated**
- **Term Relationship**

### Authoring

- **Authored Format**
- **Clarity Domain Model**
- **Glossary**

### Stewardship

- **Review**
