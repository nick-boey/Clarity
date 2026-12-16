# Authoring

How a domain model is written down in files, and how those files become the one form that Clarity works on.

## Language

### Formats

**Authored Format**: A way of writing a **Domain Model** in files that people and agents edit by hand. The files are the source of truth: nothing else in Clarity stores the model.
- _Avoid_: Source format, Storage format, Syntax

**Glossary Format**: The first **Authored Format**: one **Glossary** for each **Bounded Context** and one **Glossary Map**, written in Markdown, with everything said about a **Term** beyond its **Definition** as a list under it, one item to a fact.
- _Avoid_: Extended glossary, Markdown format
- _Is a_: **Authored Format**
- _has_: one or more **Reserved Key**
- _has_: one or more **Glossary**
- _has_: exactly one **Glossary Map**

**Glossary**: The file that holds the language of one **Bounded Context**: its **Term**s, each with its **Definition**. It is kept beside the code of that context. A Glossary with no **Relation** in it is still a valid one.
- _Avoid_: Dictionary, Context file

**Glossary Map**: The file that names a **Domain Model**, lists its **Glossary** files and holds its **Context Map**.
- _Avoid_: Index, Manifest
- _lists_: one or more **Glossary**
- _holds_: exactly one **Context Map** (Domain Modelling)

**Reserved Key**: One of the six keys that the **Glossary Format** gives a meaning of its own: Avoid, Status, Replaced by, Kind, Is a and State of. A list item with any other key is a **Relation**, and the key is its **Verb**.
- _Avoid_: Keyword, Built-in key
- _Status_: proposed

### Translation

**Translator**: The **Adapter** for one **Authored Format**. It turns the files into a **Clarity Domain Model**, and makes it possible to give **Feedback** against those files.
- _Avoid_: Loader, Importer, Reader
- _Is a_: **Adapter** (Domain Modelling)
- _reads_: exactly one **Authored Format**
- _has_: exactly one **Parser**
- _has_: at most one **Writer**
- _produces_: **Clarity Domain Model** (Domain Modelling)

**Parser**: The part of a **Translator** that reads the files. It reports whatever is wrong with their form as **Finding**s, and records a **Source Location** for everything it reads.
- _Avoid_: Lexer, Grammar
- _records_: any number of **Source Location**
- _gives_: any number of **Finding** (Checking)

**Source Location**: The file and line that one part of a **Clarity Domain Model** was read from. It is what lets something found in the model be shown where it can be fixed.
- _Avoid_: Position, Span, Source map

**Feedback**: The **Finding**s about a **Domain Model**, each shown against the file and line where it can be fixed. It is how an **Error** or a **Warning** found in the **Clarity Domain Model** gets back to the person or agent editing an **Authored Format**.
- _Avoid_: Diagnostics, Lint output, Report
- _is made of_: any number of **Finding** (Checking)
- _is shown at_: **Source Location**

**Writer**: The part of a **Translator** that writes a **Clarity Domain Model** out in its **Authored Format**. It is what would let a model be moved from one format to another, or a rename be made everywhere at once. A Translator need not have one.
- _Avoid_: Generator, Exporter, Serialiser
- _writes_: exactly one **Authored Format**
