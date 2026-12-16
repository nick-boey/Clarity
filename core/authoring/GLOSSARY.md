# Authoring

How a domain model is written down in files, and how those files become the one form that Clarity works on.

## Language

### Formats

**Authored Format**: A way of writing a **Domain Model** in files that people and agents edit by hand. The files are the source of truth: nothing else in Clarity stores the model.
_Avoid_: Source format, Storage format, Syntax

**Glossary Format**: The first **Authored Format**: one **Glossary** for each **Bounded Context** and one **Glossary Map**, written in Markdown, with each **Relation** as a list item under the **Term** it starts from.
_Avoid_: Extended glossary, Markdown format
- _Is a_: **Authored Format**
- _Refers to_: has one or more **Glossary**
- _Refers to_: has exactly one **Glossary Map**

**Glossary**: The file that holds the language of one **Bounded Context**: its **Term**s, each with its **Definition**. It is kept beside the code of that context. A Glossary with no **Relation** in it is still a valid one.
_Avoid_: Dictionary, Context file

**Glossary Map**: The file that names a **Domain Model**, lists its **Glossary** files and holds its **Context Map**.
_Avoid_: Index, Manifest
- _Refers to_: lists one or more **Glossary**
- _Refers to_: holds exactly one **Context Map** (Domain Modelling)

### Translation

**Translator**: The **Adapter** for one **Authored Format**. It turns the files into a **Clarity Domain Model**, and makes it possible to give **Feedback** against those files.
_Avoid_: Loader, Importer, Reader
- _Is a_: **Adapter** (Domain Modelling)
- _Refers to_: reads exactly one **Authored Format**
- _Refers to_: has exactly one **Parser**
- _Refers to_: has at most one **Writer**
- _Refers to_: produces **Clarity Domain Model** (Domain Modelling)

**Parser**: The part of a **Translator** that reads the files. It reports whatever is wrong with their form as **Finding**s, and records a **Source Location** for everything it reads.
_Avoid_: Lexer, Grammar
- _Refers to_: records any number of **Source Location**
- _Refers to_: reports any number of **Finding** (Checking)

**Source Location**: The file and line that one part of a **Clarity Domain Model** was read from. It is what lets something found in the model be shown where it can be fixed.
_Avoid_: Position, Span, Source map
- _Status_: proposed

**Feedback**: The **Finding**s about a **Domain Model**, each shown against the file and line where it can be fixed. It is how an **Error** or a **Warning** found in the **Clarity Domain Model** gets back to the person or agent editing an **Authored Format**.
_Avoid_: Diagnostics, Lint output, Report
- _Refers to_: is made of any number of **Finding** (Checking)
- _Refers to_: is shown at **Source Location**

**Writer**: The part of a **Translator** that writes a **Clarity Domain Model** out in its **Authored Format**. It is what would let a model be moved from one format to another, or a rename be made everywhere at once. Proposed: a Translator need not have one.
_Avoid_: Generator, Exporter, Serialiser
- _Status_: proposed
- _Refers to_: writes exactly one **Authored Format**
