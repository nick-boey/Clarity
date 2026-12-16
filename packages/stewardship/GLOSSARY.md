# Stewardship

Who decides what the words of a domain model mean, and how people and agents change the model without it drifting from what was agreed.

## Language

### People and agents

**Domain Owner**: The person who decides what the words of one **Bounded Context** mean. Only a Domain Owner can **Confirm** a **Term**.
- _Avoid_: Approver, Gatekeeper, Maintainer
- _Status_: proposed
- _Kind_: role
- _owns_: one or more **Bounded Context** (Domain Modelling)

**Agent**: An AI coding assistant that reads a **Domain Model** before it writes code, and changes the model by following a **Skill**. An Agent can **Propose** and cannot **Confirm**.
- _Avoid_: Bot, Assistant, Copilot
- _Status_: proposed
- _Kind_: role
- _follows_: any number of **Skill**

### Deciding what a word means

**Admission Rule**: What a word must satisfy to become a **Term**: a person who works in the domain would say it, it means one thing within its **Bounded Context**, and it does not name a detail of how the software is built.
- _Avoid_: Entry criteria, Inclusion test
- _Status_: proposed

**Propose**: To put a new **Term**, or a change to one, into the model as **Proposed**. Anyone can Propose, an **Agent** included.
- _Avoid_: Suggest, Draft
- _Status_: proposed
- _Kind_: action

**Confirm**: To settle something that was **Proposed**: the **Domain Owner** makes the **Term** **Accepted**, rewords it first, or has it taken out. It is done by changing the **Glossary**, and the **History** then shows who Confirmed it and when.
- _Avoid_: Approve, Sign off, Ratify
- _Status_: proposed
- _Kind_: action

**Interview**: A sitting in which an **Agent** asks a **Domain Owner** one question at a time about the words of a **Bounded Context**, until every word in doubt is defined, merged with another or thrown out. Each answer is written into the **Glossary** as it is given.
- _Avoid_: Workshop, Q&A, Elicitation
- _Status_: proposed
- _is held with_: exactly one **Domain Owner**

### Skills

**Skill**: A written procedure that an **Agent** follows to do one job on a **Domain Model**. A Skill reads the model through the command line, and has not finished while the model has an **Error** or a **Warning** that it caused. Clarity comes with three: **Migrate**, **Maintain** and **Review**.
- _Avoid_: Prompt, Playbook, Workflow
- _Status_: proposed

**Legacy Glossary**: A glossary written before Clarity was used, in whatever form it took, whose words have not been confirmed by anyone who now owns the domain.
- _Avoid_: Old glossary, Existing glossary
- _Status_: proposed

**Migrate**: The **Skill** of bringing a **Legacy Glossary** into the **Glossary Format**, one **Bounded Context** at a time. Every **Term** comes in **Proposed** and stays so until its **Domain Owner** **Confirm**s it in an **Interview**. A word that fails the **Admission Rule** is left behind.
- _Avoid_: Import, Convert, Port
- _Status_: proposed
- _Kind_: action
- _Is a_: **Skill**
- _brings in_: any number of **Legacy Glossary**

**Maintain**: The **Skill** of changing a **Domain Model** as the work changes: adding a **Term**, redefining or renaming one, relating two. Whatever an **Agent** adds in this way, it **Propose**s.
- _Avoid_: Update, Edit, Sync
- _Status_: proposed
- _Kind_: action
- _Is a_: **Skill**

**Review**: The **Skill** of taking a **Domain Owner** through the **Review Queue** and the **Sentence**s of one **Bounded Context** in an **Interview**, and recording each decision.
- _Avoid_: Audit, Approval round
- _Status_: proposed
- _Kind_: action
- _Is a_: **Skill**
- _works through_: exactly one **Review Queue** (Viewing)
