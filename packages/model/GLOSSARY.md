# Domain Modelling

What a domain model is made of, and the one form of it that everything else in Clarity works on.

## Language

### The model

**Domain Model**: What a team has agreed about its domain: its **Bounded Context**s, the **Term**s of each, the **Term Relationship**s between them and the **Context Map**. It is what Clarity exists to keep readable and correct.
- _Avoid_: Ontology, Data model, Vocabulary
- _has_: one or more **Bounded Context**
- _has_: exactly one **Context Map**

**Clarity Domain Model**: A **Domain Model** held in Clarity's own form, which is the same whichever **Authored Format** it was written in. Every **Rule** and every **View** works on this and never on the files. It is shortened to CDM.
- _Avoid_: Clarity model, Intermediate representation, Normalised model
- _Is a_: **Domain Model**

**Bounded Context**: A part of a domain inside which every **Term** has exactly one meaning. The same word may be a different Term, with a different meaning, in another Bounded Context.
- _Avoid_: Module, Area, Subdomain
- _has_: any number of **Term**
- _has_: any number of **Group**
- _has_: at most one **Role**

**Role**: Whether a **Bounded Context** is core to the business, supports it, or is generic and could be bought in.
- _Avoid_: Tier, Importance

### Terms

**Term**: A word or phrase of the language of one **Bounded Context**, with a **Definition**. It is identified by its name within its context.
- _Avoid_: Entry, Concept, Word
- _has_: exactly one **Definition**
- _has_: exactly one **Status**
- _has_: at most one **Kind**
- _has_: any number of **Avoided Word**
- _has_: any number of **Former Name**
- _belongs to_: at most one **Group**

**Definition**: One paragraph that says what a **Term** means, in the words of the domain and with no detail of how anything is built.
- _Avoid_: Description, Meaning
- _has_: any number of **Mention**

**Mention**: A use of another **Term**'s name inside a **Definition**, written in bold so that it can be followed and checked.
- _Avoid_: Reference, Link
- _points at_: exactly one **Term**

**Avoided Word**: A word that must not be used in place of a **Term**, usually a synonym that would blur its meaning.
- _Avoid_: Alias, Synonym

**Former Name**: A name that a **Term** used to go by, written on the Term so that it can be followed across the change of name. A Former Name is no longer a Term. It differs from an **Avoided Word**, which was never the Term's name, and from a **Replacement**, where the old Term stays in the model.
- _Avoid_: Alias, Old name, Previous name

**Group**: A heading under which related **Term**s of one **Bounded Context** are listed, in the order they should be read. It may open with a description that says what its Terms are about.
- _Avoid_: Section, Category

**Kind**: What sort of word a **Term** is, such as a thing, an event, an action or a state. It is optional, and a Term without one is simply a concept.
- _Avoid_: Stereotype, Classification

**Status**: Where a **Term** stands: **Unreviewed**, **Proposed**, **Accepted** or **Deprecated**. It records what the people who own the domain have agreed, and says nothing about whether any code follows it. It is the only such record kept on the Term itself; who changed it, and when, is read from the **History**.
- _Avoid_: Lifecycle, Stage, Approval

**Unreviewed**: Brought in from a **Legacy Glossary** by **Migrate**, as it was written there, and not yet considered by a **Domain Owner**. **Review** takes every Term out of this state.
- _Avoid_: Pending, Unconfirmed
- _Kind_: state
- _State of_: **Term**

**Proposed**: Put forward, and not yet confirmed by a **Domain Owner**.
- _Avoid_: Draft, Candidate
- _Kind_: state
- _State of_: **Term**

**Accepted**: Confirmed by a **Domain Owner**. A **Term** with no **Status** written is Accepted.
- _Avoid_: Approved, Confirmed
- _Kind_: state
- _State of_: **Term**

**Deprecated**: No longer to be used. A Deprecated **Term** stays in the model so that older text can still be understood, and names its **Replacement** where there is one.
- _Avoid_: Legacy, Retired, Obsolete
- _Kind_: state
- _State of_: **Term**

**Replacement**: The **Term** to use instead of a **Deprecated** one.
- _Avoid_: Successor, Alternative
- _Kind_: role
- _stands in for_: exactly one **Term**

### Relationships

**Relationship**: An explicitly defined connection between either two **Term**s or two **Bounded Context**s. The first is a **Term Relationship** and the second a **Context Relationship**. Either is stated by the end that needs the other, and points at what is needed.
- _Status_: proposed

**Term Relationship**: A **Relationship** between two **Term**s: a statement that one Term is related to another, made by the Term it starts from and readable as a sentence. It says that the Term is a kind of the other, that it is a state of the other, or that it is related to the other in the way a **Verb** says.
- _Avoid_: Association, Link
- _Renamed from_: Relation
- _Is a_: **Relationship**
- _points at_: exactly one **Term**
- _has_: at most one **Verb**
- _has_: at most one **Quantity**

**Verb**: The domain's own words for how one **Term** is related to another, such as "is sailed on". A **Domain Model** may use any Verb it needs. The fewer it uses, and the more evenly, the easier it is to read, so the Verbs in use are listed for a team to merge over time.
- _Avoid_: Label, Role name, Predicate

