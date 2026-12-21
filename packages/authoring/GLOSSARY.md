# Authoring

How a domain model is written down in files, and how those files become the one form that Clarity works on.

## Language

### Formats

**Authored Format**: A way of writing a **Domain Model** in files that people and agents edit by hand. The files are the source of truth: nothing else in Clarity stores the model.
- _Avoid_: Source format, Storage format, Syntax
- _has_: one or more **Format Version**

**Clarity Domain Model**: Clarity's common format for a **Domain Model**, independent of which **Authored Format** it was written in. It is shortened to CDM.
- _Avoid_: Clarity model, Intermediate representation, Normalised model

**Glossary Format**: The first **Authored Format**, consisting of one **Glossary** for each **Bounded Context** and one **Glossary Map**, written in Markdown. Glossaries may be written in separate files or together in a **Shared Glossary File**. Everything said about a **Term** beyond its **Definition** is written as a list under it, one item to a fact.
- _Avoid_: Extended glossary, Markdown format
- _Is a_: **Authored Format**
- _has_: one or more **Reserved Key**
- _has_: one or more **Glossary**
- _has_: exactly one **Glossary Map**

**Glossary**: The language of one **Bounded Context**, written as a collection of **Term**s, each with its **Definition**. A Glossary may occupy a file of its own or share a file with the Glossaries of **Nested Bounded Context**s. A Glossary with no **Term Relationship** in it is still a valid one.
- _Avoid_: Dictionary, Context file

**Shared Glossary File**: A file containing the **Glossary** of a **Bounded Context** and the Glossaries of one or more **Nested Bounded Context**s. Each retains its own language and is identified separately in the **Glossary Map**.
- _holds the Glossaries of_: one or more **Nested Bounded Context** (Domain Modelling)

**Glossary Map**: The file that names a **Domain Model**, lists its **Glossary** files and holds its **Context Map**.
- _Avoid_: Index, Manifest
- _points at_: one or more **Glossary**
- _holds_: exactly one **Context Map** (Domain Modelling)

**Format Version**: Which edition of an **Authored Format** a model's files are written in. It is stated once for the whole model, in the **Glossary Map**, and not in each **Glossary**. Where it is not stated, as in commits made before it was, the **Translator** tries the editions it knows, newest first, and takes the first that reads the files without an **Error**. If none does, the **Revision** is **Unreadable**.
- _Avoid_: Schema version, Spec version

**Repository**: The place where a **Domain Model**'s files are kept beside the code that speaks its language, and where their changes are recorded. For now a Domain Model is kept whole in one Repository. It is meant to be able to span several, each holding the **Glossary** files of the **Bounded Context**s whose code it holds, so nothing else in Clarity should be defined in a way that rules that out.
- _Avoid_: Repo, Project, Workspace
- _holds_: any number of **Glossary**

**Model Part**: The share of a **Domain Model** that one **Repository** holds, where the model is kept in several: the **Glossary** files of the **Bounded Context**s whose code that Repository holds, and a **Glossary Map** of its own. A Model Part can be read and checked without the others.
- _Avoid_: Sub-model, Fragment, Slice
- _Status_: proposed
- _belongs to_: exactly one **Repository**
- _has_: exactly one **Glossary Map**
- _has_: one or more **Glossary**
- _points at_: any number of **Neighbouring Context**

**Neighbouring Context**: A **Bounded Context** of the same **Domain Model** whose **Glossary** is kept in another **Repository**. A **Glossary Map** names it, and says which Repository holds it, so that a **Term Relationship** or a **Context Relationship** can point at it. Unlike an **External System**, what its **Term**s mean is settled inside the Domain Model; they are kept elsewhere.
- _Avoid_: Remote context, Foreign context, Imported context
- _Status_: proposed
- _Is a_: **Bounded Context** (Domain Modelling)

**Assemble**: To read several **Model Part**s together into one **Domain Model** in the **Clarity Domain Model** format, so that what crosses from one **Repository** to another can be checked and shown.
- _Avoid_: Federate, Merge, Link
- _Status_: proposed
- _Kind_: action
- _works on_: one or more **Model Part**
- _produces_: **Domain Model** (Domain Modelling)

**Reserved Key**: One of the seven keys that the **Glossary Format** gives a meaning of its own: Avoid, Status, Replaced by, Renamed from, Kind, Is a and State of. A list item with any other key is a **Term Relationship**, and the key is its **Verb**.
- _Avoid_: Keyword, Built-in key

### Translation

**Translator**: Reads files in one **Authored Format** into the **Clarity Domain Model** format, so that **Feedback** about the **Domain Model** can be shown against those files.
- _Avoid_: Loader, Importer, Reader
- _works on_: exactly one **Authored Format**
- _has_: exactly one **Parser**
- _has_: at most one **Writer**
- _produces_: **Domain Model** (Domain Modelling)

**Parser**: The part of a **Translator** that reads the files. It reports whatever is wrong with their form as **Finding**s, and records a **Source Location** for everything it reads.
- _Avoid_: Lexer, Grammar
- _produces_: any number of **Source Location**
- _produces_: any number of **Finding** (Checking)

**Source Location**: The file and line that one part of a **Domain Model** was read from. It is what lets something found in the model be shown where it can be fixed.
- _Avoid_: Position, Span, Source map

**Feedback**: The **Finding**s about a **Domain Model**, each shown against the file and line where it can be fixed. It is how an **Error** or a **Warning** found while checking a **Domain Model** gets back to the person or agent editing an **Authored Format**.
- _Avoid_: Diagnostics, Lint output, Report
- _has_: any number of **Finding** (Checking)
- _points at_: any number of **Source Location**

**Writer**: The part of a **Translator** that writes a **Domain Model** from the **Clarity Domain Model** format into an **Authored Format**. It is what lets a rename be made everywhere at once, and what would let a model be moved from one format to another. A Translator need not have one.
- _Avoid_: Generator, Exporter, Serialiser
- _works on_: exactly one **Authored Format**

### Orders

**Order**: A sequence in which the **Term**s of one **Bounded Context**, or of one **Group**, are read one after another. From any Term, a reader steps to the next one or the previous one in an Order.
- _has_: one or more **Term** (Domain Modelling)

**Narrative Order**: The **Order** in which the **Term**s of a **Bounded Context** and any **Group**s are written. It is chosen so that reading from top to bottom explains the context: the Term the context is about comes first, then what that Term is made of, then what is done with it. It is a judgement that cannot be worked out from the model.
- _Is a_: **Order**

**Dependency Order**: The **Order** that runs from the most primitive **Term** to the most advanced. It is worked out from the model: each Term comes after the Terms it depends on, which are those its **Definition** has a **Mention** of and the Term it is a kind or a state of. Where Terms depend on one another in a circle, the one the **Narrative Order** puts first comes after the others.
- _Is a_: **Order**

## From other contexts

### Domain Modelling

- **Domain Model**
- **Bounded Context**
- **Nested Bounded Context**
- **Term**
- **Definition**
- **Mention**
- **Group**
- **Term Relationship**
- **Verb**
- **Context Map**
- **Context Relationship**
- **External System**

### History

- **Revision**
- **Unreadable**

### Checking

- **Finding**
- **Error**
- **Warning**
