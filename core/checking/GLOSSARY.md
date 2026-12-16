# Checking

Finding what is wrong or doubtful in a domain model, and in whatever is supposed to follow it.

## Language

### Findings

**Finding**: One thing that is wrong, or that a person should look at, in a **Domain Model** or in something checked against it. It is an **Error**, a **Warning** or a **Note**, and it says where it applies.
_Avoid_: Diagnostic, Issue, Violation
- _Status_: proposed

**Error**: A **Finding** that leaves the **Domain Model** untrustworthy until it is fixed, such as a **Relation** that points at a **Term** which does not exist.
_Avoid_: Failure, Fatal
- _Is a_: **Finding**

**Warning**: A **Finding** that is probably a mistake and needs a person's judgement, such as a **Term** that nothing else mentions.
_Avoid_: Smell, Advisory
- _Is a_: **Finding**

**Note**: A **Finding** that reports nothing wrong, only something worth knowing, such as a name that two **Bounded Context**s both define.
_Avoid_: Info, Hint
- _Status_: proposed
- _Is a_: **Finding**

### Rules

**Rule**: A test applied to a **Clarity Domain Model** that gives a **Finding** wherever it fails. A Rule is about the model and not its files, so it holds for every **Authored Format**.
_Avoid_: Lint rule, Validation, Constraint
- _Refers to_: is applied to **Clarity Domain Model** (Domain Modelling)
- _Refers to_: gives any number of **Finding**

### Checks

**Check**: An automated test of something outside the **Domain Model**, at first a codebase, against that model: that the code uses no **Avoided Word** and no **Deprecated** **Term**, say. Clarity has a **Port** for Checks and, for now, no Check built in.
_Avoid_: Scan, Conformance test, Gate
- _Refers to_: gives any number of **Finding**
- _Refers to_: is limited to any number of **Context Scope**

**Check Adapter**: The **Adapter** that carries out a **Check** for one programming language or tool. It either runs the Check itself and returns **Finding**s, or writes rules for a linter to enforce in its place.
_Avoid_: Checker, Scanner, Linter plugin
- _Is a_: **Adapter** (Domain Modelling)
- _Refers to_: carries out **Check**

**Context Scope**: The code that the language of one **Bounded Context** applies to: the directory its **Glossary** sits in, and everything below it. Proposed: it is what tells a **Check** which code to hold to which words.
_Avoid_: Code owner, Path mapping
- _Status_: proposed
- _Refers to_: belongs to exactly one **Bounded Context** (Domain Modelling)