**Relation Type**: Which of a fixed list of things a **Term Relationship** says. The list is no longer fixed: beyond "is a kind of" and "is a state of", a Term Relationship says whatever its **Verb** says.
- _Avoid_: Relation kind, Arrow
- _Status_: deprecated
- _Replaced by_: **Verb**

**Quantity**: How many of the **Term** it points at a **Term Relationship** allows: exactly one, at most one, any number, or one or more.
- _Avoid_: Cardinality, Multiplicity

### Orders

**Order**: A sequence in which the **Term**s of one **Bounded Context**, or of one **Group**, are read one after another. From any Term, a reader steps to the next one or the previous one in an Order.
- _has_: one or more **Term**

**Narrative Order**: The **Order** in which the **Group**s of a **Bounded Context**, and the **Term**s of each, are written. It is chosen so that reading from top to bottom explains the context: the Term the context is about comes first, then what that Term is made of, then what is done with it. It is a judgement that cannot be worked out from the model.
- _Is a_: **Order**

**Dependency Order**: The **Order** that runs from the most primitive **Term** to the most advanced. It is worked out from the model: each Term comes after the Terms it depends on, which are those its **Definition** has a **Mention** of and the Term it is a kind or a state of. Where Terms depend on one another in a circle, the one the **Narrative Order** puts first comes after the others.
- _Is a_: **Order**

### The Context Map

**Context Map**: The **Bounded Context**s and **External System**s of a **Domain Model**, and the **Context Relationship**s between them.
- _has_: any number of **External System**
- _has_: any number of **Context Relationship**

**Context Relationship**: A **Relationship** between two **Bounded Context**s, or between a Bounded Context and an **External System**: a statement that one needs words of the other, with a note of what crosses the boundary. It is stated from the end that needs to the end that is needed, which is called upstream, so it points the same way as the **Crossing Relationship**s and **Crossing Mention**s it sums up. Where each end needs the other, one Context Relationship says so for both. A Bounded Context that every other needs has one Context Relationship with each of them.
- _Avoid_: Dependency, Coupling
- _Is a_: **Relationship**
- _has_: one or more **Bounded Context**
- _has_: at most one **External System**

**Crossing Relationship**: A **Term Relationship** between **Term**s of two different **Bounded Context**s. It is stated in the Bounded Context that needs the other's word.
- _Status_: proposed
- _Is a_: **Term Relationship**

**Crossing Mention**: A **Mention** of a **Term** of another **Bounded Context**, by a Term that states no **Term Relationship** to it.
- _Status_: proposed
- _Is a_: **Mention**

**Context Relationship Metrics**: The numbers that say how much crosses between two **Bounded Context**s: how many **Crossing Relationship**s and how many **Crossing Mention**s there are, in each direction. They are counted from what the **Term**s of the two state, so they are there whether or not the **Context Map** has a **Context Relationship** between the two.
- _Status_: proposed
- _counts_: any number of **Crossing Relationship**
- _counts_: any number of **Crossing Mention**

**Outside Term**: A **Term** of another **Bounded Context**, or of an **External System**, that a Bounded Context uses in a **Crossing Relationship** or a **Crossing Mention**. A Bounded Context declares each of its Outside Terms by name, under the context it comes from, and may add a note that says how the word is narrowed there. What the Term means is read from the context that defines it, so nothing is copied. A name that is neither a Term of the Bounded Context nor one of its declared Outside Terms points at nothing.
- _Status_: proposed
- _Kind_: role
- _points at_: exactly one **Term**

**External System**: Something outside the **Domain Model** that a **Bounded Context** exchanges information with. It may have **Term**s: the words the model takes from it, written down as they are used outside, where their meaning is settled. For **Mention**s and **Term Relationship**s it otherwise acts as a Bounded Context does.
- _Avoid_: Third party, Integration
- _has_: any number of **Term**

### Extending Clarity

**Port**: A place where Clarity is built to be extended: one for reading a way of writing a model, one for showing a model, one for checking something against a model, and one for keeping a model's history. What passes through a Port is the **Clarity Domain Model**, **Finding**s about it, or the changes made to it.
- _Avoid_: Plugin point, Hook, Extension point

**Adapter**: Something plugged into a **Port** to do one job: a **Translator**, a **View Adapter**, a **Check Adapter** or a **Store Adapter**. Some are built into Clarity, and anyone can add others.
- _Avoid_: Plugin, Extension, Driver
- _plugs into_: exactly one **Port**

## Not modelled

What was considered and deliberately left out. Each can be taken up later.

- **Aggregate**: Evans's boundary around things that are changed together and reached only through one of them. Clarity has no word for it. A Term Relationship with the Verb "has" says that one Term has another, and says nothing about which owns which. It will be taken up when a model needs to say that.

## From other contexts

### Authoring

- **Authored Format**
- **Translator**

### History

- **History**
- **Store Adapter**

### Checking

- **Finding**
- **Rule**
- **Check Adapter**

### Viewing

- **View**
- **View Adapter**

### Stewardship

- **Domain Owner**
- **Legacy Glossary**
- **Migrate**
- **Review**
