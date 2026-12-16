# Domain Modelling

What a domain model is made of, and the one form of it that everything else in Clarity works on.

## Language

### The model

**Domain Model**: What a team has agreed about its domain: its **Bounded Context**s, the **Term**s of each, the **Relation**s between them and the **Context Map**. It is what Clarity exists to keep readable and correct.
_Avoid_: Ontology, Data model, Vocabulary
- _Refers to_: has one or more **Bounded Context**
- _Refers to_: has exactly one **Context Map**

**Clarity Domain Model**: A **Domain Model** held in Clarity's own form, which is the same whichever **Authored Format** it was written in. Every **Rule** and every **View** works on this and never on the files. It is shortened to CDM.
_Avoid_: Clarity model, Intermediate representation, Normalised model
- _Is a_: **Domain Model**

**Bounded Context**: A part of a domain inside which every **Term** has exactly one meaning. The same word may be a different Term, with a different meaning, in another Bounded Context.
_Avoid_: Module, Area, Subdomain
- _Refers to_: has any number of **Term**
- _Refers to_: has any number of **Group**
- _Refers to_: has at most one **Role**

**Role**: Whether a **Bounded Context** is core to the business, supports it, or is generic and could be bought in.
_Avoid_: Tier, Importance

### Terms

**Term**: A word or phrase of the language of one **Bounded Context**, with a **Definition**. It is identified by its name within its context.
_Avoid_: Entry, Concept, Word
- _Refers to_: has exactly one **Definition**
- _Refers to_: has exactly one **Status**
- _Refers to_: has at most one **Kind**
- _Refers to_: has any number of **Avoided Word**
- _Refers to_: is listed under at most one **Group**

**Definition**: One paragraph that says what a **Term** means, in the words of the domain and with no detail of how anything is built.
_Avoid_: Description, Meaning
- _Refers to_: has any number of **Mention**

**Mention**: A use of another **Term**'s name inside a **Definition**, written in bold so that it can be followed and checked.
_Avoid_: Reference, Link
- _Refers to_: names exactly one **Term**

**Avoided Word**: A word that must not be used in place of a **Term**, usually a synonym that would blur its meaning.
_Avoid_: Alias, Synonym

**Group**: A heading under which related **Term**s of one **Bounded Context** are listed, in the order they should be read.
_Avoid_: Section, Category

**Kind**: What sort of word a **Term** is, such as a thing, an event, an action or a state. It is optional, and a Term without one is simply a concept.
_Avoid_: Stereotype, Classification

**Status**: Where a **Term** stands: **Proposed**, **Accepted** or **Deprecated**. It is the only such record kept on the Term itself; who changed it, and when, is read from the **History**.
_Avoid_: Lifecycle, Stage, Approval

**Proposed**: Put forward, and not yet confirmed by the people who own the domain.
_Avoid_: Draft, Candidate
- _Kind_: state
- _State of_: **Term**

**Accepted**: Confirmed by the people who own the domain. A **Term** with no **Status** written is Accepted.
_Avoid_: Approved, Confirmed
- _Kind_: state
- _State of_: **Term**

**Deprecated**: No longer to be used. A Deprecated **Term** stays in the model so that older text can still be understood, and names its **Replacement** where there is one.
_Avoid_: Legacy, Retired, Obsolete
- _Kind_: state
- _State of_: **Term**

**Replacement**: The **Term** to use instead of a **Deprecated** one.
_Avoid_: Successor, Alternative
- _Kind_: role
- _Refers to_: stands in for exactly one **Term**

### Relations

**Relation**: A statement that one **Term** is associated with another, made by the Term it starts from and readable as a sentence.
_Avoid_: Association, Link, Relationship
- _Refers to_: has exactly one **Relation Type**
- _Refers to_: points at exactly one **Term**
- _Refers to_: has at most one **Verb**
- _Refers to_: has at most one **Quantity**

**Relation Type**: Which of three things a **Relation** says: that one **Term** is a kind of another, that it is a state of another, or that it is associated with another in the way its **Verb** says.
_Avoid_: Relation kind, Arrow

**Verb**: The domain's own words for how one **Term** is associated with another, such as "is sailed on".
_Avoid_: Label, Role name

**Quantity**: How many of the **Term** it points at a **Relation** allows: exactly one, at most one, any number, or one or more.
_Avoid_: Cardinality, Multiplicity

### The Context Map

**Context Map**: The **Bounded Context**s and **External System**s of a **Domain Model**, and the **Context Relationship**s between them.
- _Refers to_: has any number of **External System**
- _Refers to_: has any number of **Context Relationship**

**Context Relationship**: A statement that one **Bounded Context** depends on another, or on an **External System**, with a **Pattern** and a note of what crosses the boundary. The end that is depended on is called upstream.
_Avoid_: Dependency, Coupling
- _Refers to_: has exactly one **Pattern**
- _Refers to_: has as an end one or more **Bounded Context**

**Pattern**: The named way in which the two ends of a **Context Relationship** work together, such as customer and supplier, conformist, anticorruption layer or shared kernel.
_Avoid_: Integration style

**External System**: Something outside the **Domain Model** that a **Bounded Context** exchanges information with. It has no **Term**s of its own.
_Avoid_: Third party, Integration

### Extending Clarity

**Port**: A place where Clarity is built to be extended: one for reading a way of writing a model, one for showing a model, and one for checking something against a model. What passes through a Port is the **Clarity Domain Model**, or **Finding**s about it.
_Avoid_: Plugin point, Hook, Extension point

**Adapter**: Something plugged into a **Port** to do one job: a **Translator**, a **View Adapter** or a **Check Adapter**. Some are built into Clarity, and anyone can add others.
_Avoid_: Plugin, Extension, Driver
- _Refers to_: plugs into exactly one **Port**

### History

**History**: How a **Domain Model** has changed over time, read from the commits in which its files changed. Proposed: the History is worked out from those commits, and nothing extra is stored to make it possible.
_Avoid_: Changelog, Audit trail, Event log
- _Status_: proposed
- _Refers to_: has any number of **Revision**
- _Refers to_: has any number of **Model Change**

**Revision**: The **Clarity Domain Model** as it stood at one commit.
_Avoid_: Version, Snapshot
- _Status_: proposed
- _Is a_: **Clarity Domain Model**

**Model Change**: One difference between a **Revision** and the one before it: a **Term** added, renamed, redefined, moved to another **Bounded Context** or given a new **Status**, or a **Relation** added or removed.
_Avoid_: Diff, Commit, Delta
- _Status_: proposed
- _Kind_: event
- _Refers to_: follows exactly one **Revision**
