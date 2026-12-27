# Stewardship

Who decides what the words of a domain model mean, and how people and agents change the model without it drifting from what was agreed.

## Language

### People and agents

**Domain Owner**: A person who decides what the words of a **Bounded Context** mean. A context may have several, who decide together. Clarity keeps no list of them: who changed what, and when, is read from the **History**. Only a Domain Owner can **Confirm** a **Term**.
- _Avoid_: Approver, Gatekeeper, Maintainer
- _Kind_: role
- _owns_: one or more **Bounded Context** (Domain Modelling)

**Agent**: An AI coding assistant that reads a **Domain Model** before it writes code, and works on the model and the code by carrying out a **Skill**. On its own an Agent can only **Propose**. It changes what is **Accepted**, or **Confirm**s anything, only when a **Domain Owner** tells it to directly, as in an **Interview**.
- _Avoid_: Bot, Assistant, Copilot
- _Kind_: role
- _carries out_: any number of **Skill**
- _carries out_: any number of **Interview**

### Deciding what a word means

**Admission Rule**: What a word must satisfy to become a **Term**: a person who works in the domain would say it, it means one thing within its **Bounded Context**, and it does not name a detail of how the software is built.
- _Avoid_: Entry criteria, Inclusion test

**Confirmation Rule**: Who may settle what a word means: only a **Domain Owner** makes a **Term** **Accepted**, or changes or takes out one that is. An **Agent** does so only on a Domain Owner's direct instruction about that Term, and on its own may only **Propose**.
- _Avoid_: Approval rule, Sign-off rule
- _Kind_: policy

**Propose**: To put a new **Term** into the model as **Proposed**, or to change one that is still Proposed. Anyone can Propose, an **Agent** included. A change to an **Accepted** Term is not something an Agent Proposes on its own: it reports its doubt to a **Domain Owner** and leaves the Term as it is.
- _Avoid_: Suggest, Draft
- _Kind_: action

**Confirm**: To settle something that was **Proposed**: a **Domain Owner** makes the **Term** **Accepted**, rewords it first, or has it taken out. It is done by changing the **Glossary**, by the Domain Owner or by an **Agent** on their direct instruction, and the **History** then shows who made the change and when.
- _Avoid_: Approve, Sign off, Ratify
- _Kind_: action

**Interview**: A sitting in which an **Agent** asks a **Domain Owner** one question at a time about the words of a **Bounded Context**, until every word in doubt is defined, merged with another or thrown out. Each answer is written into the **Glossary** as it is given.
- _Avoid_: Workshop, Q&A, Elicitation
- _is held with_: one or more **Domain Owner**

### Skills

**Skill**: A written procedure that an **Agent** follows to do one job on a **Domain Model**. A Skill reads the model through the command line, and has not finished while the model has an **Error** or a **Warning** that it caused. Clarity comes with four: **Migrate**, **Maintain**, **Synchronise** and **Review**.
- _Avoid_: Prompt, Playbook, Workflow

**Standing Instructions**: The few rules a **Repository** gives every **Agent** at the start of every session, before it follows any **Skill**: where the **Domain Model** is and how to read it, to use its words, the **Admission Rule** and the **Confirmation Rule**, and which Skill to reach for. They are kept in a file the Repository already gives its Agents, between two marks, so that the rest of the file is left alone.
- _Avoid_: System prompt, Agent rules
- _points at_: one or more **Skill**

**Legacy Glossary**: A glossary written before Clarity was used, in whatever form it took, whose words have not been confirmed by anyone who now owns the domain.
- _Avoid_: Old glossary, Existing glossary

**Migrate**: The **Skill** of bringing every **Legacy Glossary** of a **Repository** into the **Glossary Format** at once, so that Clarity can read and check them, without deciding what any word means. Every **Term** comes in **Unreviewed**, in its owners' words, and every **Bounded Context** is left for **Review**.
- _Avoid_: Import, Convert, Port
- _Kind_: action
- _Is a_: **Skill**
- _works on_: any number of **Legacy Glossary**

**Maintain**: The **Skill** of changing a **Domain Model** when the people who own the domain change their language: adding a **Term**, redefining or renaming one, relating two. The model leads: a change that a person asks for is made to the model first, and **Synchronise** then carries it into the code. Only very rarely is the model changed to match what the code already does. Whatever an **Agent** adds on its own, it **Propose**s.
- _Avoid_: Update, Edit
- _Kind_: action
- _Is a_: **Skill**

**Synchronise**: The **Skill** of bringing the code into line with the **Domain Model**: the **Agent** reads the model, then makes the code changes and refactorings needed for the code to speak its language. Synchronise changes the code and never the model.
- _Avoid_: Sync, Align, Refactor
- _Kind_: action
- _Is a_: **Skill**
- _works on_: any number of **Context Scope** (Checking)

**Review**: The **Skill** of taking a **Domain Owner** through the **Review Queue** and the **Sentence**s of one **Bounded Context** in an **Interview**, and recording each decision. It takes each **Unreviewed** **Term** out of that state, and turns away a word that fails the **Admission Rule**. A Bounded Context brought in by **Migrate** stays under Review, with its **Design Warning**s held back, until it has no Unreviewed Term and no Design Warning.
- _Avoid_: Audit, Approval round
- _Kind_: action
- _Is a_: **Skill**
- _works on_: exactly one **Review Queue** (Viewing)

**Modularise**: The **Skill** of settling which Modules a team's code is split into and which **Bounded Context**s each is built for, and keeping that in the Module Map. It follows the **Domain Model** and changes neither the model nor the code.
- _Status_: proposed
- _Kind_: action
- _Is a_: **Skill**
- _works on_: any number of **Bounded Context** (Domain Modelling)

**Draw**: The **Skill** of describing what a team's software is made of, how it works and where it runs, and of choosing the Diagrams that show it. It follows **Modularise**, so that every part drawn can be traced to the **Bounded Context**s it is built for.
- _Status_: proposed
- _Kind_: action
- _Is a_: **Skill**
- _works on_: exactly one **Repository** (Authoring)

## Open questions

- Skills for the architecture: whether the definition of **Skill** should count **Modularise** and **Draw** among those Clarity comes with, and whether Stewardship then needs the words of Architecture, such as Module Map and Diagram, in the Context Map.

## From other contexts

### Domain Modelling

- **Domain Model**
- **Bounded Context**
- **Term**
- **Unreviewed**
- **Proposed**
- **Accepted**

### Authoring

- **Glossary Format**
- **Glossary**
- **Repository**

### History

- **History**

### Checking

- **Error**
- **Warning**
- **Design Warning**
- **Context Scope**

### Viewing

- **Sentence**
- **Review Queue**
